from typing import Any

from pydantic import BaseModel, Field


class Citation(BaseModel):
    document_id: str
    page_number: int
    section: str = "General"
    snippet: str


class TutorOutput(BaseModel):
    """Structured tutor output generated from retrieved course material."""

    answer: str = Field(
        description=(
            "Clear, accurate answer grounded strictly in the provided "
            "<course_material> chunks."
        )
    )
    cited_chunk_indices: list[int] = Field(
        default_factory=list,
        description=(
            "1-based indices of the <course_material> chunks directly used "
            "to form the answer."
        ),
    )
    follow_up_suggestions: list[str] = Field(
        default_factory=list,
        description="Two short, exam-relevant follow-up questions.",
    )


class AgentRequest(BaseModel):
    user_id: str
    course_id: str
    message: str
    session_id: str | None = None
    context: dict[str, Any] | None = None


class AgentResponse(BaseModel):
    agent: str = "tutor"
    response: str
    citations: list[Citation]
    confidence: float
    suggestions: list[str]
