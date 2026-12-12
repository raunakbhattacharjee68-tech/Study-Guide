"""API v1 router that aggregates service endpoints."""

from fastapi import APIRouter, Depends

from app.api.v1.endpoints import (
    agents,
    graphs,
    ingestion,
    mastery,
    retrieval,
    verification,
)
from app.core.dependencies import verify_internal_token

api_router = APIRouter(dependencies=[Depends(verify_internal_token)])

api_router.include_router(ingestion.router, prefix="/ingestion", tags=["Ingestion"])
api_router.include_router(retrieval.router, prefix="/retrieval", tags=["Retrieval"])
api_router.include_router(agents.router, prefix="/agents", tags=["Agents"])
api_router.include_router(graphs.router, prefix="/graphs", tags=["Graphs"])
api_router.include_router(mastery.router, prefix="/mastery", tags=["Mastery"])
api_router.include_router(
    verification.router, prefix="/verification", tags=["Verification"]
)
