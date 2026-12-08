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
from app.ingestion.pdf_parser import parse_pdf
from app.retrieval.hybrid import HybridRetriever
from app.schemas.agent import TutorOutput


def test_parse_pdf_splits_text_and_preserves_page_numbers():
    document = fitz.open()
    for text in ("one two three", "four five"):
        page = document.new_page()
        page.insert_text((72, 72), text)
    pdf_bytes = document.tobytes()
    document.close()

    chunks = parse_pdf(pdf_bytes, "notes", chunk_tokens=2)

    assert [(chunk["page_number"], chunk["text"]) for chunk in chunks] == [
        (1, "one two"),
        (1, "two three"),
        (2, "four five"),
    ]
    assert all(chunk["document_id"] == "notes" for chunk in chunks)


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
async def test_tutor_returns_helpful_message_without_chunks():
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
async def test_study_room_graph_injects_retriever_context():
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
    assert create_payload_index.await_count == 2
    assert {
        call.kwargs["field_name"] for call in create_payload_index.await_args_list
    } == {"user_id", "course_id"}
