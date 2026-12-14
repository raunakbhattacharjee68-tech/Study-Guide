"""Study Room LangGraph workflow: Router -> Tutor | (Skeptic -> Verifier) -> Summarizer."""

import inspect
from dataclasses import dataclass
from typing import Any, cast

from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.runtime import Runtime

from app.agents.router.agent import run_router_agent
from app.agents.skeptic.agent import run_skeptic_agent
from app.agents.summarizer.agent import run_summarizer_agent
from app.agents.tutor.agent import run_tutor_agent
from app.graphs.study_room.state import StudyRoomState
from app.retrieval.hybrid import HybridRetriever
from app.schemas.agent import Citation, MistakeEntry


@dataclass
class GraphContext:
    retriever: HybridRetriever


def _required_identity(state: StudyRoomState) -> tuple[str, str]:
    user_id = state.get("user_id")
    course_id = state.get("course_id")
    if user_id is None or course_id is None:
        raise ValueError("Study Room state requires user_id and course_id")
    return user_id, course_id


def _entry_branch(state: StudyRoomState) -> str:
    if state.get("action") == "wrap_up":
        return "summarizer"
    route = state.get("route", "")
    if route == "auto":
        return "router"
    if route == "skeptic":
        return "skeptic"
    return "retrieve"


async def router_node(state: StudyRoomState) -> dict[str, Any]:
    text = state.get("message") or state.get("question") or ""
    decision = await run_router_agent(
        text, last_tutor_question=state.get("last_tutor_question", "")
    )
    return {
        "route": decision.route,
        "topic": state.get("topic") or decision.topic,
        "question": text,
    }


def _after_router(state: StudyRoomState) -> str:
    return "skeptic" if state.get("route") == "skeptic" else "retrieve"


async def _search_notes_scoped_by_syllabus(
    retriever: HybridRetriever,
    *,
    query: str,
    user_id: str,
    course_id: str,
    top_k: int = 5,
    syllabus_text: str = "",
) -> list[dict[str, Any]]:
    """Search subject notes scoped to the subject's text syllabus."""
    supports_doc_types = (
        "document_types" in inspect.signature(retriever.search).parameters
    )
    scoped_query = query
    clean_syllabus = (syllabus_text or "").strip()
    if clean_syllabus:
        scoped_query = f"{query}\nSyllabus scope: {clean_syllabus[:600]}"

    if not supports_doc_types:
        return await retriever.search(
            query=scoped_query, user_id=user_id, course_id=course_id, top_k=top_k
        )

    return await retriever.search(
        query=scoped_query,
        user_id=user_id,
        course_id=course_id,
        top_k=top_k,
        document_types=["notes"],
    )


async def retrieve_node(
    state: StudyRoomState, runtime: Runtime[GraphContext]
) -> dict[str, Any]:
    query = state.get("question") or state.get("message") or ""
    user_id, course_id = _required_identity(state)
    chunks = await _search_notes_scoped_by_syllabus(
        runtime.context.retriever,
        query=query,
        user_id=user_id,
        course_id=course_id,
        top_k=5,
        syllabus_text=state.get("syllabus_text", ""),
    )
    return {"retrieved_chunks": chunks}


async def tutor_node(state: StudyRoomState) -> dict[str, Any]:
    query = state.get("question") or state.get("message") or ""
    missed = state.get("missed_topics") or []
    if missed:
        query = (
            f"{query}\n\n[Quiz Arena context: student recently missed: "
            f"{', '.join(missed)}]"
        )
    result = await run_tutor_agent(
        question=query,
        chunks=state.get("retrieved_chunks", []),
        syllabus_text=state.get("syllabus_text", ""),
        subject_name=state.get("subject_name", ""),
    )
    result["mode"] = "tutor"
    result["last_tutor_question"] = result.get("follow_up_question", "")
    return result


async def skeptic_node(
    state: StudyRoomState, runtime: Runtime[GraphContext]
) -> dict[str, Any]:
    claim = state.get("message") or state.get("question") or ""
    attempts = int(state.get("socratic_attempts", 0))
    history = list(state.get("socratic_history", []))
    tutor_question = state.get("last_tutor_question", "")
    user_id, course_id = _required_identity(state)
    result = await run_skeptic_agent(
        student_claim=claim,
        user_id=user_id,
        course_id=course_id,
        topic=state.get("topic", "General"),
        socratic_attempts=attempts,
        socratic_history=history,
        tutor_question=tutor_question,
        retriever=runtime.context.retriever,
    )

    mistake_log = list(state.get("mistake_log", []))
    if result.get("mistake_entry") is not None:
        mistake_log.append(result["mistake_entry"])

    citations: list[Citation] = []
    cit = result.get("citation")
    if isinstance(cit, dict) and "document_id" in cit:
        citations.append(
            Citation(
                document_id=str(cit["document_id"]),
                page_number=int(cit.get("page_number", 1)),
                section=str(cit.get("section", "General")),
                snippet=str(cit.get("snippet", "")),
            )
        )

    return {
        "response": result["response"],
        "mode": result["mode"],
        "citations": citations,
        "confidence": 1.0 if result["verdict"] == "contradicted" else 0.5,
        "suggestions": [],
        "socratic_attempts": result["socratic_attempts"],
        "socratic_history": result["socratic_history"],
        "last_tutor_question": "",
        "mistake_log": mistake_log,
        "status_indicator": "Checked your notes",
    }


async def summarizer_node(state: StudyRoomState) -> dict[str, Any]:
    mistake_log = cast(
        list[MistakeEntry | dict[str, Any]], state.get("mistake_log", [])
    )
    result = await run_summarizer_agent(mistake_log)
    return {
        "response": result["cheat_sheet_markdown"],
        "cheat_sheet_markdown": result["cheat_sheet_markdown"],
        "mode": "wrap_up",
        "citations": [],
        "confidence": 1.0,
        "suggestions": [],
    }


# pyrefly: ignore[bad-specialization]
def build_study_room_graph() -> CompiledStateGraph[
    StudyRoomState, GraphContext, StudyRoomState, StudyRoomState
]:
    # pyrefly: ignore[bad-specialization]
    builder = StateGraph(StudyRoomState, context_schema=GraphContext)
    builder.add_node("router", router_node)
    builder.add_node("retrieve", retrieve_node)
    builder.add_node("tutor", tutor_node)
    builder.add_node("skeptic", skeptic_node)
    builder.add_node("summarizer", summarizer_node)

    builder.add_conditional_edges(
        START,
        _entry_branch,
        {
            "router": "router",
            "retrieve": "retrieve",
            "skeptic": "skeptic",
            "summarizer": "summarizer",
        },
    )
    builder.add_conditional_edges(
        "router",
        _after_router,
        {"retrieve": "retrieve", "skeptic": "skeptic"},
    )
    builder.add_edge("retrieve", "tutor")
    builder.add_edge("tutor", END)
    builder.add_edge("skeptic", END)
    builder.add_edge("summarizer", END)
    return builder.compile()


study_room_graph = build_study_room_graph()
