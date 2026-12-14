"""State and session memory for the Study Room multi-agent workflow."""

from dataclasses import dataclass, field
from typing import Any, Required, TypedDict

from app.schemas.agent import Citation, MistakeEntry


class StudyRoomState(TypedDict, total=False):
    user_id: Required[str]
    course_id: Required[str]
    session_id: str
    subject_name: str
    syllabus_text: str
    question: str
    message: str
    action: str  # "chat" | "wrap_up"
    route: str  # "auto" | "tutor" | "skeptic"
    topic: str
    retrieved_chunks: list[dict[str, Any]]
    response: str
    citations: list[Citation]
    confidence: float
    suggestions: list[str]
    mode: str
    socratic_attempts: int
    socratic_history: list[dict[str, str]]
    last_tutor_question: str
    mistake_log: list[MistakeEntry]
    missed_topics: list[str]
    status_indicator: str
    cheat_sheet_markdown: str


@dataclass
class SessionMemory:
    socratic_attempts: int = 0
    socratic_history: list[dict[str, str]] = field(default_factory=list)
    last_tutor_question: str = ""
    mistake_log: list[MistakeEntry] = field(default_factory=list)
    missed_topics: list[str] = field(default_factory=list)


class StudyRoomSessionStore:
    """In-memory session store for socratic_attempts and verified Mistake Log."""

    def __init__(self) -> None:
        self._sessions: dict[tuple[str, str, str], SessionMemory] = {}

    def get(self, user_id: str, course_id: str, session_id: str) -> SessionMemory:
        key = (user_id, course_id, session_id or "default")
        if key not in self._sessions:
            self._sessions[key] = SessionMemory()
        return self._sessions[key]

    def clear(self, user_id: str, course_id: str, session_id: str) -> None:
        self._sessions.pop((user_id, course_id, session_id or "default"), None)


session_store = StudyRoomSessionStore()
