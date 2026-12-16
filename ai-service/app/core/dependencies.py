import hmac
from typing import Any, Optional

from fastapi import Header, HTTPException, Request, status

from app.core.config import settings
from app.retrieval.hybrid import HybridRetriever


def get_retriever(request: Request) -> HybridRetriever:
    return request.app.state.retriever


def get_qdrant(request: Request) -> Any:
    return request.app.state.qdrant


async def verify_internal_token(
    x_internal_token: Optional[str] = Header(default=None, alias="X-Internal-Token"),
) -> None:
    """Verify shared service-to-service token when INTERNAL_API_SECRET is configured."""
    expected = settings.INTERNAL_API_SECRET
    if not expected:
        if settings.ENVIRONMENT not in {"development", "test"}:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Internal API authentication is not configured",
            )
        return

    if not x_internal_token or not hmac.compare_digest(x_internal_token, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal service token",
        )
