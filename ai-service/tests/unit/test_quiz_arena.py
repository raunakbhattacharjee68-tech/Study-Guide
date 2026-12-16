from typing import Any

import pytest

import app.agents.quizmaster.agent as quizmaster_mod
import app.verification.structured_verifier as verifier_mod
from app.agents.pyq_ranker.ranker import rank_topics
from app.agents.quizmaster.agent import (
    generate_drill,
    grade_drill,
    persist_quiz_results,
)
from app.core.config import settings
from app.graphs.quiz_arena.graph import QuizArenaContext, quiz_arena_graph
from app.graphs.study_room.state import session_store
from app.schemas.agent import QuizAnswerSubmission, QuizQuestion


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


def test_pyq_ranker_sorts_by_weakness_times_frequency_plus_prereq_boost() -> None:
    stats = [
        {"topic_id": "sql", "topic_name": "SQL Joins", "mastery_score": 0.8, "pyq_frequency": 3},
        {"topic_id": "fd", "topic_name": "Functional Dependencies", "mastery_score": 0.4, "pyq_frequency": 2},
        {"topic_id": "norm", "topic_name": "Normalization", "mastery_score": 0.2, "pyq_frequency": 4},
    ]
    adjacency = {
        "fd": ["norm", "bcnf"],  # unlocks weak topics -> gets prereq boost
    }

    ranked = rank_topics(stats, adjacency_list=adjacency, boost_factor=2.0)

    assert ranked[0].topic_id == "norm"  # 0.8 * 4 = 3.2
    assert ranked[1].topic_id == "fd"  # 0.6 * 2 + boost > sql (0.2 * 3 = 0.6)
    assert ranked[1].prerequisite_boost > 0.0
    assert ranked[1].unlocked_dependents == ["norm", "bcnf"]
    assert ranked[2].topic_id == "sql"


@pytest.mark.asyncio
async def test_quizmaster_generates_five_question_drill(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    questions = [
        QuizQuestion(
            question_id=f"q{i}",
            topic="Indexing",
            question=f"Question {i}?",
            expected_answer=f"Answer {i}",
            source_citation="[dbms, p. 10]",
        ).model_dump()
        for i in range(1, 6)
    ]
    _patch_gemini(monkeypatch, quizmaster_mod, lambda s, m: {"questions": questions})

    retriever = _DummyRetriever(
        [
            {
                "document_id": "dbms",
                "page_number": 10,
                "text": "B+ trees keep all data pointers in leaf nodes.",
                "rerank_score": 2.0,
            }
        ]
    )
    drill = await generate_drill("u1", "c1", topic="Indexing", retriever=retriever)

    assert len(drill) == 5
    assert drill[0].question_id == "q1"
    assert drill[0].source_citation == "[dbms, p. 10]"


@pytest.mark.asyncio
async def test_quizmaster_grades_via_verifier_and_syncs_mode1_and_mongo(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    session_store.clear("u1", "c1", "sess1")

    def _verifier_payload(schema: Any, msgs: Any) -> dict[str, Any]:
        content = msgs[-1].content
        if "Student Answer: In leaf nodes" in content:
            return {
                "verdict": "supported",
                "evidence": "B+ trees store data pointers in leaf nodes.",
                "correct_version": "",
                "cited_index": 1,
            }
        return {
            "verdict": "contradicted",
            "evidence": "UDP is connectionless.",
            "correct_version": "UDP is connectionless and has no handshake.",
            "cited_index": 1,
        }

    _patch_gemini(monkeypatch, verifier_mod, _verifier_payload)

    # Fake MongoDB collections
    inserted_attempts: list[dict[str, Any]] = []
    updated_mastery: list[dict[str, Any]] = []

    class _FakeCollection:
        def __init__(self, name: str) -> None:
            self.name = name

        async def insert_one(self, doc: dict[str, Any]) -> None:
            inserted_attempts.append(doc)

        async def find_one(self, query: dict[str, Any]) -> dict[str, Any] | None:
            return {"score": 0.5}

        async def update_one(
            self, filt: dict[str, Any], update: dict[str, Any], upsert: bool = False
        ) -> None:
            updated_mastery.append(update["$set"])

    class _FakeDB:
        quiz_attempts = _FakeCollection("quiz_attempts")
        masteries = _FakeCollection("masteries")

    class _FakeMongo:
        def get_database(self) -> _FakeDB:
            return _FakeDB()

    monkeypatch.setattr(quizmaster_mod, "get_mongodb_client", lambda: _FakeMongo())

    retriever = _DummyRetriever(
        [
            {
                "document_id": "notes",
                "page_number": 5,
                "text": "B+ trees store data pointers in leaf nodes. UDP is connectionless.",
                "rerank_score": 2.0,
            }
        ]
    )

    submissions = [
        QuizAnswerSubmission(
            question_id="q1",
            topic="B+ Trees",
            question="Where do B+ trees store data pointers?",
            user_answer="In leaf nodes",
        ),
        QuizAnswerSubmission(
            question_id="q2",
            topic="UDP",
            question="Does UDP use a 3-way handshake?",
            user_answer="Yes, UDP uses a 3-way handshake",
        ),
    ]

    result, mistakes = await grade_drill("u1", "c1", submissions, retriever=retriever)
    assert result.score == 1
    assert result.total == 2
    assert result.missed_topics == ["UDP"]
    assert len(mistakes) == 1

    await persist_quiz_results("u1", "c1", "sess1", result, mistakes)

    # Mode 1 session memory now knows what was missed
    memory = session_store.get("u1", "c1", "sess1")
    assert memory.missed_topics == ["UDP"]
    assert len(memory.mistake_log) == 1

    # MongoDB updated (quiz_attempts only; Node backend owns masteries)
    assert len(inserted_attempts) == 1
    assert len(updated_mastery) == 0


@pytest.mark.asyncio
async def test_quiz_arena_graph_grade_flow(monkeypatch: pytest.MonkeyPatch) -> None:
    session_store.clear("u2", "c2", "s2")
    _patch_gemini(
        monkeypatch,
        verifier_mod,
        lambda s, m: {
            "verdict": "contradicted",
            "evidence": "HTTP is stateless.",
            "correct_version": "HTTP is stateless.",
            "cited_index": 1,
        },
    )
    monkeypatch.setattr(quizmaster_mod, "get_mongodb_client", lambda: None)

    retriever = _DummyRetriever(
        [{"document_id": "web", "page_number": 1, "text": "HTTP is stateless.", "rerank_score": 2.0}]
    )
    out = await quiz_arena_graph.ainvoke(
        {
            "user_id": "u2",
            "course_id": "c2",
            "session_id": "s2",
            "action": "grade",
            "submissions": [
                {
                    "question_id": "q1",
                    "topic": "HTTP",
                    "question": "Is HTTP stateful?",
                    "user_answer": "Yes",
                }
            ],
        },
        context=QuizArenaContext(retriever=retriever),
    )

    assert out["drill_result"].score == 0
    assert out["drill_result"].missed_topics == ["HTTP"]
    assert session_store.get("u2", "c2", "s2").missed_topics == ["HTTP"]



@pytest.mark.asyncio
async def test_quizmaster_uses_tavily_web_references_to_generate_questions(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured_prompts: list[str] = []

    async def fake_tavily(query: str, max_results: int = 4):
        return [
            {
                "title": "Bloom Filter Overview",
                "url": "https://example.com/bloom",
                "content": "Bloom filters test set membership with false positives possible.",
            }
        ]

    def _payload(schema: Any, msgs: Any) -> dict[str, Any]:
        captured_prompts.append(msgs[-1].content)
        return {
            "questions": [
                QuizQuestion(
                    question_id="q1",
                    topic="Bloom Filters",
                    question="Can a Bloom filter produce false negatives?",
                    expected_answer="No, false negatives are not possible.",
                    source_citation="[Tavily: Bloom Filter Overview]",
                ).model_dump()
            ]
        }

    monkeypatch.setattr(quizmaster_mod, "tavily_search", fake_tavily)
    _patch_gemini(monkeypatch, quizmaster_mod, _payload)

    drill = await generate_drill(
        "u1",
        "c1",
        topic="Bloom Filters",
        chunks=[],
        num_questions=1,
        subject_name="Algorithms",
    )

    assert len(drill) == 1
    assert "Tavily Web References" in captured_prompts[0]
    assert "Bloom Filter Overview" in captured_prompts[0]


@pytest.mark.asyncio
async def test_quizmaster_generates_from_syllabus_only_when_no_pyqs(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured_prompts: list[str] = []

    async def fake_tavily(query: str, max_results: int = 4):
        return []

    def _payload(schema: Any, msgs: Any) -> dict[str, Any]:
        captured_prompts.append(msgs[-1].content)
        return {
            "questions": [
                QuizQuestion(
                    question_id="q1",
                    topic="Processes",
                    question="Explain the difference between a process and a thread.",
                    expected_answer="A process has its own address space; threads share one.",
                    source_citation="[Syllabus]",
                ).model_dump()
            ]
        }

    class _ExplodingRetriever:
        async def search(self, *args: Any, **kwargs: Any) -> list[dict[str, Any]]:
            raise AssertionError("retriever.search should not be called in syllabus-only mode")

    monkeypatch.setattr(quizmaster_mod, "tavily_search", fake_tavily)
    _patch_gemini(monkeypatch, quizmaster_mod, _payload)

    drill = await generate_drill(
        "u1",
        "c1",
        topic="",
        retriever=_ExplodingRetriever(),
        num_questions=1,
        syllabus_text="Unit 1: Processes and Threads\nUnit 2: Deadlocks",
        subject_name="Operating Systems",
        has_pyq=False,
    )

    assert len(drill) == 1
    assert drill[0].source_citation == "[Syllabus]"
    assert "Syllabus-only" in captured_prompts[0]
    assert "Unit 1: Processes and Threads" in captured_prompts[0]


@pytest.mark.asyncio
async def test_quiz_arena_graph_skips_priority_when_no_pyqs(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def fake_tavily(query: str, max_results: int = 4):
        return []

    def _payload(schema: Any, msgs: Any) -> dict[str, Any]:
        return {
            "questions": [
                QuizQuestion(
                    question_id="q1",
                    topic="Normalization",
                    question="What is 3NF?",
                    expected_answer="No transitive dependencies on non-prime attributes.",
                    source_citation="[Syllabus]",
                ).model_dump()
            ]
        }

    monkeypatch.setattr(quizmaster_mod, "tavily_search", fake_tavily)
    _patch_gemini(monkeypatch, quizmaster_mod, _payload)

    out = await quiz_arena_graph.ainvoke(
        {
            "user_id": "u3",
            "course_id": "c3",
            "action": "generate",
            "has_pyq": False,
            "num_questions": 1,
            "syllabus_text": "Unit 1: Normalization (1NF, 2NF, 3NF, BCNF)",
            "subject_name": "DBMS",
        },
        context=QuizArenaContext(retriever=_DummyRetriever([])),
    )

    assert out["ranked_topics"] == []
    assert len(out["questions"]) == 1
    assert out["questions"][0].topic == "Normalization"
