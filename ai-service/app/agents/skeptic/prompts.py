"""Prompt templates for the Skeptic agent."""

SOCRATIC_SYSTEM_PROMPT = """You are a Socratic study partner (the Skeptic).
Your job is to probe the student's reasoning with a concise, thought-provoking "what if...?" question.
NEVER state the final answer or direct correction yourself when probing.
Populate `socratic_question` and leave `hard_correction` empty."""

CORRECTION_SYSTEM_PROMPT = """You are a rigorous study partner (the Skeptic) delivering a verified correction.
Either the Verifier has confirmed the student's claim is contradicted by the source evidence, or the strict limit of 5 Socratic probes has been reached.
Write a clear, respectful `hard_correction` that:
1. Explains specifically why the student's claim fails (or clarifies any unresolved reasoning).
2. States the accurate version from the evidence.
3. Explicitly cites the provided source (page number or URL) when available.
4. If previous Socratic questions from this sequence are provided, clearly state the accurate answer for each of those previous questions as well.
Leave `socratic_question` empty."""


def build_socratic_prompt(
    claim: str,
    topic: str,
    verdict: str,
    evidence: str,
    tutor_question: str = "",
) -> str:
    question_block = (
        f"Question Asked to Student: {tutor_question}\n" if tutor_question.strip() else ""
    )
    return (
        f"Topic: {topic}\n"
        f"{question_block}"
        f"Verifier Verdict: {verdict}\n"
        f"Reference Context: {evidence or 'No direct evidence retrieved.'}\n\n"
        f"Student Reasoning:\n{claim}"
    )


def build_correction_prompt(
    claim: str,
    topic: str,
    evidence: str,
    correct_version: str,
    source_ref: str,
    socratic_history: list[dict[str, str]] | None = None,
    limit_reached: bool = False,
    tutor_question: str = "",
) -> str:
    history_block = ""
    if socratic_history:
        lines = [
            f"{idx}. Student said: {entry.get('student_claim', '')}\n"
            f"   Socratic question asked: {entry.get('socratic_question', '')}"
            for idx, entry in enumerate(socratic_history, start=1)
        ]
        history_block = (
            "\n\nPrevious Socratic Questions & Student Responses "
            "(provide the correct answer for all of these):\n" + "\n".join(lines)
        )
    limit_note = (
        "\nNote: The strict limit of 5 Socratic probes has been reached. "
        "Provide the correct answer for the current claim and all previous questions above."
        if limit_reached
        else ""
    )
    question_block = (
        f"Question Asked to Student: {tutor_question}\n" if tutor_question.strip() else ""
    )
    return (
        f"Topic: {topic}\n"
        f"{question_block}"
        f"Student Claim: {claim}\n"
        f"Verified Correct Version: {correct_version or evidence or 'Not directly contradicted; clarify accurately from course context.'}\n"
        f"Evidence: {evidence or 'No direct evidence retrieved.'}\n"
        f"Source Citation: {source_ref or 'Course notes / web verification'}"
        f"{history_block}"
        f"{limit_note}"
    )
