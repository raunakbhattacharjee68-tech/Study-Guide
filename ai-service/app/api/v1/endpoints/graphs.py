"""LangGraph workflow endpoints"""
from uuid import uuid4
from fastapi import APIRouter, BackgroundTasks, Depends
from typing import Dict, Any, Optional
from pydantic import BaseModel

from app.core.dependencies import get_retriever
from app.graphs.quiz_arena.graph import QuizArenaContext, quiz_arena_graph
from app.graphs.study_room.graph import GraphContext, study_room_graph
from app.graphs.study_room.state import session_store
from app.retrieval.hybrid import HybridRetriever

router = APIRouter()
_graph_runs: Dict[str, Dict[str, Any]] = {}


class GraphRunRequest(BaseModel):
    user_id: str
    course_id: str
    session_id: Optional[str] = None
    input_data: Dict[str, Any]
    config: Optional[Dict[str, Any]] = None


class GraphRunResponse(BaseModel):
    run_id: str
    status: str  # started, running, completed, failed
    graph_name: str


class GraphStatus(BaseModel):
    run_id: str
    status: str
    current_node: Optional[str] = None
    progress: float
    result: Optional[Dict[str, Any]] = None
    error: Optional[str] = None


# Study Room Graph
@router.post("/study-room/run", response_model=GraphRunResponse)
async def run_study_room_graph(
    request: GraphRunRequest,
    background_tasks: BackgroundTasks,
    retriever: HybridRetriever = Depends(get_retriever),
):
    """
    Execute the Study Room LangGraph workflow.
    Nodes: Router -> (Retrieve -> Tutor) | (Skeptic -> Verify) -> Summarizer
    """
    run_id = f"run_{uuid4().hex[:12]}"
    session_id = request.session_id or "default"
    memory = session_store.get(request.user_id, request.course_id, session_id)
    input_data = request.input_data
    message = str(input_data.get("message") or input_data.get("question") or "")
    action = str(input_data.get("action", "chat"))

    try:
        final_state = await study_room_graph.ainvoke(
            {
                "user_id": request.user_id,
                "course_id": request.course_id,
                "session_id": session_id,
                "message": message,
                "question": message,
                "action": action,
                "route": str(input_data.get("route", "auto")),
                "topic": str(input_data.get("topic", "")),
                "retrieved_chunks": [],
                "response": "",
                "citations": [],
                "confidence": 0.0,
                "suggestions": [],
                "socratic_attempts": memory.socratic_attempts,
                "socratic_history": list(memory.socratic_history),
                "last_tutor_question": memory.last_tutor_question,
                "mistake_log": list(memory.mistake_log),
            },
            context=GraphContext(retriever=retriever),
        )
        memory.socratic_attempts = int(
            final_state.get("socratic_attempts", memory.socratic_attempts)
        )
        if "socratic_history" in final_state:
            memory.socratic_history = list(final_state["socratic_history"])
        if "last_tutor_question" in final_state:
            memory.last_tutor_question = str(final_state["last_tutor_question"])
        if "mistake_log" in final_state:
            memory.mistake_log = list(final_state["mistake_log"])
        _graph_runs[run_id] = {
            "run_id": run_id,
            "status": "completed",
            "current_node": final_state.get("mode", "end"),
            "progress": 1.0,
            "result": {
                "response": final_state.get("response", ""),
                "mode": final_state.get("mode", ""),
                "socratic_attempts": memory.socratic_attempts,
                "mistake_count": len(memory.mistake_log),
            },
        }
        status = "completed"
    except Exception as exc:
        _graph_runs[run_id] = {
            "run_id": run_id,
            "status": "failed",
            "current_node": None,
            "progress": 1.0,
            "error": str(exc),
        }
        status = "failed"

    return GraphRunResponse(
        run_id=run_id,
        status=status,
        graph_name="study_room",
    )


# Quiz Arena Graph
@router.post("/quiz-arena/run", response_model=GraphRunResponse)
async def run_quiz_arena_graph(
    request: GraphRunRequest,
    background_tasks: BackgroundTasks,
    retriever: HybridRetriever = Depends(get_retriever),
):
    """
    Execute the Quiz Arena LangGraph workflow.
    Nodes: PYQ Ranker → Quizmaster → Verify → Mastery Update
    """
    run_id = f"run_{uuid4().hex[:12]}"
    input_data = request.input_data
    try:
        final_state = await quiz_arena_graph.ainvoke(
            {
                "user_id": request.user_id,
                "course_id": request.course_id,
                "session_id": request.session_id or "default",
                "action": str(input_data.get("action", "generate")),
                "topic": str(input_data.get("topic", "")),
                "num_questions": int(input_data.get("num_questions", 5)),
                "topic_stats": input_data.get("topic_stats"),
                "adjacency_list": input_data.get("adjacency_list"),
                "submissions": input_data.get("submissions", []),
            },
            context=QuizArenaContext(retriever=retriever),
        )
        drill_result = final_state.get("drill_result")
        _graph_runs[run_id] = {
            "run_id": run_id,
            "status": "completed",
            "current_node": "update_mastery"
            if input_data.get("action") == "grade"
            else "generate",
            "progress": 1.0,
            "result": {
                "ranked_topics": [
                    t.model_dump() for t in final_state.get("ranked_topics", [])
                ],
                "questions": [
                    q.model_dump() for q in final_state.get("questions", [])
                ],
                "drill_result": drill_result.model_dump() if drill_result else None,
            },
        }
        status = "completed"
    except Exception as exc:
        _graph_runs[run_id] = {
            "run_id": run_id,
            "status": "failed",
            "current_node": None,
            "progress": 1.0,
            "error": str(exc),
        }
        status = "failed"

    return GraphRunResponse(
        run_id=run_id,
        status=status,
        graph_name="quiz_arena",
    )


# Ingestion Pipeline Graph
@router.post("/ingestion/run", response_model=GraphRunResponse)
async def run_ingestion_graph(
    request: GraphRunRequest,
    background_tasks: BackgroundTasks,
):
    """
    Execute the Ingestion Pipeline LangGraph workflow.
    Nodes: Parse → Chunk → Embed → Index → Prerequisite Map → Mastery Init
    """
    # TODO: Invoke ingestion_pipeline graph with LangGraph
    return GraphRunResponse(
        run_id="run_placeholder",
        status="started",
        graph_name="ingestion_pipeline",
    )


# Mastery Update Graph
@router.post("/mastery/update", response_model=GraphRunResponse)
async def run_mastery_update_graph(
    request: GraphRunRequest,
    background_tasks: BackgroundTasks,
):
    """
    Execute the Mastery Update LangGraph workflow.
    Nodes: Analyze Results → Identify Weakness → Update Scores → Recalculate Prerequisites → Boost Dependencies
    """
    # TODO: Invoke mastery_update graph with LangGraph
    return GraphRunResponse(
        run_id="run_placeholder",
        status="started",
        graph_name="mastery_update",
    )


@router.get("/runs/{run_id}", response_model=GraphStatus)
async def get_graph_run_status(run_id: str):
    """Get the status of a graph run"""
    if run_id in _graph_runs:
        return GraphStatus(**_graph_runs[run_id])
    return GraphStatus(
        run_id=run_id,
        status="not_found",
        current_node=None,
        progress=0.0,
    )


@router.post("/runs/{run_id}/cancel")
async def cancel_graph_run(run_id: str):
    """Cancel a running graph execution"""
    # TODO: Cancel LangGraph execution
    return {"message": "Cancellation requested", "run_id": run_id}