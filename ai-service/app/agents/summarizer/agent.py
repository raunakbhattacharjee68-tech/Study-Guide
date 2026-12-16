"""Summarizer agent: session Mistake Log cheat sheets & per-PDF summaries / formula sheets."""

from collections import defaultdict
from typing import Any, Literal

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from qdrant_client import models

from app.agents.summarizer.prompts import (
    MERGE_BATCHES_SYSTEM_PROMPT,
    PDF_FORMULAS_SYSTEM_PROMPT,
    PDF_SUMMARY_SYSTEM_PROMPT,
    SUMMARIZER_SYSTEM_PROMPT,
    build_document_chunks_prompt,
    build_hooks_prompt,
)
from app.core.config import settings
from app.schemas.agent import MistakeEntry, SummarizerLLMOutput

DEFAULT_MAX_CHEAT_SHEET_ITEMS = 8
MAX_SINGLE_PASS_CHARS = 12_000
BATCH_TARGET_CHARS = 10_000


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


async def _scroll_chunks_with_filter(
    qdrant: Any,
    scroll_filter: models.Filter,
    limit: int = 256,
) -> list[dict[str, Any]]:
    """Scroll all matching chunks from Qdrant and return their payload dicts."""
    if qdrant is None or not hasattr(qdrant, "scroll"):
        return []

    collected: list[dict[str, Any]] = []
    offset: Any = None
    while True:
        points, next_offset = await qdrant.scroll(
            collection_name=settings.QDRANT_COLLECTION,
            scroll_filter=scroll_filter,
            limit=limit,
            offset=offset,
            with_payload=True,
            with_vectors=False,
        )
        for point in points or []:
            payload = getattr(point, "payload", None) or {}
            if payload.get("text"):
                collected.append(dict(payload))
        if next_offset is None or not points:
            break
        offset = next_offset
    return collected


async def fetch_document_chunks(
    qdrant: Any,
    *,
    user_id: str,
    course_id: str,
    file_hash: str = "",
    document_id: str = "",
) -> list[dict[str, Any]]:
    """Fetch all indexed chunks for a single PDF in page order."""
    base_conditions = [
        models.FieldCondition(key="user_id", match=models.MatchValue(value=user_id)),
        models.FieldCondition(key="course_id", match=models.MatchValue(value=course_id)),
    ]

    chunks: list[dict[str, Any]] = []
    if file_hash:
        chunks = await _scroll_chunks_with_filter(
            qdrant,
            models.Filter(
                must=[
                    *base_conditions,
                    models.FieldCondition(
                        key="file_hash", match=models.MatchValue(value=file_hash)
                    ),
                ]
            ),
        )

    if not chunks and document_id:
        chunks = await _scroll_chunks_with_filter(
            qdrant,
            models.Filter(
                must=[
                    *base_conditions,
                    models.FieldCondition(
                        key="document_id", match=models.MatchValue(value=document_id)
                    ),
                ]
            ),
        )

    chunks.sort(
        key=lambda c: (
            int(c.get("page_number") or 0),
            str(c.get("section") or ""),
        )
    )
    return chunks


def _batch_chunks(
    chunks: list[dict[str, Any]], max_chars: int = BATCH_TARGET_CHARS
) -> list[list[dict[str, Any]]]:
    batches: list[list[dict[str, Any]]] = []
    current: list[dict[str, Any]] = []
    current_len = 0
    for chunk in chunks:
        text_len = len(str(chunk.get("text") or ""))
        if current and current_len + text_len > max_chars:
            batches.append(current)
            current = [chunk]
            current_len = text_len
        else:
            current.append(chunk)
            current_len += text_len
    if current:
        batches.append(current)
    return batches


def _extract_llm_text(response: Any) -> str:
    content = getattr(response, "content", response)
    if isinstance(content, list):
        parts = [
            item.get("text", "") if isinstance(item, dict) else str(item)
            for item in content
        ]
        return "".join(parts).strip()
    return str(content or "").strip()


async def _summarize_single_document(
    llm: Any,
    *,
    doc_title: str,
    chunks: list[dict[str, Any]],
    mode: Literal["summary", "formulas"],
    syllabus_text: str = "",
    subject_name: str = "",
) -> str:
    if not chunks:
        return "_No indexed text chunks were found for this PDF._"

    system_prompt = (
        PDF_FORMULAS_SYSTEM_PROMPT if mode == "formulas" else PDF_SUMMARY_SYSTEM_PROMPT
    )
    total_chars = sum(len(str(c.get("text") or "")) for c in chunks)

    if total_chars <= MAX_SINGLE_PASS_CHARS:
        user_prompt = build_document_chunks_prompt(
            doc_title,
            chunks,
            mode=mode,
            syllabus_text=syllabus_text,
            subject_name=subject_name,
        )
        reply = await llm.ainvoke(
            [SystemMessage(content=system_prompt), HumanMessage(content=user_prompt)]
        )
        return _extract_llm_text(reply)

    # Map-reduce for large PDFs so later pages are never truncated
    batches = _batch_chunks(chunks, max_chars=BATCH_TARGET_CHARS)
    partials: list[str] = []
    for batch in batches:
        user_prompt = build_document_chunks_prompt(
            doc_title,
            batch,
            mode=mode,
            syllabus_text=syllabus_text,
            subject_name=subject_name,
        )
        reply = await llm.ainvoke(
            [SystemMessage(content=system_prompt), HumanMessage(content=user_prompt)]
        )
        text = _extract_llm_text(reply)
        if text:
            partials.append(text)

    if len(partials) <= 1:
        return partials[0] if partials else "_No content generated for this PDF._"

    mode_label = "formula sheet" if mode == "formulas" else "summary"
    merge_system = MERGE_BATCHES_SYSTEM_PROMPT.format(
        mode_label=mode_label, doc_title=doc_title
    )
    merge_body = "\n\n---\n\n".join(
        f"Part {idx}:\n{part}" for idx, part in enumerate(partials, start=1)
    )
    merged = await llm.ainvoke(
        [SystemMessage(content=merge_system), HumanMessage(content=merge_body)]
    )
    return _extract_llm_text(merged)


async def summarize_documents(
    user_id: str,
    course_id: str,
    documents: list[dict[str, Any]],
    mode: Literal["summary", "formulas"] = "summary",
    qdrant: Any | None = None,
    chunks_by_doc: dict[str, list[dict[str, Any]]] | None = None,
    syllabus_text: str = "",
    subject_name: str = "",
) -> dict[str, Any]:
    """Generate a clearly labeled per-PDF summary or LaTeX formula sheet."""
    if not documents:
        return {
            "markdown": "No PDFs were selected.",
            "mode": mode,
            "documents_processed": [],
            "chunk_count": 0,
        }

    if not settings.GEMINI_API_KEY:
        raise RuntimeError("Set GEMINI_API_KEY before calling the summarizer.")

    llm = ChatGoogleGenerativeAI(
        model=settings.GEMINI_MODEL,
        google_api_key=settings.GEMINI_API_KEY,
        temperature=0.2,
    )

    heading_suffix = "Formula Sheet" if mode == "formulas" else "PDF Summary"
    top_heading = (
        f"# {subject_name.strip()} — {heading_suffix}"
        if subject_name.strip()
        else f"# {heading_suffix}"
    )

    sections: list[str] = [top_heading]
    processed: list[dict[str, Any]] = []
    total_chunks = 0

    for doc in documents:
        doc_id = str(doc.get("document_id") or "").strip()
        file_hash = str(doc.get("file_hash") or "").strip()
        title = str(doc.get("title") or doc_id or "Untitled PDF").strip()

        if chunks_by_doc is not None:
            chunks = list(
                chunks_by_doc.get(doc_id)
                or chunks_by_doc.get(file_hash)
                or chunks_by_doc.get(title)
                or []
            )
            chunks.sort(
                key=lambda c: (
                    int(c.get("page_number") or 0),
                    str(c.get("section") or ""),
                )
            )
        else:
            chunks = await fetch_document_chunks(
                qdrant,
                user_id=user_id,
                course_id=course_id,
                file_hash=file_hash,
                document_id=doc_id,
            )

        total_chunks += len(chunks)
        body = await _summarize_single_document(
            llm,
            doc_title=title,
            chunks=chunks,
            mode=mode,
            syllabus_text=syllabus_text,
            subject_name=subject_name,
        )
        sections.append(f"## {title}\n\n{body}")
        processed.append(
            {
                "document_id": doc_id,
                "title": title,
                "chunk_count": len(chunks),
            }
        )

    return {
        "markdown": "\n\n".join(sections).strip(),
        "mode": mode,
        "documents_processed": processed,
        "chunk_count": total_chunks,
    }
