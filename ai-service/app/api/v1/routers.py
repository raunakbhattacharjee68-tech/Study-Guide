"""API v1 Router - aggregates all endpoint routers"""
from fastapi import APIRouter

from app.api.v1.endpoints import (
    ingestion,
    retrieval,
    agents,
    graphs,
    mastery,
    verification,
)

api_router = APIRouter()

# Ingestion endpoints
api_router.include_router(
    ingestion.router,
    prefix="/ingestion",
    tags=["Ingestion"],
)

# Retrieval endpoints
api_router.include_router(
    retrieval.router,
    prefix="/retrieval",
    tags=["Retrieval"],
)

# Agent endpoints
api_router.include_router(
    agents.router,
    prefix="/agents",
    tags=["Agents"],
)

# Graph endpoints
api_router.include_router(
    graphs.router,
    prefix="/graphs",
    tags=["Graphs"],
)

# Mastery endpoints
api_router.include_router(
    mastery.router,
    prefix="/mastery",
    tags=["Mastery"],
)

# Verification endpoints
api_router.include_router(
    verification.router,
    prefix="/verification",
    tags=["Verification"],
)