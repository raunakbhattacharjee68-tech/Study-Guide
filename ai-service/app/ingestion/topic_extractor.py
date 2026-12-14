"""Syllabus topic/prerequisite extraction and PYQ frequency counting."""

from datetime import datetime, timezone
import re
from typing import Any

from bson import ObjectId
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import BaseModel, Field
import structlog

from app.core.database import get_mongodb_client
from app.core.llm import invoke_structured_lightweight
from app.ingestion.pdf_parser import parse_pdf

logger = structlog.get_logger()

# In-memory fallback when MongoDB is not configured (e.g. unit tests / local dev)
_fallback_course_data: dict[tuple[str, str], dict[str, Any]] = {}


class ExtractedTopic(BaseModel):
    topic_id: str = Field(description="Short lowercase slug, e.g. 'graph_algorithms'.")
    topic_name: str = Field(description="Human-readable topic or module name.")
    subtopics: list[str] = Field(
        default_factory=list,
        description="Specific concepts, algorithms, or subtopics covered under this topic.",
    )
    weight: float = Field(
        default=1.0,
        ge=0.1,
        le=100.0,
        description="Relative importance or lecture-hour weight (e.g. from '(7L)' or depth).",
    )
    prerequisites: list[str] = Field(
        default_factory=list,
        description="List of prerequisite topic_ids from this syllabus that should be learned first.",
    )


class SyllabusExtractionOutput(BaseModel):
    topics: list[ExtractedTopic] = Field(default_factory=list)


class TopicFrequencyCount(BaseModel):
    topic_id: str = Field(description="Matching topic_id from the syllabus list.")
    count: int = Field(ge=0, description="Number of PYQ questions covering this topic.")


class PyqFrequencyOutput(BaseModel):
    counts: list[TopicFrequencyCount] = Field(default_factory=list)


SYLLABUS_SYSTEM_PROMPT = """You are a curriculum parser and dependency graph builder.
Given any plain-text syllabus (which may contain unit headings, lecture counts like '(9L)', comma-separated algorithms, bullet points, or prose):
1. Extract the core exam topics in logical study order. Skip trivial meta-lines like 'Introduction' unless they contain real concepts.
2. For each topic, output:
   - `topic_id`: a concise lowercase snake_case slug.
   - `topic_name`: clean human-readable title (without lecture counts like '(7L)').
   - `subtopics`: list of specific concepts/algorithms mentioned under that topic.
   - `weight`: numeric importance/lecture weight (use lecture count if given, otherwise 1.0).
   - `prerequisites`: list of `topic_id`s from this syllabus that are conceptual prerequisites for understanding this topic (infer logical dependencies even if not explicitly stated)."""

PYQ_SYSTEM_PROMPT = """You are an exam paper analyzer.
Count how many questions in the past-year question (PYQ) paper correspond to each syllabus topic_id.
Only use topic_ids from the provided syllabus list."""


def to_object_id(value: str) -> ObjectId | str:
    return ObjectId(value) if ObjectId.is_valid(value) else value


def tenant_filter(user_id: str, course_id: str) -> dict[str, Any]:
    u_candidates: list[Any] = [user_id]
    c_candidates: list[Any] = [course_id]
    if ObjectId.is_valid(user_id):
        u_candidates.append(ObjectId(user_id))
    if ObjectId.is_valid(course_id):
        c_candidates.append(ObjectId(course_id))
    return {"userId": {"$in": u_candidates}, "courseId": {"$in": c_candidates}}


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")
    return slug or "general"


async def _extract_syllabus_llm(syllabus_text: str) -> list[ExtractedTopic]:
    res = await invoke_structured_lightweight(
        SyllabusExtractionOutput,
        [
            SystemMessage(content=SYLLABUS_SYSTEM_PROMPT),
            HumanMessage(content=syllabus_text[:12000]),
        ],
        temperature=0.0,
        fast=False,
        gemini_cls=ChatGoogleGenerativeAI,
    )
    seen: set[str] = set()
    cleaned: list[ExtractedTopic] = []
    for item in res.topics:
        tid = _slugify(item.topic_id or item.topic_name)
        if tid in seen:
            continue
        seen.add(tid)
        cleaned.append(
            ExtractedTopic(
                topic_id=tid,
                topic_name=item.topic_name.strip() or tid,
                subtopics=[s.strip() for s in item.subtopics if s and s.strip()],
                weight=float(item.weight or 1.0),
                prerequisites=[_slugify(p) for p in item.prerequisites if _slugify(p) != tid],
            )
        )
    valid_ids = {t.topic_id for t in cleaned}
    for t in cleaned:
        t.prerequisites = [p for p in t.prerequisites if p in valid_ids]
    return cleaned


async def _count_pyq_llm(
    pyq_text: str, topics: list[dict[str, str]]
) -> dict[str, int]:
    topic_lines = "\n".join(
        f"- {t['topic_id']}: {t['topic_name']}" for t in topics
    )
    res = await invoke_structured_lightweight(
        PyqFrequencyOutput,
        [
            SystemMessage(content=PYQ_SYSTEM_PROMPT),
            HumanMessage(
                content=f"Syllabus Topics:\n{topic_lines}\n\nPYQ Paper:\n{pyq_text[:12000]}"
            ),
        ],
        temperature=0.0,
        fast=True,
        gemini_cls=ChatGoogleGenerativeAI,
    )
    valid_ids = {t["topic_id"] for t in topics}
    return {
        c.topic_id: c.count
        for c in res.counts
        if c.topic_id in valid_ids and c.count > 0
    }


async def extract_and_seed_syllabus_text(
    syllabus_text: str, user_id: str, course_id: str
) -> dict[str, Any]:
    """Extract topics & prerequisite graph from plain-text syllabus and seed Mastery + PrerequisiteGraph."""
    clean_text = (syllabus_text or "").strip()
    if not clean_text:
        return {"topics": [], "nodes": [], "edges": [], "syllabus": []}

    extracted = await _extract_syllabus_llm(clean_text)
    if not extracted:
        return {"topics": [], "nodes": [], "edges": [], "syllabus": []}

    now = datetime.now(timezone.utc)
    nodes = [
        {
            "topicId": t.topic_id,
            "topicName": t.topic_name,
            "weight": float(t.weight or 1.0),
            "difficulty": 0.5,
        }
        for t in extracted
    ]
    edges = [
        {"from": prereq, "to": t.topic_id, "weight": 1.0, "type": "hard"}
        for t in extracted
        for prereq in t.prerequisites
    ]
    total_weight = sum(float(t.weight or 1.0) for t in extracted) or 1.0
    course_syllabus = [
        {
            "topic": t.topic_name,
            "subtopics": t.subtopics,
            "weight": round((float(t.weight or 1.0) / total_weight) * 100, 2),
            "order": idx,
        }
        for idx, t in enumerate(extracted)
    ]

    # Save in-memory fallback
    store = _fallback_course_data.setdefault(
        (user_id, course_id),
        {"topics": {}, "adjacency": {}, "pyq_frequency": {}},
    )
    for t in extracted:
        store["topics"].setdefault(
            t.topic_id,
            {"topic_id": t.topic_id, "topic_name": t.topic_name, "mastery_score": 0.5},
        )
        for prereq in t.prerequisites:
            deps = store["adjacency"].setdefault(prereq, [])
            if t.topic_id not in deps:
                deps.append(t.topic_id)
        store["pyq_frequency"].setdefault(t.topic_id, 0.0)

    client = get_mongodb_client()
    if client is not None:
        db = client.get_database()
        u_id = to_object_id(user_id)
        c_id = to_object_id(course_id)
        for t in extracted:
            await db.masteries.update_one(
                {"userId": u_id, "courseId": c_id, "topicId": t.topic_id},
                {
                    "$set": {
                        "topicName": t.topic_name,
                        "prerequisiteTopics": t.prerequisites,
                        "updatedAt": now,
                    },
                    "$setOnInsert": {
                        "userId": u_id,
                        "courseId": c_id,
                        "topicId": t.topic_id,
                        "score": 0.5,
                        "confidence": 0.5,
                        "totalAttempts": 0,
                        "correctAttempts": 0,
                        "createdAt": now,
                    },
                },
                upsert=True,
            )

        existing_graph = await db.prerequisitegraphs.find_one(
            tenant_filter(user_id, course_id)
        )
        freq_map = dict(existing_graph.get("pyqFrequency", {})) if existing_graph else {}
        for t in extracted:
            freq_map.setdefault(t.topic_id, 0)

        await db.prerequisitegraphs.update_one(
            {"userId": u_id, "courseId": c_id},
            {
                "$set": {
                    "userId": u_id,
                    "courseId": c_id,
                    "nodes": nodes,
                    "edges": edges,
                    "pyqFrequency": freq_map,
                    "lastComputedAt": now,
                    "updatedAt": now,
                },
                "$setOnInsert": {"version": 1, "createdAt": now},
            },
            upsert=True,
        )

    topics = [{"topic_id": t.topic_id, "topic_name": t.topic_name} for t in extracted]
    return {
        "topics": topics,
        "nodes": nodes,
        "edges": edges,
        "syllabus": course_syllabus,
    }


async def extract_and_seed_syllabus_topics(
    pdf_bytes: bytes, user_id: str, course_id: str
) -> list[dict[str, Any]]:
    """Extract topics & prerequisites from syllabus PDF and seed Mastery + PrerequisiteGraph."""
    chunks = await parse_pdf(pdf_bytes, "syllabus", chunk_tokens=800)
    if not chunks:
        return []

    syllabus_text = "\n\n".join(c["text"] for c in chunks)
    result = await extract_and_seed_syllabus_text(syllabus_text, user_id, course_id)
    return result["topics"]


async def count_and_update_pyq_frequencies(
    pdf_bytes: bytes,
    user_id: str,
    course_id: str,
    parsed_text: str | None = None,
) -> dict[str, int]:
    """Match PYQ questions to syllabus topics and increment pyqFrequency counts."""
    if parsed_text is not None:
        chunks = [{"text": parsed_text}] if parsed_text.strip() else []
    else:
        chunks = await parse_pdf(pdf_bytes, "pyq", chunk_tokens=800)
    if not chunks:
        return {}

    topics: list[dict[str, str]] = []
    client = get_mongodb_client()
    if client is not None:
        db = client.get_database()
        docs = await db.masteries.find(tenant_filter(user_id, course_id)).to_list(length=200)
        topics = [
            {
                "topic_id": str(d.get("topicId", "")),
                "topic_name": str(d.get("topicName") or d.get("topicId", "")),
            }
            for d in docs
            if d.get("topicId")
        ]

    if not topics:
        store = _fallback_course_data.get((user_id, course_id), {})
        topics = [
            {"topic_id": tid, "topic_name": info["topic_name"]}
            for tid, info in store.get("topics", {}).items()
        ]

    if not topics:
        return {}

    pyq_text = "\n\n".join(c["text"] for c in chunks)
    counts = await _count_pyq_llm(pyq_text, topics)
    if not counts:
        return {}

    store = _fallback_course_data.setdefault(
        (user_id, course_id),
        {"topics": {}, "adjacency": {}, "pyq_frequency": {}},
    )
    for tid, inc in counts.items():
        store["pyq_frequency"][tid] = float(store["pyq_frequency"].get(tid, 0.0)) + inc

    if client is not None:
        db = client.get_database()
        u_id = to_object_id(user_id)
        c_id = to_object_id(course_id)
        inc_ops = {f"pyqFrequency.{tid}": inc for tid, inc in counts.items()}
        await db.prerequisitegraphs.update_one(
            {"userId": u_id, "courseId": c_id},
            {
                "$inc": inc_ops,
                "$set": {"lastComputedAt": datetime.now(timezone.utc)},
                "$setOnInsert": {"userId": u_id, "courseId": c_id, "nodes": [], "edges": []},
            },
            upsert=True,
        )

    return counts
