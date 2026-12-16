"""Quiz Arena LangGraph workflow: PYQ Ranker -> Quizmaster -> Verifier -> Mastery Update."""

from dataclasses import dataclass
from typing import Any

from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.runtime import Runtime

from app.agents.pyq_ranker.ranker import run_pyq_ranker
from app.agents.quizmaster.agent import (
    generate_drill,
    grade_drill,
    persist_quiz_results,
)
from app.api.v1.endpoints.ingestion import resolve_course_readiness
from app.graphs.quiz_arena.state import QuizArenaState
from app.retrieval.hybrid import HybridRetriever


@dataclass
class QuizArenaContext:
    retriever: HybridRetriever


def _entry_branch(state: QuizArenaState) -> str:
    return "grade" if state.get("action") == "grade" else "rank"


async def rank_node(state: QuizArenaState) -> dict[str, Any]:
    has_pyq = state.get("has_pyq")
    if has_pyq is None and state.get("topic_stats") is None:
        readiness = await resolve_course_readiness(state["user_id"], state["course_id"])
        has_pyq = bool(readiness.get("has_pyq"))

    if has_pyq is False:
        return {"ranked_topics": [], "topic": state.get("topic", ""), "has_pyq": False}

    ranked = await run_pyq_ranker(
        user_id=state["user_id"],
        course_id=state["course_id"],
        topic_stats=state.get("topic_stats"),
        adjacency_list=state.get("adjacency_list"),
    )
    selected_topic = state.get("topic") or (ranked[0].topic_name if ranked else "")
    return {"ranked_topics": ranked, "topic": selected_topic, "has_pyq": True}


async def generate_node(
    state: QuizArenaState, runtime: Runtime[QuizArenaContext]
) -> dict[str, Any]:
    questions = await generate_drill(
        user_id=state["user_id"],
        course_id=state["course_id"],
        topic=state.get("topic", ""),
        retriever=runtime.context.retriever,
        num_questions=int(state.get("num_questions", 5)),
        syllabus_text=state.get("syllabus_text", ""),
        subject_name=state.get("subject_name", ""),
        has_pyq=state.get("has_pyq", True),
    )
    return {"questions": questions}


async def grade_node(
    state: QuizArenaState, runtime: Runtime[QuizArenaContext]
) -> dict[str, Any]:
    drill_result, mistakes = await grade_drill(
        user_id=state["user_id"],
        course_id=state["course_id"],
        submissions=state.get("submissions", []),
        retriever=runtime.context.retriever,
    )
    return {"drill_result": drill_result, "mistakes": mistakes}


async def mastery_update_node(state: QuizArenaState) -> dict[str, Any]:
    drill_result = state.get("drill_result")
    if drill_result is not None:
        await persist_quiz_results(
            user_id=state["user_id"],
            course_id=state["course_id"],
            session_id=state.get("session_id", "default"),
            drill_result=drill_result,
            mistakes=state.get("mistakes", []),
        )
    return {}


# pyrefly: ignore[bad-specialization]
def build_quiz_arena_graph() -> CompiledStateGraph[
    QuizArenaState, QuizArenaContext, QuizArenaState, QuizArenaState
]:
    # pyrefly: ignore[bad-specialization]
    builder = StateGraph(QuizArenaState, context_schema=QuizArenaContext)
    builder.add_node("rank", rank_node)
    builder.add_node("generate", generate_node)
    builder.add_node("grade", grade_node)
    builder.add_node("update_mastery", mastery_update_node)

    builder.add_conditional_edges(
        START,
        _entry_branch,
        {"rank": "rank", "grade": "grade"},
    )
    builder.add_edge("rank", "generate")
    builder.add_edge("generate", END)
    builder.add_edge("grade", "update_mastery")
    builder.add_edge("update_mastery", END)
    return builder.compile()


quiz_arena_graph = build_quiz_arena_graph()
