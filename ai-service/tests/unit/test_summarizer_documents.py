from types import SimpleNamespace
from typing import Any

import pytest

import app.agents.summarizer.agent as summarizer_mod
from app.agents.summarizer.agent import (
    fetch_document_chunks,
    summarize_documents,
)
from app.core.config import settings


def _patch_plain_gemini(
    monkeypatch: pytest.MonkeyPatch,
    response_fn: Any,
) -> list[list[Any]]:
    calls: list[list[Any]] = []

    class _FakeGemini:
        def __init__(self, **kwargs: Any) -> None:
            self.kwargs = kwargs

        async def ainvoke(self, messages: list[Any]) -> Any:
            calls.append(messages)
            return SimpleNamespace(content=response_fn(messages, len(calls)))

    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(summarizer_mod, "ChatGoogleGenerativeAI", _FakeGemini)
    return calls


@pytest.mark.asyncio
async def test_summarize_documents_creates_labeled_sections_in_page_order(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls = _patch_plain_gemini(
        monkeypatch,
        lambda msgs, n: f"### Overview\nSummary block {n} [lec1, p. 1].",
    )

    result = await summarize_documents(
        user_id="u1",
        course_id="c1",
        mode="summary",
        subject_name="Algorithms",
        documents=[
            {"document_id": "lec1", "file_hash": "h1", "title": "Lecture 1.pdf"},
            {"document_id": "lec2", "file_hash": "h2", "title": "Lecture 2.pdf"},
        ],
        chunks_by_doc={
            "lec1": [
                {"document_id": "lec1", "page_number": 2, "section": "B", "text": "Page 2 text."},
                {"document_id": "lec1", "page_number": 1, "section": "A", "text": "Page 1 text."},
            ],
            "lec2": [
                {"document_id": "lec2", "page_number": 1, "section": "Intro", "text": "Graphs."},
            ],
        },
    )

    assert result["mode"] == "summary"
    assert result["chunk_count"] == 3
    assert len(result["documents_processed"]) == 2
    assert "# Algorithms — PDF Summary" in result["markdown"]
    assert "## Lecture 1.pdf" in result["markdown"]
    assert "## Lecture 2.pdf" in result["markdown"]
    # Verify page 1 appeared before page 2 in the prompt sent to Gemini
    first_user_prompt = calls[0][-1].content
    assert first_user_prompt.index("Page 1 text.") < first_user_prompt.index("Page 2 text.")


@pytest.mark.asyncio
async def test_summarize_documents_formulas_mode_with_map_reduce(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(summarizer_mod, "MAX_SINGLE_PASS_CHARS", 100)
    monkeypatch.setattr(summarizer_mod, "BATCH_TARGET_CHARS", 80)

    def _reply(msgs: list[Any], call_idx: int) -> str:
        if "consolidating partial formula sheet" in msgs[0].content:
            return "### Recurrences\n$$T(n) = 2T(n/2) + O(n)$$ [notes, p. 1]"
        return f"Partial formula batch {call_idx}"

    calls = _patch_plain_gemini(monkeypatch, _reply)

    result = await summarize_documents(
        user_id="u1",
        course_id="c1",
        mode="formulas",
        subject_name="Algorithms",
        documents=[{"document_id": "notes", "title": "Notes.pdf"}],
        chunks_by_doc={
            "notes": [
                {"document_id": "notes", "page_number": 1, "text": "A" * 70},
                {"document_id": "notes", "page_number": 2, "text": "B" * 70},
            ]
        },
    )

    # 2 batch calls + 1 merge call
    assert len(calls) == 3
    assert "# Algorithms — Formula Sheet" in result["markdown"]
    assert "## Notes.pdf" in result["markdown"]
    assert "$$T(n) = 2T(n/2) + O(n)$$" in result["markdown"]


@pytest.mark.asyncio
async def test_fetch_document_chunks_prefers_file_hash_and_falls_back_to_document_id() -> None:
    seen_filters: list[dict[str, str]] = []

    class _FakeQdrant:
        async def scroll(self, *, scroll_filter: Any, **kwargs: Any):
            conds = {c.key: c.match.value for c in scroll_filter.must}
            seen_filters.append(conds)
            if conds.get("file_hash") == "missing-hash":
                return [], None
            return [
                SimpleNamespace(
                    payload={"document_id": "doc1", "page_number": 3, "section": "S2", "text": "Three"}
                ),
                SimpleNamespace(
                    payload={"document_id": "doc1", "page_number": 1, "section": "S1", "text": "One"}
                ),
            ], None

    chunks = await fetch_document_chunks(
        _FakeQdrant(),
        user_id="u1",
        course_id="c1",
        file_hash="missing-hash",
        document_id="doc1",
    )

    assert len(seen_filters) == 2
    assert seen_filters[0]["file_hash"] == "missing-hash"
    assert seen_filters[1]["document_id"] == "doc1"
    assert [c["page_number"] for c in chunks] == [1, 3]
