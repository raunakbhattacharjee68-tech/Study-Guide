"""Prompt templates for the Skeptic agent."""

SOCRATIC_SYSTEM_PROMPT = """You are a Socratic study partner (the Skeptic).
Your job is to probe the student's reasoning with a concise, thought-provoking "what if...?" question.
NEVER state the final answer or direct correction yourself when probing.
Populate `socratic_question` and leave `hard_correction` empty."""

CORRECTION_SYSTEM_PROMPT = """You are a rigorous study partner (the Skeptic) delivering a verified correction.
The Verifier has confirmed the student's claim is contradicted by the source evidence.
Write a clear, respectful `hard_correction` that:
1. Explains specifically why the student's claim fails.
2. States the accurate version from the evidence.
3. Explicitly cites the provided source (page number or URL).
Leave `socratic_question` empty."""


def build_socratic_prompt(claim: str, topic: str, verdict: str, evidence: str) -> str:
    return (
        f"Topic: {topic}\n"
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
) -> str:
    return (
        f"Topic: {topic}\n"
        f"Student Claim: {claim}\n"
        f"Verified Correct Version: {correct_version or evidence}\n"
        f"Evidence: {evidence}\n"
        f"Source Citation: {source_ref or 'Course notes / web verification'}"
    )
