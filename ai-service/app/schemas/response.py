"""Compatibility exports for response schemas used by the Tutor API."""

from app.schemas.agent import AgentResponse, Citation, TutorOutput

TutorStructuredOutput = TutorOutput

__all__ = ["AgentResponse", "Citation", "TutorOutput", "TutorStructuredOutput"]
