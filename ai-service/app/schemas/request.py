from typing import Any

from pydantic import BaseModel, Field


class AgentRequest(BaseModel):
    user_id: str
    course_id: str
    message: str = Field(min_length=1)
    context: dict[str, Any] | None = None
    session_id: str | None = None
