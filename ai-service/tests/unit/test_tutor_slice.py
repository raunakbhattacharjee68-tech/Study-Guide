from types import SimpleNamespace
from typing import Any, cast
from unittest.mock import AsyncMock

import pymupdf as fitz
import pytest
from qdrant_client import AsyncQdrantClient

import app.agents.tutor.agent as tutor_agent
from app.agents.tutor.agent import _sigmoid_confidence, run_tutor_agent
from app.agents.tutor.prompts import render_materials
from app.core.config import settings
from app.graphs.study_room.graph import GraphContext, study_room_graph
from app.ingestion.indexer import ensure_collection
from app.ingestion.pdf_parser import chunk_pages, parse_pdf_with_metadata
from app.retrieval.hybrid import HybridRetriever
from app.schemas.agent import TutorOutput


def test_chunk_pages_splits_text_and_preserves_page_numbers():
    chunks = chunk_pages({2: "four five", 1: "one two three", 3: "   "}, "notes", chunk_tokens=2)

    assert [(chunk["page_number"], chunk["text"]) for chunk in chunks] == [
        (1, "one two"),
        (1, "two three"),
        (2, "four five"),
    ]
    assert all(chunk["document_id"] == "notes" for chunk in chunks)


@pytest.mark.asyncio
async def test_parse_pdf_uses_gemini_per_batch_and_maps_page_numbers(
    monkeypatch: pytest.MonkeyPatch,
):
    import app.ingestion.pdf_parser as parser_mod

    document = fitz.open()
    for _ in range(7):
        document.new_page()  # image-only/blank pages: no embedded text layer
    pdf_bytes = document.tobytes()
    document.close()

    monkeypatch.setattr(parser_mod.settings, "PDF_PAGES_PER_REQUEST", 3)
    monkeypatch.setattr(parser_mod, "_gemini_client", lambda: object())
    batch_sizes: list[int] = []

    async def fake_transcribe(client, batch_bytes, n_pages):
        batch_sizes.append(n_pages)
        return {i: f"handwritten line {i}" for i in range(1, n_pages + 1)}

    monkeypatch.setattr(parser_mod, "_transcribe_batch", fake_transcribe)

    chunks, page_count = await parse_pdf_with_metadata(pdf_bytes, "notes")

    assert page_count == 7
    assert sorted(batch_sizes) == [1, 3, 3]
    assert [c["page_number"] for c in chunks] == [1, 2, 3, 4, 5, 6, 7]
    assert chunks[3]["text"] == "handwritten line 1"  # page 4 = batch 2, local page 1


@pytest.mark.asyncio
async def test_transcribe_batch_sends_pdf_to_gemini_and_parses_json():
    from app.ingestion.pdf_parser import _transcribe_batch

    generate = AsyncMock(
        return_value=SimpleNamespace(
            parsed=None,
            text='{"pages":[{"page_number":1,"text":"$E=mc^2$"},'
            '{"page_number":9,"text":"hallucinated"}]}',
        )
    )
    client = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=generate)))

    result = await _transcribe_batch(client, b"%PDF-1.4", n_pages=2)

    assert result == {1: "$E=mc^2$"}  # out-of-range page dropped
    sent = generate.await_args.kwargs
    assert sent["contents"][0].inline_data.mime_type == "application/pdf"
    assert sent["config"].response_mime_type == "application/json"


@pytest.mark.asyncio
async def test_parse_pdf_skips_gemini_when_text_layer_exists(
    monkeypatch: pytest.MonkeyPatch,
):
    import app.ingestion.pdf_parser as parser_mod

    document = fitz.open()
    page1 = document.new_page()
    page1.insert_text((72, 72), "Unit 1: Graph Theory and Shortest Paths")
    page2 = document.new_page()
    page2.insert_text((72, 72), "Unit 2: Dynamic Programming")
    pdf_bytes = document.tobytes()
    document.close()

    def fail_if_called():
        raise AssertionError("Gemini client should not be called for text-layer PDFs")

    monkeypatch.setattr(parser_mod, "_gemini_client", fail_if_called)

    chunks, page_count = await parse_pdf_with_metadata(pdf_bytes, "syllabus")

    assert page_count == 2
    assert [(c["page_number"], c["text"]) for c in chunks] == [
        (1, "Unit 1: Graph Theory and Shortest Paths"),
        (2, "Unit 2: Dynamic Programming"),
    ]


@pytest.mark.asyncio
async def test_parse_pdf_hybrid_only_sends_non_text_pages_to_gemini(
    monkeypatch: pytest.MonkeyPatch,
):
    import app.ingestion.pdf_parser as parser_mod

    document = fitz.open()
    p1 = document.new_page()
    p1.insert_text((72, 72), "Digital page one with embedded text")
    document.new_page()  # page 2: no text layer -> needs Gemini
    p3 = document.new_page()
    p3.insert_text((72, 72), "Digital page three with embedded text")
    pdf_bytes = document.tobytes()
    document.close()

    monkeypatch.setattr(parser_mod, "_gemini_client", lambda: object())
    batch_sizes: list[int] = []

    async def fake_transcribe(client, batch_bytes, n_pages):
        batch_sizes.append(n_pages)
        return {1: "OCR text from page two"}

    monkeypatch.setattr(parser_mod, "_transcribe_batch", fake_transcribe)

    chunks, page_count = await parse_pdf_with_metadata(pdf_bytes, "notes")

    assert page_count == 3
    assert batch_sizes == [1]
    assert [(c["page_number"], c["text"]) for c in chunks] == [
        (1, "Digital page one with embedded text"),
        (2, "OCR text from page two"),
        (3, "Digital page three with embedded text"),
    ]


def test_tutor_prompt_wraps_chunks_and_confidence_uses_top_score():
    chunks = [
        {
            "document_id": "notes",
            "page_number": 3,
            "text": "A supporting fact",
            "rerank_score": 0.0,
        }
    ]

    assert (
        render_materials(chunks)
        == '<course_material index="1" document_id="notes" page="3">\n'
        "A supporting fact\n</course_material>"
    )
    assert _sigmoid_confidence(chunks) == 0.5
    assert _sigmoid_confidence([]) == 0.0


@pytest.mark.asyncio
async def test_tutor_returns_helpful_message_without_chunks(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    result = await run_tutor_agent("Explain this topic", [])

    assert "couldn't find matching notes" in result["response"]
    assert result["citations"] == []
    assert result["confidence"] == 0.0


@pytest.mark.asyncio
async def test_tutor_maps_model_citations_to_retrieved_chunks(monkeypatch):
    class StructuredLLM:
        async def ainvoke(self, messages):
            return {
                "answer": "Photosynthesis converts light into chemical energy.",
                "cited_chunk_indices": [1, 7, 1],
                "follow_up_suggestions": ["What is chlorophyll?"],
            }

    class GeminiModel:
        def __init__(self, **kwargs):
            assert kwargs["model"] == settings.GEMINI_MODEL

        def with_structured_output(self, schema, method):
            assert schema is TutorOutput
            assert method == "json_schema"
            return StructuredLLM()

    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(tutor_agent, "ChatGoogleGenerativeAI", GeminiModel)

    result = await run_tutor_agent(
        "Explain photosynthesis",
        [
            {
                "document_id": "biology",
                "page_number": 4,
                "section": "Energy",
                "text": "Plants convert light into chemical energy.",
                "rerank_score": 0.0,
            }
        ],
    )

    assert result["response"].startswith("Photosynthesis")
    assert len(result["citations"]) == 1
    assert result["citations"][0].snippet == "Plants convert light into chemical energy."
    assert result["confidence"] == 0.5


@pytest.mark.asyncio
async def test_study_room_graph_injects_retriever_context(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    class EmptyRetriever:
        async def search(
            self, query: str, user_id: str, course_id: str, top_k: int = 5
        ) -> list[dict[str, Any]]:
            return []

    final_state = await study_room_graph.ainvoke(
        {
            "user_id": "u1",
            "course_id": "c1",
            "question": "Summarize these notes",
            "retrieved_chunks": [],
            "response": "",
            "citations": [],
            "confidence": 0.0,
            "suggestions": [],
        },
        context=GraphContext(retriever=cast(HybridRetriever, EmptyRetriever())),
    )

    assert "couldn't find matching notes" in final_state["response"]
    assert final_state["retrieved_chunks"] == []


@pytest.mark.asyncio
async def test_ensure_collection_creates_missing_tenant_indexes():
    create_collection = AsyncMock()
    create_payload_index = AsyncMock()
    client = cast(
        AsyncQdrantClient,
        SimpleNamespace(
            collection_exists=AsyncMock(return_value=False),
            create_collection=create_collection,
            get_collection=AsyncMock(
                return_value=SimpleNamespace(payload_schema={})
            ),
            create_payload_index=create_payload_index,
        ),
    )

    await ensure_collection(client)

    assert create_collection.await_count == 1
    assert create_payload_index.await_count == 4
    assert {
        call.kwargs["field_name"] for call in create_payload_index.await_args_list
    } == {"user_id", "course_id", "document_type", "file_hash"}


@pytest.mark.asyncio
async def test_study_room_graph_scopes_notes_by_syllabus(
    monkeypatch: pytest.MonkeyPatch,
):
    from app.graphs.study_room import graph as study_graph_mod

    calls: list[dict[str, Any]] = []

    class ScopedRetriever:
        async def search(
            self,
            query: str,
            user_id: str,
            course_id: str,
            top_k: int = 5,
            document_types: list[str] | None = None,
        ) -> list[dict[str, Any]]:
            calls.append({"query": query, "document_types": document_types})
            if document_types == ["syllabus"]:
                return [{"text": "Module 2: TCP Congestion Control"}]
            return [
                {
                    "document_id": "notes1",
                    "page_number": 3,
                    "section": "TCP",
                    "text": "AIMD adjusts congestion window.",
                    "rerank_score": 0.9,
                }
            ]

    tutor_calls: list[dict[str, Any]] = []

    async def fake_tutor(
        question: str,
        chunks: list[dict[str, Any]],
        syllabus_text: str = "",
        subject_name: str = "",
    ) -> dict[str, Any]:
        tutor_calls.append(
            {
                "question": question,
                "syllabus_text": syllabus_text,
                "subject_name": subject_name,
            }
        )
        return {
            "response": "AIMD explained",
            "citations": [],
            "confidence": 0.9,
            "suggestions": [],
        }

    monkeypatch.setattr(study_graph_mod, "run_tutor_agent", fake_tutor)

    final_state = await study_room_graph.ainvoke(
        {
            "user_id": "u1",
            "course_id": "c1",
            "subject_name": "Computer Networks",
            "syllabus_text": "Module 2: TCP Congestion Control",
            "question": "Explain congestion control",
            "retrieved_chunks": [],
            "response": "",
            "citations": [],
            "confidence": 0.0,
            "suggestions": [],
        },
        context=GraphContext(retriever=cast(HybridRetriever, ScopedRetriever())),
    )

    assert len(calls) == 1
    assert calls[0]["document_types"] == ["notes"]
    assert "TCP Congestion Control" in calls[0]["query"]
    assert tutor_calls[0]["syllabus_text"] == "Module 2: TCP Congestion Control"
    assert tutor_calls[0]["subject_name"] == "Computer Networks"
    assert final_state["response"] == "AIMD explained"



@pytest.mark.asyncio
async def test_tutor_answers_with_own_knowledge_when_notes_are_empty(monkeypatch):
    class StructuredLLM:
        async def ainvoke(self, messages):
            return {
                "answer": "A Bloom filter is a space-efficient probabilistic data structure.",
                "cited_chunk_indices": [],
                "follow_up_suggestions": ["How do false positives happen in Bloom filters?"],
            }

    class GeminiModel:
        def __init__(self, **kwargs):
            pass

        def with_structured_output(self, schema, method):
            return StructuredLLM()

    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(tutor_agent, "ChatGoogleGenerativeAI", GeminiModel)

    result = await run_tutor_agent("How do Bloom filters work?", [])

    assert "Bloom filter" in result["response"]
    assert result["citations"] == []
    assert result["confidence"] == 0.0
