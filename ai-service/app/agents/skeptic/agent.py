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
from app.core.llm import invoke_structured_lightweight
from app.schemas.agent import MistakeEntry, SkepticLLMOutput, VerifierResult
from app.verification.structured_verifier import verify_claim


async def _call_skeptic_llm(system_prompt: str, user_prompt: str) -> SkepticLLMOutput:
    return await invoke_structured_lightweight(
        SkepticLLMOutput,
        [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ],
        temperature=0.3,
        fast=False,
        gemini_cls=ChatGoogleGenerativeAI,
    )


MAX_SOCRATIC_ATTEMPTS = 5


async def run_skeptic_agent(
    student_claim: str,
    user_id: str,
    course_id: str,
    topic: str = "General",
    socratic_attempts: int = 0,
    socratic_history: list[dict[str, str]] | None = None,
    tutor_question: str = "",
    retriever: Any | None = None,
    verifier_result: VerifierResult | None = None,
) -> dict[str, Any]:
    """Evaluate student reasoning via Verifier and apply the Socratic escalation ladder."""
    claim_for_verifier = (
        f"Question asked to student: {tutor_question}\nStudent's answer: {student_claim}"
        if tutor_question.strip()
        else student_claim
    )
    verification = verifier_result or await verify_claim(
        claim=claim_for_verifier,
        user_id=user_id,
        course_id=course_id,
        retriever=retriever,
    )

    is_contradicted = verification.verdict == "contradicted"
    has_evidence = bool(verification.evidence and verification.source != "none")

    # Escalation ladder:
    # 1. Strict limit of 5 Socratic probes reached -> give correct answers for all previous questions & reset
    # 2. Contradicted with evidence -> hard correction with source + why it fails & reset
    # 3. Contradicted + already asked Socratic question twice (attempts >= 2) -> state correction anyway & reset
    # 4. Unclear or supported -> ask Socratic "what if...?" question
    limit_reached = socratic_attempts >= MAX_SOCRATIC_ATTEMPTS
    should_correct = limit_reached or (
        is_contradicted and (has_evidence or socratic_attempts >= 2)
    )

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
                socratic_history=socratic_history,
                limit_reached=limit_reached,
                tutor_question=tutor_question,
            ),
        )
        fallback_correction = (
            f"{verification.correct_version or verification.evidence} ({verification.page_or_url})"
            if (verification.correct_version or verification.evidence)
            else "We have reached the maximum of 5 Socratic probes. Let's review the accurate answers and start fresh."
        )
        correction_text = llm_out.hard_correction or fallback_correction
        return {
            "mode": "hard_correction",
            "is_factually_incorrect": is_contradicted,
            "response": correction_text,
            "correction": correction_text,
            "socratic_question": None,
            "verdict": verification.verdict,
            "source": verification.source,
            "page_or_url": verification.page_or_url,
            "citation": verification.citation,
            "mistake_entry": mistake_entry,
            "socratic_attempts": 0,
            "socratic_history": [],
        }

    llm_out = await _call_skeptic_llm(
        SOCRATIC_SYSTEM_PROMPT,
        build_socratic_prompt(
            claim=student_claim,
            topic=topic,
            verdict=verification.verdict,
            evidence=verification.evidence,
            tutor_question=tutor_question,
        ),
    )
    question_text = (
        llm_out.socratic_question
        or "What if an edge case violates that assumption—how would your explanation hold up?"
    )
    recorded_claim = (
        f"[Answering: {tutor_question}] {student_claim}"
        if tutor_question.strip()
        else student_claim
    )
    updated_history = [
        *(socratic_history or []),
        {"student_claim": recorded_claim, "socratic_question": question_text},
    ]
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
        "socratic_history": updated_history,
    }
