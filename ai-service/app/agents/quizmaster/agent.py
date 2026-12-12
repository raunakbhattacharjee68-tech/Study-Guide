"""Quizmaster agent: 5-question drills, instant Verifier grading, and background mastery sync."""

import asyncio
from datetime import datetime, timezone
from typing import Any

import structlog
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from app.agents.quizmaster.prompts import QUIZMASTER_SYSTEM_PROMPT, build_quiz_prompt
from app.core.config import settings
from app.core.database import get_mongodb_client
from app.core.web_clients import tavily_search
from app.graphs.study_room.state import session_store
from app.ingestion.topic_extractor import tenant_filter, to_object_id
from app.schemas.agent import (
    GradedQuestionResult,
    MistakeEntry,
    QuizAnswerSubmission,
    QuizDrillOutput,
    QuizDrillResult,
    QuizQuestion,
)
from app.verification.structured_verifier import verify_claim

logger = structlog.get_logger()


async def generate_drill(
    user_id: str,
    course_id: str,
    topic: str = "",
    retriever: Any | None = None,
    chunks: list[dict[str, Any]] | None = None,
    num_questions: int = 5,
    syllabus_text: str = "",
    subject_name: str = "",
) -> list[QuizQuestion]:
    """Generate a 5-question exam drill grounded in notes/PYQs and Tavily search."""
    retrieved = list(chunks) if chunks is not None else []
    if chunks is None and retriever is not None:
        retrieved = await retriever.search(
            query=topic or "key exam concepts and past year questions",
            user_id=user_id,
            course_id=course_id,
            top_k=8,
        )

    web_results: list[dict[str, Any]] = []
    search_terms = " ".join(
        part.strip()
        for part in (subject_name, topic or "exam practice questions", syllabus_text[:200])
        if part and part.strip()
    )
    if search_terms:
        try:
            web_results = await tavily_search(query=search_terms, max_results=4)
        except Exception as exc:
            logger.warning("Quizmaster Tavily search skipped", error=str(exc))

    if not retrieved and not web_results:
        return []

    if not settings.GEMINI_API_KEY:
        raise RuntimeError("Set GEMINI_API_KEY before calling the quizmaster.")

    llm = ChatGoogleGenerativeAI(
        model=settings.GEMINI_MODEL,
        google_api_key=settings.GEMINI_API_KEY,
        temperature=0.3,
    )
    structured_llm = llm.with_structured_output(QuizDrillOutput, method="json_schema")
    result = QuizDrillOutput.model_validate(
        await structured_llm.ainvoke(
            [
                SystemMessage(
                    content=QUIZMASTER_SYSTEM_PROMPT.format(num_questions=num_questions)
                ),
                HumanMessage(
                    content=build_quiz_prompt(
                        topic,
                        retrieved,
                        num_questions,
                        syllabus_text=syllabus_text,
                        subject_name=subject_name,
                        web_results=web_results,
                    )
                ),
            ]
        )
    )
    return result.questions[:num_questions]


async def grade_drill(
    user_id: str,
    course_id: str,
    submissions: list[QuizAnswerSubmission | dict[str, Any]],
    retriever: Any | None = None,
) -> tuple[QuizDrillResult, list[MistakeEntry]]:
    """Grade submitted drill answers concurrently via the Verifier."""
    parsed_subs = [
        raw if isinstance(raw, QuizAnswerSubmission) else QuizAnswerSubmission.model_validate(raw)
        for raw in submissions
    ]

    async def _grade_one(sub: QuizAnswerSubmission):
        claim = f"Question: {sub.question}\nStudent Answer: {sub.user_answer}"
        ver = await verify_claim(
            claim=claim,
            user_id=user_id,
            course_id=course_id,
            retriever=retriever,
        )
        return sub, ver

    graded_pairs = await asyncio.gather(*[_grade_one(sub) for sub in parsed_subs])

    results: list[GradedQuestionResult] = []
    missed_topics: list[str] = []
    mistakes: list[MistakeEntry] = []
    score = 0

    for sub, ver in graded_pairs:
        is_correct = ver.verdict == "supported"
        if is_correct:
            score += 1
        else:
            if sub.topic and sub.topic not in missed_topics:
                missed_topics.append(sub.topic)
            mistakes.append(
                MistakeEntry(
                    topic=sub.topic or "General",
                    what_user_said=sub.user_answer,
                    correct_version=ver.correct_version
                    or sub.expected_answer
                    or ver.evidence,
                    source=ver.source,
                    page_or_url=ver.page_or_url or "N/A",
                )
            )

        results.append(
            GradedQuestionResult(
                question_id=sub.question_id,
                topic=sub.topic,
                is_correct=is_correct,
                verdict=ver.verdict,
                feedback=ver.evidence,
                correct_version=ver.correct_version or sub.expected_answer,
                source=ver.source,
                page_or_url=ver.page_or_url,
                citation=ver.citation,
            )
        )

    drill_result = QuizDrillResult(
        user_id=user_id,
        course_id=course_id,
        score=score,
        total=len(results),
        results=results,
        missed_topics=missed_topics,
    )
    return drill_result, mistakes


async def persist_quiz_results(
    user_id: str,
    course_id: str,
    session_id: str,
    drill_result: QuizDrillResult,
    mistakes: list[MistakeEntry],
) -> None:
    """Sync missed topics/mistakes to Mode 1 session memory and update MongoDB in background."""
    # 1. Sync to Mode 1 Study Room session memory so Tutor knows what was missed
    memory = session_store.get(user_id, course_id, session_id or "default")
    for topic in drill_result.missed_topics:
        if topic not in memory.missed_topics:
            memory.missed_topics.append(topic)
    memory.mistake_log.extend(mistakes)

    # 2. Persist to MongoDB if configured
    client = get_mongodb_client()
    if client is None:
        return

    db = client.get_database()
    now = datetime.now(timezone.utc).isoformat()
    try:
        await db.quiz_attempts.insert_one(
            {
                "user_id": user_id,
                "course_id": course_id,
                "score": drill_result.score,
                "total": drill_result.total,
                "missed_topics": drill_result.missed_topics,
                "results": [r.model_dump() for r in drill_result.results],
                "created_at": now,
            }
        )

        # Update per-topic mastery scores
        topic_outcomes: dict[str, list[bool]] = {}
        for item in drill_result.results:
            topic_outcomes.setdefault(item.topic or "General", []).append(
                item.is_correct
            )

        u_id = to_object_id(user_id)
        c_id = to_object_id(course_id)
        for topic, outcomes in topic_outcomes.items():
            accuracy = sum(1 for ok in outcomes if ok) / len(outcomes)
            existing = await db.masteries.find_one(
                {**tenant_filter(user_id, course_id), "topicId": topic}
            )
            prev_score = float(existing.get("score", 0.5)) if existing else 0.5
            new_score = round(0.6 * prev_score + 0.4 * accuracy, 4)
            await db.masteries.update_one(
                {"userId": u_id, "courseId": c_id, "topicId": topic},
                {
                    "$set": {
                        "userId": u_id,
                        "courseId": c_id,
                        "topicId": topic,
                        "topicName": topic,
                        "score": new_score,
                        "lastPracticedAt": datetime.now(timezone.utc),
                    },
                    "$inc": {
                        "totalAttempts": len(outcomes),
                        "correctAttempts": sum(1 for ok in outcomes if ok),
                    },
                },
                upsert=True,
            )
    except Exception as exc:
        logger.warning("Background MongoDB quiz persistence failed", error=str(exc))
