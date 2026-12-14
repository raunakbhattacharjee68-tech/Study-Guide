from typing import Any

import pytest

import app.agents.router.agent as router_agent
import app.agents.skeptic.agent as skeptic_agent
import app.agents.summarizer.agent as summarizer_agent
import app.agents.tutor.agent as tutor_agent
import app.verification.structured_verifier as verifier_mod
from app.agents.router.agent import run_router_agent
from app.agents.skeptic.agent import run_skeptic_agent
from app.agents.summarizer.agent import run_summarizer_agent
from app.core.config import settings
from app.graphs.study_room.graph import GraphContext, study_room_graph
from app.schemas.agent import (
    MistakeEntry,
    RouterOutput,
    SkepticLLMOutput,
    SummarizerLLMOutput,
    TutorOutput,
    VerifierLLMOutput,
    VerifierResult,
)
from app.verification.structured_verifier import verify_claim


class _DummyRetriever:
    def __init__(self, chunks: list[dict[str, Any]]) -> None:
        self._chunks = chunks

    async def search(
        self, query: str, user_id: str, course_id: str, top_k: int = 5
    ) -> list[dict[str, Any]]:
        return self._chunks[:top_k]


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
async def test_verifier_checks_notes_first_without_calling_tavily(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    tavily_called = False

    async def _fail_tavily(*args: Any, **kwargs: Any) -> list[dict[str, Any]]:
        nonlocal tavily_called
        tavily_called = True
        return []

    monkeypatch.setattr(verifier_mod, "tavily_search", _fail_tavily)
    _patch_gemini(
        monkeypatch,
        verifier_mod,
        lambda schema, _: {
            "verdict": "supported",
            "evidence": "TCP provides reliable, ordered delivery.",
            "correct_version": "",
            "cited_index": 1,
        },
    )

    retriever = _DummyRetriever(
        [
            {
                "document_id": "networks",
                "page_number": 12,
                "section": "Transport",
                "text": "TCP guarantees reliable, ordered byte-stream delivery.",
                "rerank_score": 2.5,
            }
        ]
    )
    result = await verify_claim(
        claim="TCP guarantees reliable ordered delivery.",
        user_id="u1",
        course_id="c1",
        retriever=retriever,
    )

    assert tavily_called is False
    assert result.verdict == "supported"
    assert result.source == "notes"
    assert result.page_or_url == "[networks, p. 12]"


@pytest.mark.asyncio
async def test_verifier_falls_back_to_tavily_when_notes_are_empty(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def _fake_tavily(query: str, max_results: int = 3) -> list[dict[str, Any]]:
        return [
            {
                "url": "https://example.com/udp",
                "title": "UDP Overview",
                "content": "UDP is connectionless and does not guarantee delivery.",
            }
        ]

    monkeypatch.setattr(verifier_mod, "tavily_search", _fake_tavily)
    _patch_gemini(
        monkeypatch,
        verifier_mod,
        lambda schema, _: {
            "verdict": "contradicted",
            "evidence": "UDP is connectionless and does not guarantee delivery.",
            "correct_version": "UDP does not guarantee delivery.",
            "cited_index": 1,
        },
    )

    result = await verify_claim(
        claim="UDP guarantees packet delivery.",
        user_id="u1",
        course_id="c1",
        retriever=_DummyRetriever([]),
    )

    assert result.verdict == "contradicted"
    assert result.source == "tavily"
    assert result.page_or_url == "https://example.com/udp"


@pytest.mark.asyncio
async def test_skeptic_ladder_probes_on_unclear_and_corrects_on_contradiction(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _patch_gemini(
        monkeypatch,
        skeptic_agent,
        lambda schema, msgs: {
            "socratic_question": "What if two packets arrive out of order?",
            "hard_correction": "Actually, UDP is connectionless ([notes, p. 4]).",
        },
    )

    unclear_result = await run_skeptic_agent(
        student_claim="Maybe TCP uses a handshake?",
        user_id="u1",
        course_id="c1",
        topic="TCP",
        socratic_attempts=0,
        verifier_result=VerifierResult(verdict="unclear", evidence="", source="none"),
    )
    assert unclear_result["mode"] == "socratic_probe"
    assert unclear_result["socratic_attempts"] == 1
    assert unclear_result["mistake_entry"] is None

    contradicted_result = await run_skeptic_agent(
        student_claim="UDP uses a 3-way handshake.",
        user_id="u1",
        course_id="c1",
        topic="UDP",
        socratic_attempts=0,
        verifier_result=VerifierResult(
            verdict="contradicted",
            evidence="UDP is connectionless with no handshake.",
            correct_version="UDP is connectionless and has no handshake.",
            source="notes",
            page_or_url="[notes, p. 4]",
        ),
    )
    assert contradicted_result["mode"] == "hard_correction"
    assert contradicted_result["mistake_entry"] is not None
    assert contradicted_result["mistake_entry"].page_or_url == "[notes, p. 4]"

    stuck_result = await run_skeptic_agent(
        student_claim="UDP still needs a handshake.",
        user_id="u1",
        course_id="c1",
        topic="UDP",
        socratic_attempts=2,
        verifier_result=VerifierResult(
            verdict="contradicted",
            evidence="",
            correct_version="UDP has no handshake.",
            source="none",
            page_or_url="",
        ),
    )
    assert stuck_result["mode"] == "hard_correction"
    assert stuck_result["mistake_entry"] is not None
    assert stuck_result["socratic_attempts"] == 0
    assert stuck_result["socratic_history"] == []


@pytest.mark.asyncio
async def test_skeptic_strict_limit_of_5_probes_answers_previous_and_resets(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured_prompts: list[str] = []

    def _mock_skeptic(schema, msgs):
        captured_prompts.append(msgs[-1].content)
        probe_num = len(captured_prompts)
        return {
            "socratic_question": f"What if edge case #{probe_num}?",
            "hard_correction": "Here are the correct answers for all previous questions.",
        }

    _patch_gemini(monkeypatch, skeptic_agent, _mock_skeptic)

    attempts = 0
    history: list[dict[str, str]] = []
    for i in range(1, 6):
        res = await run_skeptic_agent(
            student_claim=f"Attempt {i}",
            user_id="u1",
            course_id="c1",
            topic="Graphs",
            socratic_attempts=attempts,
            socratic_history=history,
            verifier_result=VerifierResult(verdict="unclear", evidence="", source="none"),
        )
        assert res["mode"] == "socratic_probe"
        assert res["socratic_attempts"] == i
        assert len(res["socratic_history"]) == i
        attempts = res["socratic_attempts"]
        history = res["socratic_history"]

    # 6th call after 5 probes must force hard_correction even on unclear verdict and reset
    final_res = await run_skeptic_agent(
        student_claim="Attempt 6",
        user_id="u1",
        course_id="c1",
        topic="Graphs",
        socratic_attempts=attempts,
        socratic_history=history,
        verifier_result=VerifierResult(verdict="unclear", evidence="", source="none"),
    )
    assert final_res["mode"] == "hard_correction"
    assert final_res["socratic_attempts"] == 0
    assert final_res["socratic_history"] == []
    correction_prompt = captured_prompts[-1]
    for i in range(1, 6):
        assert f"What if edge case #{i}?" in correction_prompt


@pytest.mark.asyncio
async def test_router_classifies_question_vs_claim(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _patch_gemini(
        monkeypatch,
        router_agent,
        lambda schema, msgs: (
            {"route": "tutor", "topic": "TCP Handshake"}
            if "?" in msgs[-1].content
            else {"route": "skeptic", "topic": "TCP Handshake"}
        ),
    )

    q_route = await run_router_agent("How does the TCP 3-way handshake work?")
    c_route = await run_router_agent("TCP uses a 2-way handshake.")
    assert q_route == RouterOutput(route="tutor", topic="TCP Handshake")
    assert c_route == RouterOutput(route="skeptic", topic="TCP Handshake")


@pytest.mark.asyncio
async def test_summarizer_prioritizes_repeated_mistakes_and_notes_overflow(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _patch_gemini(
        monkeypatch,
        summarizer_agent,
        lambda schema, _: {
            "hooks": [
                {"index": 1, "memory_hook": "UDP = Unreliable Datagram Protocol."},
                {"index": 2, "memory_hook": "Binary search needs sorted input."},
            ]
        },
    )

    mistakes = [
        MistakeEntry(
            topic="Algorithms",
            what_user_said="Binary search works on unsorted arrays",
            correct_version="Binary search requires a sorted array",
            source="notes",
            page_or_url="[algo, p. 3]",
        ),
        MistakeEntry(
            topic="Networking",
            what_user_said="UDP guarantees delivery",
            correct_version="UDP is best-effort and unreliable",
            source="notes",
            page_or_url="[net, p. 8]",
        ),
        MistakeEntry(
            topic="Networking",
            what_user_said="UDP guarantees delivery",
            correct_version="UDP is best-effort and unreliable",
            source="notes",
            page_or_url="[net, p. 8]",
        ),
        MistakeEntry(
            topic="OS",
            what_user_said="Threads have separate address spaces",
            correct_version="Threads share the process address space",
            source="notes",
            page_or_url="[os, p. 15]",
        ),
    ]

    result = await run_summarizer_agent(mistakes, max_items=2)

    assert result["total_mistakes"] == 3
    assert result["included_mistakes"] == 2
    assert result["overflow_count"] == 1
    md = result["cheat_sheet_markdown"]
    assert "❌ UDP guarantees delivery (×2)" in md
    assert "✅ UDP is best-effort and unreliable" in md
    assert "📄 [net, p. 8]" in md
    assert "💡 UDP = Unreliable Datagram Protocol." in md
    assert "Overflow:" in md


@pytest.mark.asyncio
async def test_study_room_graph_auto_routes_and_wraps_up(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _patch_gemini(
        monkeypatch,
        router_agent,
        lambda schema, _: {"route": "skeptic", "topic": "HTTP"},
    )
    _patch_gemini(
        monkeypatch,
        verifier_mod,
        lambda schema, _: {
            "verdict": "contradicted",
            "evidence": "HTTP is stateless.",
            "correct_version": "HTTP is a stateless protocol.",
            "cited_index": 1,
        },
    )
    _patch_gemini(
        monkeypatch,
        skeptic_agent,
        lambda schema, _: {
            "socratic_question": "",
            "hard_correction": "HTTP is stateless ([web, p. 2]).",
        },
    )
    _patch_gemini(
        monkeypatch,
        summarizer_agent,
        lambda schema, _: {
            "hooks": [{"index": 1, "memory_hook": "HTTP forgets every request."}]
        },
    )
    _patch_gemini(
        monkeypatch,
        tutor_agent,
        lambda schema, _: TutorOutput(
            answer="unused", cited_chunk_indices=[], follow_up_suggestions=[]
        ).model_dump(),
    )

    retriever = _DummyRetriever(
        [
            {
                "document_id": "web",
                "page_number": 2,
                "section": "HTTP",
                "text": "HTTP is a stateless protocol.",
                "rerank_score": 3.0,
            }
        ]
    )

    chat_state = await study_room_graph.ainvoke(
        {
            "user_id": "u1",
            "course_id": "c1",
            "message": "HTTP is stateful by default.",
            "route": "auto",
            "mistake_log": [],
            "socratic_attempts": 0,
        },
        context=GraphContext(retriever=retriever),
    )

    assert chat_state["mode"] == "hard_correction"
    assert len(chat_state["mistake_log"]) == 1

    wrap_state = await study_room_graph.ainvoke(
        {
            "user_id": "u1",
            "course_id": "c1",
            "action": "wrap_up",
            "mistake_log": chat_state["mistake_log"],
        },
        context=GraphContext(retriever=retriever),
    )

    assert wrap_state["mode"] == "wrap_up"
    assert "❌ HTTP is stateful by default." in wrap_state["cheat_sheet_markdown"]
    assert "💡 HTTP forgets every request." in wrap_state["cheat_sheet_markdown"]


@pytest.mark.asyncio
async def test_tutor_follow_up_question_hands_off_to_skeptic(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    router_inputs: list[str] = []
    verifier_inputs: list[str] = []

    def _mock_router(schema, msgs):
        content = msgs[-1].content
        router_inputs.append(content)
        if "Previous Tutor Follow-Up Question:" in content:
            return {"route": "skeptic", "topic": "Prim vs Kruskal"}
        return {"route": "tutor", "topic": "Prim vs Kruskal"}

    def _mock_verifier(schema, msgs):
        verifier_inputs.append(msgs[-1].content)
        return {
            "verdict": "unclear",
            "evidence": "Prim's uses a priority queue on vertices.",
            "correct_version": "",
            "cited_index": 1,
        }

    _patch_gemini(monkeypatch, router_agent, _mock_router)
    _patch_gemini(monkeypatch, verifier_mod, _mock_verifier)
    _patch_gemini(
        monkeypatch,
        tutor_agent,
        lambda schema, _: TutorOutput(
            answer="Prim's grows one tree from a root using a priority queue.",
            cited_chunk_indices=[1],
            follow_up_question="Why is Prim's preferred over Kruskal's on dense graphs?",
            follow_up_suggestions=["What is Kruskal's time complexity?"],
        ).model_dump(),
    )
    _patch_gemini(
        monkeypatch,
        skeptic_agent,
        lambda schema, _: {
            "socratic_question": "What if the graph has very few edges instead?",
            "hard_correction": "",
        },
    )

    retriever = _DummyRetriever(
        [
            {
                "document_id": "MST",
                "page_number": 5,
                "section": "Prim",
                "text": "Prim's algorithm is well-suited for dense graphs.",
                "rerank_score": 3.0,
            }
        ]
    )

    tutor_state = await study_room_graph.ainvoke(
        {
            "user_id": "u1",
            "course_id": "c1",
            "message": "Explain Prim's algorithm",
            "route": "auto",
            "mistake_log": [],
            "socratic_attempts": 0,
            "socratic_history": [],
            "last_tutor_question": "",
        },
        context=GraphContext(retriever=retriever),
    )

    assert tutor_state["mode"] == "tutor"
    assert "Why is Prim's preferred over Kruskal's on dense graphs?" in tutor_state["response"]
    assert (
        tutor_state["last_tutor_question"]
        == "Why is Prim's preferred over Kruskal's on dense graphs?"
    )

    # Student answers the Tutor's follow-up question -> Router routes to Skeptic & Verifier checks both
    skeptic_state = await study_room_graph.ainvoke(
        {
            "user_id": "u1",
            "course_id": "c1",
            "message": "Because it avoids sorting all edges.",
            "route": "auto",
            "mistake_log": tutor_state["mistake_log"],
            "socratic_attempts": tutor_state["socratic_attempts"],
            "socratic_history": tutor_state["socratic_history"],
            "last_tutor_question": tutor_state["last_tutor_question"],
        },
        context=GraphContext(retriever=retriever),
    )

    assert "Why is Prim's preferred over Kruskal's on dense graphs?" in router_inputs[-1]
    assert "Why is Prim's preferred over Kruskal's on dense graphs?" in verifier_inputs[-1]
    assert "Because it avoids sorting all edges." in verifier_inputs[-1]
    assert skeptic_state["mode"] == "socratic_probe"
    assert skeptic_state["socratic_attempts"] == 1
    assert skeptic_state["last_tutor_question"] == ""
