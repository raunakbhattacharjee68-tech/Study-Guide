from io import BytesIO
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from starlette.datastructures import UploadFile

import app.api.v1.endpoints.ingestion as ingestion_mod
from app.api.v1.endpoints.ingestion import (
    ExtractSyllabusRequest,
    _course_uploads,
    course_readiness,
    extract_syllabus,
    upload_notes,
    upload_pyq,
)


@pytest.fixture(autouse=True)
def fake_gemini_transcription(monkeypatch: pytest.MonkeyPatch):
    """Stand in for Gemini: read the PDF's text layer so tests stay offline."""
    import pymupdf as fitz

    import app.ingestion.pdf_parser as parser_mod

    async def fake_extract(pdf_bytes: bytes):
        with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
            texts = {i + 1: doc.load_page(i).get_text("text") for i in range(doc.page_count)}
            return texts, doc.page_count

    monkeypatch.setattr(parser_mod, "extract_page_texts", fake_extract)


@pytest.mark.asyncio
async def test_upload_notes_syllabus_pyq_and_readiness(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _course_uploads.clear()

    mock_index = AsyncMock(return_value=4)
    monkeypatch.setattr(ingestion_mod, "index_pdf", mock_index)

    fake_request = SimpleNamespace(
        app=SimpleNamespace(
            state=SimpleNamespace(
                qdrant=object(),
                retriever=SimpleNamespace(dense=object()),
            )
        )
    )

    initial = await course_readiness("u1", "c1")
    assert initial["mode1_ready"] is False
    assert initial["mode2_ready"] is False
    assert initial["missing_for_mode1"] == ["syllabus", "notes"]
    assert initial["missing_for_mode2"] == ["syllabus", "notes", "pyq"]

    # 1. Extracting syllabus from plain text seeds topics & dependency graph
    monkeypatch.setattr(
        ingestion_mod,
        "extract_and_seed_syllabus_text",
        AsyncMock(
            return_value={
                "topics": [{"topic_id": "graph_algorithms", "topic_name": "Graph Algorithms"}],
                "nodes": [{"topicId": "graph_algorithms", "topicName": "Graph Algorithms", "weight": 7.0}],
                "edges": [],
                "syllabus": [{"topic": "Graph Algorithms", "subtopics": ["BFS", "DFS"], "weight": 100.0, "order": 0}],
            }
        ),
    )
    extract_res = await extract_syllabus(
        ExtractSyllabusRequest(
            user_id="u1",
            course_id="c1",
            syllabus_text="Graph Algorithms: BFS, DFS. (7L)",
        )
    )
    assert extract_res["topics_seeded"] == 1
    assert len(extract_res["nodes"]) == 1

    # 2. Upload notes -> notes indexed
    notes_res = await upload_notes(
        request=fake_request,
        file=UploadFile(filename="notes.pdf", file=BytesIO(b"%PDF-1.4 notes")),
        user_id="u1",
        course_id="c1",
    )
    assert notes_res["document_type"] == "notes"
    assert notes_res["readiness"]["has_notes"] is True

    # 3. Upload PYQ -> pyq indexed
    pyq_res = await upload_pyq(
        request=fake_request,
        file=UploadFile(filename="pyq2024.pdf", file=BytesIO(b"%PDF-1.4 pyq")),
        user_id="u1",
        course_id="c1",
    )
    assert pyq_res["document_type"] == "pyq"
    assert pyq_res["readiness"]["has_pyq"] is True


@pytest.mark.asyncio
async def test_index_pdf_deduplicates_by_sha256_and_returns_page_count():
    import hashlib
    from unittest.mock import MagicMock

    import pymupdf as fitz

    from app.ingestion.indexer import index_pdf

    doc = fitz.open()
    for i in range(3):
        page = doc.new_page()
        page.insert_text((72, 72), f"Page {i + 1} study notes")
    pdf_bytes = doc.tobytes()
    doc.close()

    expected_hash = hashlib.sha256(pdf_bytes).hexdigest()

    client = SimpleNamespace(
        collection_exists=AsyncMock(return_value=True),
        get_collection=AsyncMock(
            return_value=SimpleNamespace(
                payload_schema={
                    "user_id": {},
                    "course_id": {},
                    "document_type": {},
                    "file_hash": {},
                }
            )
        ),
        count=AsyncMock(
            side_effect=[
                SimpleNamespace(count=0),
                SimpleNamespace(count=3),
            ]
        ),
        upsert=AsyncMock(),
    )
    embedder = SimpleNamespace(
        embed_passages=MagicMock(return_value=[[0.1] * 384] * 3)
    )

    first = await index_pdf(
        client,
        embedder,
        pdf_bytes,
        document_id="doc1",
        user_id="u1",
        course_id="c1",
        document_type="notes",
    )
    assert first["duplicate"] is False
    assert first["page_count"] == 3
    assert first["chunks_indexed"] == 3
    assert first["file_hash"] == expected_hash
    assert client.upsert.await_count == 1

    second = await index_pdf(
        client,
        embedder,
        pdf_bytes,
        document_id="doc1",
        user_id="u1",
        course_id="c1",
        document_type="notes",
    )
    assert second["duplicate"] is True
    assert second["page_count"] == 3
    assert second["chunks_indexed"] == 0
    assert second["file_hash"] == expected_hash
    # Should not embed or upsert again
    assert client.upsert.await_count == 1
    assert embedder.embed_passages.call_count == 1


@pytest.mark.asyncio
async def test_index_pdf_filters_completely_out_of_syllabus_chunks():
    from unittest.mock import MagicMock

    import pymupdf as fitz

    from app.ingestion.indexer import index_pdf

    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_text((72, 72), "TCP three-way handshake and congestion control")
    p2 = doc.new_page()
    p2.insert_text((72, 72), "Sourdough bread baking recipe with yeast")
    pdf_bytes = doc.tobytes()
    doc.close()

    syllabus_vec = [1.0, 0.0, 0.0]
    # First chunk is related; second chunk is orthogonal (sim=0.0 < 0.22)
    note_vecs = [[0.8, 0.6, 0.0], [0.0, 1.0, 0.0]]

    client = SimpleNamespace(
        collection_exists=AsyncMock(return_value=True),
        get_collection=AsyncMock(
            return_value=SimpleNamespace(
                payload_schema={
                    "user_id": {},
                    "course_id": {},
                    "document_type": {},
                    "file_hash": {},
                }
            )
        ),
        count=AsyncMock(return_value=SimpleNamespace(count=0)),
        scroll=AsyncMock(
            return_value=([SimpleNamespace(vector={"dense": syllabus_vec})], None)
        ),
        upsert=AsyncMock(),
    )
    embedder = SimpleNamespace(embed_passages=MagicMock(return_value=note_vecs))

    res = await index_pdf(
        client,
        embedder,
        pdf_bytes,
        document_id="notes1",
        user_id="u1",
        course_id="c1",
        document_type="notes",
    )

    assert res["chunks_indexed"] == 1
    assert res["out_of_syllabus_filtered"] == 1
    upserted_points = client.upsert.call_args.kwargs["points"]
    assert len(upserted_points) == 1
    assert "TCP" in upserted_points[0].payload["text"]


@pytest.mark.asyncio
async def test_index_pdf_rejects_entirely_out_of_syllabus_document():
    from unittest.mock import MagicMock

    import pymupdf as fitz

    from app.ingestion.indexer import index_pdf

    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_text((72, 72), "Completely unrelated cooking instructions")
    pdf_bytes = doc.tobytes()
    doc.close()

    client = SimpleNamespace(
        collection_exists=AsyncMock(return_value=True),
        get_collection=AsyncMock(
            return_value=SimpleNamespace(
                payload_schema={
                    "user_id": {},
                    "course_id": {},
                    "document_type": {},
                    "file_hash": {},
                }
            )
        ),
        count=AsyncMock(return_value=SimpleNamespace(count=0)),
        scroll=AsyncMock(
            return_value=([SimpleNamespace(vector={"dense": [1.0, 0.0, 0.0]})], None)
        ),
        upsert=AsyncMock(),
    )
    embedder = SimpleNamespace(
        embed_passages=MagicMock(return_value=[[0.0, 1.0, 0.0]])
    )

    with pytest.raises(ValueError, match="out of syllabus scope"):
        await index_pdf(
            client,
            embedder,
            pdf_bytes,
            document_id="bad1",
            user_id="u1",
            course_id="c1",
            document_type="notes",
        )
    assert client.upsert.await_count == 0
