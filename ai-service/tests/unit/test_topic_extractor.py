from typing import Any

import pymupdf as fitz
import pytest

import app.ingestion.topic_extractor as extractor_mod
from app.agents.pyq_ranker.ranker import run_pyq_ranker
from app.core.config import settings
from app.ingestion.topic_extractor import (
    _fallback_course_data,
    count_and_update_pyq_frequencies,
    extract_and_seed_syllabus_topics,
)


def _make_pdf(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    data = doc.tobytes()
    doc.close()
    return data


def _patch_gemini(monkeypatch: pytest.MonkeyPatch, mod: Any, payload_fn: Any) -> None:
    class _StructuredLLM:
        def __init__(self, schema: Any) -> None:
            self._schema = schema

        async def ainvoke(self, messages: Any) -> dict[str, Any]:
            return payload_fn(self._schema, messages)

    class _FakeGemini:
        def __init__(self, **kwargs: Any) -> None:
            self.kwargs = kwargs

        def with_structured_output(self, schema: Any, method: str) -> _StructuredLLM:
            assert method == "json_schema"
            return _StructuredLLM(schema)

    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(mod, "ChatGoogleGenerativeAI", _FakeGemini)


@pytest.mark.asyncio
async def test_syllabus_seeding_and_pyq_frequency_populate_ranker(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fallback_course_data.clear()
    monkeypatch.setattr(extractor_mod, "get_mongodb_client", lambda: None)

    def _llm_payload(schema: Any, msgs: Any) -> dict[str, Any]:
        if schema.__name__ == "SyllabusExtractionOutput":
            return {
                "topics": [
                    {"topic_id": "fd", "topic_name": "Functional Dependencies", "prerequisites": []},
                    {"topic_id": "bcnf", "topic_name": "BCNF", "prerequisites": ["fd"]},
                ]
            }
        return {
            "counts": [
                {"topic_id": "fd", "count": 2},
                {"topic_id": "bcnf", "count": 5},
            ]
        }

    _patch_gemini(monkeypatch, extractor_mod, _llm_payload)

    async def _fake_parse_pdf(
        pdf_bytes: bytes, doc_id: str, chunk_tokens: int = 800
    ) -> list[dict[str, Any]]:
        if doc_id == "syllabus":
            return [{"text": "Unit 1: Functional Dependencies. Unit 2: BCNF."}]
        return [{"text": "Q1: Define BCNF. Q2: Compute closure using FD."}]

    monkeypatch.setattr(extractor_mod, "parse_pdf", _fake_parse_pdf)

    seeded = await extract_and_seed_syllabus_topics(b"%PDF", "u1", "c1")
    assert len(seeded) == 2

    counts = await count_and_update_pyq_frequencies(b"%PDF", "u1", "c1")
    assert counts == {"fd": 2, "bcnf": 5}

    rankings = await run_pyq_ranker("u1", "c1")
    assert len(rankings) == 2
    assert rankings[0].topic_id == "bcnf"  # 0.5 * 5 = 2.5
    assert rankings[1].topic_id == "fd"  # 0.5 * 2 + prereq boost
    assert rankings[1].prerequisite_boost > 0.0


@pytest.mark.asyncio
async def test_count_pyq_frequencies_with_parsed_text(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fallback_course_data.clear()
    _fallback_course_data[("u2", "c2")] = {
        "topics": {
            "bcnf": {"topic_id": "bcnf", "topic_name": "BCNF", "mastery_score": 0.5},
        },
        "adjacency": {},
        "pyq_frequency": {"bcnf": 0.0},
    }
    monkeypatch.setattr(extractor_mod, "get_mongodb_client", lambda: None)

    def _llm_payload(schema: Any, msgs: Any) -> dict[str, Any]:
        return {"counts": [{"topic_id": "bcnf", "count": 3}]}

    _patch_gemini(monkeypatch, extractor_mod, _llm_payload)

    async def _fail_if_called(*args: Any, **kwargs: Any) -> list[dict[str, Any]]:
        raise AssertionError("parse_pdf should not be called when parsed_text is provided")

    monkeypatch.setattr(extractor_mod, "parse_pdf", _fail_if_called)

    counts = await count_and_update_pyq_frequencies(
        b"%PDF", "u2", "c2", parsed_text="Q1: Explain BCNF."
    )
    assert counts == {"bcnf": 3}
