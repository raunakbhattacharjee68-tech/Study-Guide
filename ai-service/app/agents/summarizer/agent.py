"""Summarizer agent: turns the session Mistake Log into a 1-page cheat sheet."""

from collections import defaultdict
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from app.agents.summarizer.prompts import SUMMARIZER_SYSTEM_PROMPT, build_hooks_prompt
from app.core.config import settings
from app.schemas.agent import MistakeEntry, SummarizerLLMOutput

DEFAULT_MAX_CHEAT_SHEET_ITEMS = 8


def _normalize_entries(
    mistake_log: list[MistakeEntry | dict[str, Any]],
) -> list[dict[str, Any]]:
    grouped: dict[tuple[str, str], dict[str, Any]] = {}
    for raw in mistake_log:
        entry = raw if isinstance(raw, MistakeEntry) else MistakeEntry.model_validate(raw)
        key = (entry.topic.strip(), entry.what_user_said.strip().lower())
        if key not in grouped:
            grouped[key] = {
                "topic": entry.topic.strip() or "General",
                "what_user_said": entry.what_user_said.strip(),
                "correct_version": entry.correct_version.strip(),
                "source": entry.source,
                "page_or_url": entry.page_or_url or "N/A",
                "count": 1,
            }
        else:
            grouped[key]["count"] += 1
    # Prioritize repeated mistakes first, preserving relative order on ties
    return sorted(grouped.values(), key=lambda item: item["count"], reverse=True)


async def _generate_memory_hooks(items: list[dict[str, Any]]) -> dict[int, str]:
    if not items:
        return {}
    if not settings.GEMINI_API_KEY:
        raise RuntimeError("Set GEMINI_API_KEY before calling the summarizer.")

    llm = ChatGoogleGenerativeAI(
        model=settings.GEMINI_MODEL,
        google_api_key=settings.GEMINI_API_KEY,
        temperature=0.2,
    )
    structured_llm = llm.with_structured_output(SummarizerLLMOutput, method="json_schema")
    result = SummarizerLLMOutput.model_validate(
        await structured_llm.ainvoke(
            [
                SystemMessage(content=SUMMARIZER_SYSTEM_PROMPT),
                HumanMessage(content=build_hooks_prompt(items)),
            ]
        )
    )
    return {hook.index: hook.memory_hook.strip() for hook in result.hooks}


def _render_cheat_sheet(
    selected: list[dict[str, Any]],
    hooks: dict[int, str],
    overflow_count: int,
) -> str:
    by_topic: dict[str, list[tuple[int, dict[str, Any]]]] = defaultdict(list)
    for idx, item in enumerate(selected, start=1):
        by_topic[item["topic"]].append((idx, item))

    lines = ["# Study Room Cheat Sheet", ""]
    for topic, topic_items in by_topic.items():
        lines.append(f"## {topic}")
        for idx, item in topic_items:
            repeat_badge = f" (×{item['count']})" if item["count"] > 1 else ""
            hook = hooks.get(idx) or f"Remember: {item['correct_version']}"
            lines.append(f"- ❌ {item['what_user_said']}{repeat_badge}")
            lines.append(f"  - ✅ {item['correct_version']}")
            lines.append(f"  - 📄 {item['page_or_url']}")
            lines.append(f"  - 💡 {hook}")
        lines.append("")

    if overflow_count > 0:
        lines.append(
            f"> **Overflow:** {overflow_count} additional less-frequent mistake(s) "
            "omitted to keep this cheat sheet to one page."
        )

    return "\n".join(lines).strip()


async def run_summarizer_agent(
    mistake_log: list[MistakeEntry | dict[str, Any]],
    max_items: int = DEFAULT_MAX_CHEAT_SHEET_ITEMS,
) -> dict[str, Any]:
    """Group Mistake Log by topic and render a 1-page Markdown cheat sheet."""
    if not mistake_log:
        return {
            "cheat_sheet_markdown": (
                "# Study Room Cheat Sheet\n\n"
                "No confirmed mistakes were logged in this session."
            ),
            "total_mistakes": 0,
            "included_mistakes": 0,
            "overflow_count": 0,
            "topics": [],
        }

    prioritized = _normalize_entries(mistake_log)
    selected = prioritized[:max_items]
    overflow_count = max(0, len(prioritized) - len(selected))

    hooks = await _generate_memory_hooks(selected)
    markdown = _render_cheat_sheet(selected, hooks, overflow_count)
    topics = list(dict.fromkeys(item["topic"] for item in selected))

    return {
        "cheat_sheet_markdown": markdown,
        "total_mistakes": len(prioritized),
        "included_mistakes": len(selected),
        "overflow_count": overflow_count,
        "topics": topics,
    }
