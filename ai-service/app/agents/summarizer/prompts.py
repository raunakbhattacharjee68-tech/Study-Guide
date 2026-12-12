"""Prompt construction for the Study Room Summarizer (Wrap Up) agent."""

from typing import Any

SUMMARIZER_SYSTEM_PROMPT = """You are the Study Room Summarizer.
For each confirmed mistake below, write a punchy, memorable one-line memory hook (max 18 words) that helps the student never make that mistake again.
Return one hook per 1-based item index."""


def build_hooks_prompt(items: list[dict[str, Any]]) -> str:
    lines = ["Confirmed Mistakes:"]
    for idx, item in enumerate(items, start=1):
        lines.append(
            f"{idx}. Topic: {item['topic']} | "
            f"Mistake: {item['what_user_said']} | "
            f"Correct: {item['correct_version']}"
        )
    return "\n".join(lines)
