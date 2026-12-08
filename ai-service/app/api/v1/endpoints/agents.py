from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.dependencies import get_retriever
from app.graphs.study_room.graph import GraphContext, study_room_graph
from app.retrieval.hybrid import HybridRetriever
from app.schemas.agent import AgentRequest, AgentResponse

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


@router.post("/tutor", response_model=AgentResponse)
async def tutor_endpoint(
    payload: AgentRequest,
    retriever: HybridRetriever = Depends(get_retriever),
) -> AgentResponse:
    try:
        final_state = await study_room_graph.ainvoke(
            {
                "user_id": payload.user_id,
                "course_id": payload.course_id,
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
async def skeptic_agent(request: SkepticChallenge) -> SkepticResponse:
    return SkepticResponse(
        is_factually_incorrect=False,
        socratic_question="Can you elaborate on why you think that?",
        mode="socratic_probe",
    )


@router.post("/quizmaster", response_model=LegacyAgentResponse)
async def quizmaster_agent(request: AgentRequest) -> LegacyAgentResponse:
    return LegacyAgentResponse(
        agent="quizmaster",
        response="Quiz question placeholder",
        confidence=0.95,
    )


@router.post("/summarizer", response_model=LegacyAgentResponse)
async def summarizer_agent(request: AgentRequest) -> LegacyAgentResponse:
    return LegacyAgentResponse(
        agent="summarizer",
        response="Summary placeholder",
        confidence=0.9,
    )


@router.post("/researcher", response_model=LegacyAgentResponse)
async def researcher_agent(request: AgentRequest) -> LegacyAgentResponse:
    return LegacyAgentResponse(
        agent="researcher",
        response="Research result placeholder",
        citations=[{"source": "approved_textbook", "page": 42}],
        confidence=0.85,
    )


@router.post("/pyq-ranker", response_model=LegacyAgentResponse)
async def pyq_ranker_agent(request: AgentRequest) -> LegacyAgentResponse:
    return LegacyAgentResponse(
        agent="pyq_ranker",
        response="Priority ranking placeholder",
        confidence=0.9,
    )
