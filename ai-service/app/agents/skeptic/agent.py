"""Skeptic agent: runs Verifier silently and applies the 3-step escalation ladder."""

from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from app.agents.skeptic.prompts import (
    CORRECTION_SYSTEM_PROMPT,
    SOCRATIC_SYSTEM_PROMPT,
    build_correction_prompt,
    build_socratic_prompt,
)
from app.core.config import settings
from app.schemas.agent import MistakeEntry, SkepticLLMOutput, VerifierResult
from app.verification.structured_verifier import verify_claim


async def _call_skeptic_llm(system_prompt: str, user_prompt: str) -> SkepticLLMOutput:
    if not settings.GEMINI_API_KEY:
        raise RuntimeError("Set GEMINI_API_KEY before calling the skeptic.")

    llm = ChatGoogleGenerativeAI(
        model=settings.GEMINI_MODEL,
        google_api_key=settings.GEMINI_API_KEY,
        temperature=0.3,
    )
    structured_llm = llm.with_structured_output(SkepticLLMOutput, method="json_schema")
    return SkepticLLMOutput.model_validate(
        await structured_llm.ainvoke(
            [
                SystemMessage(content=system_prompt),
                HumanMessage(content=user_prompt),
            ]
        )
    )


async def run_skeptic_agent(
    student_claim: str,
    user_id: str,
    course_id: str,
    topic: str = "General",
    socratic_attempts: int = 0,
    retriever: Any | None = None,
    verifier_result: VerifierResult | None = None,
) -> dict[str, Any]:
    """Evaluate student reasoning via Verifier and apply the Socratic escalation ladder."""
    verification = verifier_result or await verify_claim(
        claim=student_claim,
        user_id=user_id,
        course_id=course_id,
        retriever=retriever,
    )

    is_contradicted = verification.verdict == "contradicted"
    has_evidence = bool(verification.evidence and verification.source != "none")

    # Escalation ladder:
    # 1. Contradicted with evidence -> hard correction with source + why it fails
    # 2. Contradicted + already asked Socratic question twice (attempts >= 2) -> state correction anyway
    # 3. Unclear or supported -> ask Socratic "what if...?" question
    should_correct = is_contradicted and (has_evidence or socratic_attempts >= 2)

    mistake_entry: MistakeEntry | None = None
    if is_contradicted:
        mistake_entry = MistakeEntry(
            topic=topic or "General",
            what_user_said=student_claim,
            correct_version=verification.correct_version or verification.evidence,
            source=verification.source,
            page_or_url=verification.page_or_url or "N/A",
        )

    if should_correct:
        llm_out = await _call_skeptic_llm(
            CORRECTION_SYSTEM_PROMPT,
            build_correction_prompt(
                claim=student_claim,
                topic=topic,
                evidence=verification.evidence,
                correct_version=verification.correct_version,
                source_ref=verification.page_or_url,
            ),
        )
        correction_text = (
            llm_out.hard_correction
            or f"{verification.correct_version or verification.evidence} ({verification.page_or_url})"
        )
        return {
            "mode": "hard_correction",
            "is_factually_incorrect": True,
            "response": correction_text,
            "correction": correction_text,
            "socratic_question": None,
            "verdict": verification.verdict,
            "source": verification.source,
            "page_or_url": verification.page_or_url,
            "citation": verification.citation,
            "mistake_entry": mistake_entry,
            "socratic_attempts": socratic_attempts,
        }

    llm_out = await _call_skeptic_llm(
        SOCRATIC_SYSTEM_PROMPT,
        build_socratic_prompt(
            claim=student_claim,
            topic=topic,
            verdict=verification.verdict,
            evidence=verification.evidence,
        ),
    )
    question_text = (
        llm_out.socratic_question
        or "What if an edge case violates that assumption—how would your explanation hold up?"
    )
    return {
        "mode": "socratic_probe",
        "is_factually_incorrect": is_contradicted,
        "response": question_text,
        "correction": None,
        "socratic_question": question_text,
        "verdict": verification.verdict,
        "source": verification.source,
        "page_or_url": verification.page_or_url,
        "citation": verification.citation,
        "mistake_entry": mistake_entry,
        "socratic_attempts": socratic_attempts + 1,
    }
