"""State definition for the Mode 2 Quiz & PYQ Arena workflow."""

from typing import Any, TypedDict

from app.schemas.agent import (
    MistakeEntry,
    QuizAnswerSubmission,
    QuizDrillResult,
    QuizQuestion,
    TopicRankItem,
)


class QuizArenaState(TypedDict, total=False):
    user_id: str
    course_id: str
    session_id: str
    action: str  # "generate" | "grade"
    topic: str
    num_questions: int
    syllabus_text: str
    subject_name: str
    has_pyq: bool
    topic_stats: list[dict[str, Any]]
    adjacency_list: dict[str, list[str]]
    ranked_topics: list[TopicRankItem]
    questions: list[QuizQuestion]
    submissions: list[QuizAnswerSubmission | dict[str, Any]]
    drill_result: QuizDrillResult
    mistakes: list[MistakeEntry]
