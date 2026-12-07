from dataclasses import dataclass
from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.runtime import Runtime

from app.agents.tutor.agent import run_tutor_agent
from app.retrieval.hybrid import HybridRetriever
from app.schemas.agent import Citation


class StudyRoomState(TypedDict):
    user_id: str
    course_id: str
    question: str
    retrieved_chunks: list[dict[str, Any]]
    response: str
    citations: list[Citation]
    confidence: float
    suggestions: list[str]


@dataclass
class GraphContext:
    retriever: HybridRetriever


async def retrieve_node(
    state: StudyRoomState, runtime: Runtime[GraphContext]
) -> dict[str, Any]:
    chunks = await runtime.context.retriever.search(
        query=state["question"],
        user_id=state["user_id"],
        course_id=state["course_id"],
        top_k=5,
    )
    return {"retrieved_chunks": chunks}


async def tutor_node(state: StudyRoomState) -> dict[str, Any]:
    return await run_tutor_agent(
        question=state["question"],
        chunks=state["retrieved_chunks"],
    )


def build_study_room_graph() -> CompiledStateGraph[
    StudyRoomState, GraphContext, StudyRoomState, StudyRoomState
]:
    builder = StateGraph(StudyRoomState, context_schema=GraphContext)
    builder.add_node("retrieve", retrieve_node)
    builder.add_node("tutor", tutor_node)
    builder.add_edge(START, "retrieve")
    builder.add_edge("retrieve", "tutor")
    builder.add_edge("tutor", END)
    return builder.compile()


study_room_graph = build_study_room_graph()
