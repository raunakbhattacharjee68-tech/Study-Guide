import math
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from app.agents.tutor.prompts import SYSTEM_PROMPT, build_user_prompt
from app.core.config import settings
from app.schemas.agent import Citation, TutorOutput


def _sigmoid_confidence(chunks: list[dict[str, Any]]) -> float:
    if not chunks:
        return 0.0
    top_logit = float(chunks[0].get("rerank_score", 0.0))
    return round(1.0 / (1.0 + math.exp(-top_logit)), 3)


async def run_tutor_agent(
    question: str,
    chunks: list[dict[str, Any]],
    syllabus_text: str = "",
    subject_name: str = "",
) -> dict[str, Any]:
    if not settings.GEMINI_API_KEY:
        if not chunks:
            return {
                "response": (
                    "I couldn't find matching notes in this subject yet. "
                    "Upload lecture notes or try rephrasing your question."
                ),
                "citations": [],
                "confidence": 0.0,
                "suggestions": ["Upload lecture notes for this topic"],
            }
        raise RuntimeError("Set GEMINI_API_KEY before calling the tutor.")

    llm = ChatGoogleGenerativeAI(
        model=settings.GEMINI_MODEL,
        google_api_key=settings.GEMINI_API_KEY,
        temperature=0.2,
        max_output_tokens=8192,
    )
    structured_llm = llm.with_structured_output(TutorOutput, method="json_schema")
    result = TutorOutput.model_validate(
        await structured_llm.ainvoke(
            [
                SystemMessage(content=SYSTEM_PROMPT),
                HumanMessage(
                    content=build_user_prompt(
                        question,
                        chunks,
                        syllabus_text=syllabus_text,
                        subject_name=subject_name,
                    )
                ),
            ]
        )
    )

    citations: list[Citation] = []
    seen_indices: set[int] = set()
    for index in result.cited_chunk_indices:
        if index in seen_indices or not 1 <= index <= len(chunks):
            continue
        seen_indices.add(index)
        chunk = chunks[index - 1]
        citations.append(
            Citation(
                document_id=chunk["document_id"],
                page_number=chunk["page_number"],
                section=chunk.get("section", "General"),
                snippet=chunk["text"][:180],
            )
        )

    follow_up_question = result.follow_up_question.strip()
    answer_text = result.answer.strip()
    if follow_up_question and follow_up_question not in answer_text:
        answer_text = f"{answer_text}\n\n**Check your understanding:** {follow_up_question}"

    return {
        "response": answer_text,
        "citations": citations,
        "confidence": _sigmoid_confidence(chunks),
        "suggestions": result.follow_up_suggestions[:2],
        "follow_up_question": follow_up_question,
    }
