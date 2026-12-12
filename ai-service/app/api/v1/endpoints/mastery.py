"""Mastery tracking API endpoints"""
from fastapi import APIRouter, Query
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

from app.agents.pyq_ranker.ranker import run_pyq_ranker
from app.core.database import get_mongodb_client
from app.ingestion.topic_extractor import tenant_filter, to_object_id

router = APIRouter()


class TopicMastery(BaseModel):
    topic_id: str
    topic_name: str
    mastery_score: float = Field(ge=0.0, le=1.0)
    confidence: float = Field(ge=0.0, le=1.0)
    last_practiced: Optional[str] = None
    weakness_tags: List[str] = []
    prerequisite_topics: List[str] = []


class MasteryOverview(BaseModel):
    user_id: str
    course_id: str
    overall_mastery: float
    topics: List[TopicMastery]
    weakest_topics: List[TopicMastery]
    recommended_next: List[str]


class PrerequisiteGraphResponse(BaseModel):
    course_id: str
    nodes: List[Dict[str, Any]]
    edges: List[Dict[str, Any]]
    weights: Dict[str, float]


@router.get("/overview/{user_id}/{course_id}", response_model=MasteryOverview)
async def get_mastery_overview(
    user_id: str,
    course_id: str,
):
    """Get comprehensive mastery overview for a user in a course"""
    # TODO: Fetch from MongoDB, compute weakest topics
    return MasteryOverview(
        user_id=user_id,
        course_id=course_id,
        overall_mastery=0.65,
        topics=[],
        weakest_topics=[],
        recommended_next=[],
    )


@router.get("/topic/{user_id}/{course_id}/{topic_id}", response_model=TopicMastery)
async def get_topic_mastery(
    user_id: str,
    course_id: str,
    topic_id: str,
):
    """Get detailed mastery for a specific topic"""
    # TODO: Fetch topic mastery with prerequisite info
    return TopicMastery(
        topic_id=topic_id,
        topic_name="Topic Name",
        mastery_score=0.5,
        confidence=0.8,
        weakness_tags=["candidate_keys", "closure_computation"],
        prerequisite_topics=["functional_dependencies", "attribute_closure"],
    )


@router.post("/topic/{user_id}/{course_id}/{topic_id}/update")
async def update_topic_mastery(
    user_id: str,
    course_id: str,
    topic_id: str,
    quiz_result: Dict[str, Any],
):
    """
    Update mastery after quiz attempt.
    Triggers mastery update graph for prerequisite recalculation.
    """
    # TODO: Update mastery, trigger background graph
    return {"message": "Mastery updated", "topic_id": topic_id}


@router.get("/prerequisites/{course_id}", response_model=PrerequisiteGraphResponse)
async def get_prerequisite_graph(course_id: str, user_id: Optional[str] = Query(default=None)):
    """Get the prerequisite dependency graph for a course"""
    client = get_mongodb_client()
    if client is not None:
        db = client.get_database()
        query = (
            tenant_filter(user_id, course_id)
            if user_id
            else {"courseId": to_object_id(course_id)}
        )
        graph = await db.prerequisitegraphs.find_one(query)
        if graph:
            raw_weights = graph.get("topicWeights") or {}
            weights = {str(k): float(v) for k, v in raw_weights.items()}
            return PrerequisiteGraphResponse(
                course_id=course_id,
                nodes=list(graph.get("nodes") or []),
                edges=list(graph.get("edges") or []),
                weights=weights,
            )

    return PrerequisiteGraphResponse(
        course_id=course_id,
        nodes=[],
        edges=[],
        weights={},
    )


@router.get("/weakness-analysis/{user_id}/{course_id}")
async def get_weakness_analysis(
    user_id: str,
    course_id: str,
    top_k: int = Query(default=5, ge=1, le=20),
):
    """
    Get weakness analysis with root cause identification.
    Identifies foundational bottlenecks blocking high-yield topics.
    """
    # TODO: Run weakness analyzer
    return {
        "root_weaknesses": [],
        "blocked_high_yield_topics": [],
        "recommended_study_order": [],
    }


@router.get("/exam-priority/{user_id}/{course_id}")
async def get_exam_priority(
    user_id: str,
    course_id: str,
):
    """
    Get exam priority ranking (PYQ Ranker output).
    Score = Weakness × PYQ Frequency + Prerequisite Boost
    """
    rankings = await run_pyq_ranker(user_id=user_id, course_id=course_id)
    return {
        "rankings": [item.model_dump() for item in rankings],
        "formula": "Weakness × PYQ Frequency + Prerequisite Boost",
    }