"""PYQ Ranker: sorts topics by Weakness x PYQ Frequency + Prerequisite Boost."""

from typing import Any

from app.core.config import settings
from app.core.database import get_mongodb_client
from app.ingestion.topic_extractor import _fallback_course_data, tenant_filter
from app.schemas.agent import TopicRankItem


def rank_topics(
    topic_stats: list[dict[str, Any]],
    adjacency_list: dict[str, list[str]] | None = None,
    boost_factor: float | None = None,
) -> list[TopicRankItem]:
    """Rank topics descending by Weakness * PYQ Frequency + Prerequisite Boost."""
    if not topic_stats:
        return []

    adj = adjacency_list or {}
    factor = settings.PREREQUISITE_BOOST_FACTOR if boost_factor is None else boost_factor

    weakness_by_id: dict[str, float] = {}
    for item in topic_stats:
        tid = str(item.get("topic_id") or item.get("topic_name") or "")
        if "weakness" in item and item["weakness"] is not None:
            weakness = float(item["weakness"])
        else:
            mastery = float(item.get("mastery_score", 0.5))
            weakness = 1.0 - mastery
        weakness_by_id[tid] = max(0.0, min(1.0, weakness))

    ranked: list[TopicRankItem] = []
    for item in topic_stats:
        tid = str(item.get("topic_id") or item.get("topic_name") or "")
        name = str(item.get("topic_name") or tid)
        weakness = weakness_by_id[tid]
        pyq_freq = max(0.0, float(item.get("pyq_frequency", 1.0)))

        dependents = list(adj.get(tid, []))
        # Boost foundational topics that unlock other weak topics
        dep_weakness_sum = sum(weakness_by_id.get(dep, 0.5) for dep in dependents)
        prereq_boost = round(dep_weakness_sum * 0.25 * factor, 4) if dependents else 0.0
        priority = round((weakness * pyq_freq) + prereq_boost, 4)

        ranked.append(
            TopicRankItem(
                topic_id=tid,
                topic_name=name,
                weakness=round(weakness, 4),
                pyq_frequency=pyq_freq,
                prerequisite_boost=prereq_boost,
                priority_score=priority,
                unlocked_dependents=dependents,
            )
        )

    ranked.sort(key=lambda t: t.priority_score, reverse=True)
    return ranked


async def load_ranker_inputs_from_db(
    user_id: str, course_id: str
) -> tuple[list[dict[str, Any]], dict[str, list[str]]]:
    """Load topic mastery, PYQ frequencies, and prerequisite adjacency list from MongoDB."""
    client = get_mongodb_client()
    if client is not None:
        db = client.get_database()
        filt = tenant_filter(user_id, course_id)
        mastery_docs = await db.masteries.find(filt).to_list(length=200)
        graph_doc = await db.prerequisitegraphs.find_one(filt)

        adjacency: dict[str, list[str]] = {}
        freq_map: dict[str, float] = {}
        if graph_doc:
            for edge in graph_doc.get("edges", []):
                src = str(edge.get("from", ""))
                dst = str(edge.get("to", ""))
                if src and dst:
                    adjacency.setdefault(src, []).append(dst)
            for tid, count in (graph_doc.get("pyqFrequency") or {}).items():
                freq_map[str(tid)] = float(count)

        if mastery_docs:
            stats: list[dict[str, Any]] = []
            for doc in mastery_docs:
                tid = str(doc.get("topicId") or doc.get("topic_id", ""))
                if not tid:
                    continue
                stats.append(
                    {
                        "topic_id": tid,
                        "topic_name": str(doc.get("topicName") or doc.get("topic_name") or tid),
                        "mastery_score": float(doc.get("score", doc.get("mastery_score", 0.5))),
                        "pyq_frequency": float(freq_map.get(tid, doc.get("pyqFrequency", 0.0))),
                    }
                )
            return stats, adjacency

    fallback = _fallback_course_data.get((user_id, course_id))
    if not fallback:
        return [], {}

    freq_fallback = fallback.get("pyq_frequency", {})
    stats = [
        {
            "topic_id": tid,
            "topic_name": info["topic_name"],
            "mastery_score": info.get("mastery_score", 0.5),
            "pyq_frequency": float(freq_fallback.get(tid, 0.0)),
        }
        for tid, info in fallback.get("topics", {}).items()
    ]
    return stats, dict(fallback.get("adjacency", {}))


async def run_pyq_ranker(
    user_id: str,
    course_id: str,
    topic_stats: list[dict[str, Any]] | None = None,
    adjacency_list: dict[str, list[str]] | None = None,
) -> list[TopicRankItem]:
    """Compute ranked exam topics from provided inputs or MongoDB."""
    if topic_stats is None:
        db_stats, db_adj = await load_ranker_inputs_from_db(user_id, course_id)
        topic_stats = db_stats
        if adjacency_list is None:
            adjacency_list = db_adj

    return rank_topics(topic_stats=topic_stats, adjacency_list=adjacency_list)
