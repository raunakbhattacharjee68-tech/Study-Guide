from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field

from app.agents.pyq_ranker.ranker import run_pyq_ranker
from app.agents.quizmaster.agent import (
    generate_drill,
    grade_drill,
    persist_quiz_results,
)
from app.agents.skeptic.agent import run_skeptic_agent
from app.agents.summarizer.agent import run_summarizer_agent, summarize_documents
from app.api.v1.endpoints.ingestion import resolve_course_readiness
from app.core.dependencies import get_qdrant, get_retriever
from app.graphs.study_room.graph import GraphContext, study_room_graph
from app.graphs.study_room.state import session_store
from app.retrieval.hybrid import HybridRetriever
from app.schemas.agent import AgentRequest, AgentResponse, Citation, MistakeEntry

router = APIRouter()


class LegacyAgentResponse(BaseModel):
    agent: str
    response: str
    citations: list[dict[str, Any]] = Field(default_factory=list)
    confidence: float
    suggestions: list[str] = Field(default_factory=list)


class SkepticChallenge(BaseModel):
    user_id: str
    course_id: str
    student_claim: str
    topic: str
    context: dict[str, Any] | None = None


class SkepticResponse(BaseModel):
    is_factually_incorrect: bool
    correction: str | None = None
    counterexample: str | None = None
    citation: dict[str, Any] | None = None
    socratic_question: str | None = None
    mode: str
    socratic_attempts: int = 0
    mistake_logged: bool = False


class StudyRoomResponse(BaseModel):
    agent: str
    mode: str
    response: str
    citations: list[Citation] = Field(default_factory=list)
    confidence: float = 0.0
    suggestions: list[str] = Field(default_factory=list)
    socratic_attempts: int = 0
    mistake_log: list[MistakeEntry] = Field(default_factory=list)
    status_indicator: str | None = None


@router.post("/tutor", response_model=AgentResponse)
async def tutor_endpoint(
    payload: AgentRequest,
    retriever: HybridRetriever = Depends(get_retriever),
) -> AgentResponse:
    ctx = payload.context or {}
    try:
        final_state = await study_room_graph.ainvoke(
            {
                "user_id": payload.user_id,
                "course_id": payload.course_id,
                "subject_name": str(ctx.get("subject_name", "")),
                "syllabus_text": str(ctx.get("syllabus_text", "")),
                "question": payload.message,
                "retrieved_chunks": [],
                "response": "",
                "citations": [],
                "confidence": 0.0,
                "suggestions": [],
            },
            context=GraphContext(retriever=retriever),
        )
        return AgentResponse(
            agent="tutor",
            response=final_state["response"],
            citations=final_state["citations"],
            confidence=final_state["confidence"],
            suggestions=final_state["suggestions"],
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/skeptic", response_model=SkepticResponse)
async def skeptic_agent(
    request: SkepticChallenge,
    retriever: HybridRetriever = Depends(get_retriever),
) -> SkepticResponse:
    ctx = request.context or {}
    session_id = str(ctx.get("session_id", "default"))
    memory = session_store.get(request.user_id, request.course_id, session_id)
    attempts = int(ctx.get("socratic_attempts", memory.socratic_attempts))
    history = list(ctx.get("socratic_history", memory.socratic_history))

    try:
        result = await run_skeptic_agent(
            student_claim=request.student_claim,
            user_id=request.user_id,
            course_id=request.course_id,
            topic=request.topic,
            socratic_attempts=attempts,
            socratic_history=history,
            retriever=retriever,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    memory.socratic_attempts = result["socratic_attempts"]
    memory.socratic_history = list(result.get("socratic_history", []))
    if result.get("mistake_entry") is not None:
        memory.mistake_log.append(result["mistake_entry"])

    return SkepticResponse(
        is_factually_incorrect=result["is_factually_incorrect"],
        correction=result.get("correction"),
        citation=result.get("citation"),
        socratic_question=result.get("socratic_question"),
        mode=result["mode"],
        socratic_attempts=result["socratic_attempts"],
        mistake_logged=result.get("mistake_entry") is not None,
    )


@router.post("/study-room", response_model=StudyRoomResponse)
async def study_room_endpoint(
    payload: AgentRequest,
    retriever: HybridRetriever = Depends(get_retriever),
) -> StudyRoomResponse:
    session_id = payload.session_id or "default"
    memory = session_store.get(payload.user_id, payload.course_id, session_id)
    ctx = payload.context or {}
    action = str(ctx.get("action", "chat"))

    try:
        final_state = await study_room_graph.ainvoke(
            {
                "user_id": payload.user_id,
                "course_id": payload.course_id,
                "session_id": session_id,
                "subject_name": str(ctx.get("subject_name", "")),
                "syllabus_text": str(ctx.get("syllabus_text", "")),
                "message": payload.message,
                "question": payload.message,
                "action": action,
                "route": str(ctx.get("route", "auto")),
                "topic": str(ctx.get("topic", "")),
                "retrieved_chunks": [],
                "response": "",
                "citations": [],
                "confidence": 0.0,
                "suggestions": [],
                "socratic_attempts": memory.socratic_attempts,
                "socratic_history": list(memory.socratic_history),
                "last_tutor_question": memory.last_tutor_question,
                "mistake_log": list(memory.mistake_log),
                "missed_topics": list(memory.missed_topics),
            },
            context=GraphContext(retriever=retriever),
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    memory.socratic_attempts = int(final_state.get("socratic_attempts", memory.socratic_attempts))
    if "socratic_history" in final_state:
        memory.socratic_history = list(final_state["socratic_history"])
    if "last_tutor_question" in final_state:
        memory.last_tutor_question = str(final_state["last_tutor_question"])
    if "mistake_log" in final_state:
        memory.mistake_log = list(final_state["mistake_log"])

    agent_name = "summarizer" if action == "wrap_up" else final_state.get("route", "tutor")
    return StudyRoomResponse(
        agent=agent_name,
        mode=final_state.get("mode", agent_name),
        response=final_state.get("response", ""),
        citations=final_state.get("citations", []),
        confidence=float(final_state.get("confidence", 0.0)),
        suggestions=final_state.get("suggestions", []),
        socratic_attempts=memory.socratic_attempts,
        mistake_log=memory.mistake_log,
        status_indicator=final_state.get("status_indicator"),
    )


@router.post("/quizmaster")
async def quizmaster_agent(
    request: AgentRequest,
    background_tasks: BackgroundTasks,
    retriever: HybridRetriever = Depends(get_retriever),
) -> dict[str, Any]:
    ctx = request.context or {}
    action = str(ctx.get("action", "generate"))
    session_id = request.session_id or "default"

    try:
        if action == "grade":
            submissions = ctx.get("submissions", [])
            drill_result, mistakes = await grade_drill(
                user_id=request.user_id,
                course_id=request.course_id,
                submissions=submissions,
                retriever=retriever,
            )
            background_tasks.add_task(
                persist_quiz_results,
                request.user_id,
                request.course_id,
                session_id,
                drill_result,
                mistakes,
            )
            return {
                "agent": "quizmaster",
                "action": "grade",
                "result": drill_result.model_dump(),
            }

        topic = str(ctx.get("topic") or request.message or "")
        num_questions = int(ctx.get("num_questions", 5))
        has_pyq = ctx.get("has_pyq")
        if has_pyq is None:
            readiness = await resolve_course_readiness(request.user_id, request.course_id)
            has_pyq = bool(readiness.get("has_pyq"))
        questions = await generate_drill(
            user_id=request.user_id,
            course_id=request.course_id,
            topic=topic,
            retriever=retriever,
            num_questions=num_questions,
            syllabus_text=str(ctx.get("syllabus_text", "")),
            subject_name=str(ctx.get("subject_name", "")),
            has_pyq=bool(has_pyq),
        )
        return {
            "agent": "quizmaster",
            "action": "generate",
            "questions": [q.model_dump() for q in questions],
        }
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/summarizer", response_model=LegacyAgentResponse)
async def summarizer_agent(request: AgentRequest) -> LegacyAgentResponse:
    ctx = request.context or {}
    session_id = request.session_id or "default"
    memory = session_store.get(request.user_id, request.course_id, session_id)
    raw_log = ctx.get("mistake_log", memory.mistake_log)

    try:
        result = await run_summarizer_agent(raw_log)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return LegacyAgentResponse(
        agent="summarizer",
        response=result["cheat_sheet_markdown"],
        confidence=1.0,
    )


class DocumentTarget(BaseModel):
    document_id: str = ""
    file_hash: str = ""
    title: str = ""


class DocumentSummaryRequest(BaseModel):
    user_id: str
    course_id: str
    mode: Literal["summary", "formulas"] = "summary"
    documents: list[DocumentTarget] = Field(min_length=1)
    syllabus_text: str = ""
    subject_name: str = ""


class DocumentSummaryResponse(BaseModel):
    agent: str = "summarizer"
    mode: Literal["summary", "formulas"]
    markdown: str
    documents_processed: list[dict[str, Any]] = Field(default_factory=list)
    chunk_count: int = 0


@router.post("/summarizer/documents", response_model=DocumentSummaryResponse)
async def summarizer_documents_agent(
    request: DocumentSummaryRequest,
    qdrant: Any = Depends(get_qdrant),
) -> DocumentSummaryResponse:
    try:
        result = await summarize_documents(
            user_id=request.user_id,
            course_id=request.course_id,
            documents=[doc.model_dump() for doc in request.documents],
            mode=request.mode,
            qdrant=qdrant,
            syllabus_text=request.syllabus_text,
            subject_name=request.subject_name,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return DocumentSummaryResponse(
        agent="summarizer",
        mode=result["mode"],
        markdown=result["markdown"],
        documents_processed=result["documents_processed"],
        chunk_count=result["chunk_count"],
    )


@router.post("/researcher", response_model=LegacyAgentResponse)
async def researcher_agent(request: AgentRequest) -> LegacyAgentResponse:
    return LegacyAgentResponse(
        agent="researcher",
        response="Research result placeholder",
        citations=[{"source": "approved_textbook", "page": 42}],
        confidence=0.85,
    )


@router.post("/pyq-ranker")
async def pyq_ranker_agent(request: AgentRequest) -> dict[str, Any]:
    ctx = request.context or {}
    rankings = await run_pyq_ranker(
        user_id=request.user_id,
        course_id=request.course_id,
        topic_stats=ctx.get("topic_stats"),
        adjacency_list=ctx.get("adjacency_list"),
    )
    return {
        "agent": "pyq_ranker",
        "rankings": [item.model_dump() for item in rankings],
        "formula": "Weakness × PYQ Frequency + Prerequisite Boost",
    }
