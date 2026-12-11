"""Verification API endpoints - Structured Verifier"""
from fastapi import APIRouter, Depends, HTTPException
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

from app.core.dependencies import get_retriever
from app.retrieval.hybrid import HybridRetriever
from app.verification.structured_verifier import verify_claim as run_verifier

router = APIRouter()


class VerificationRequest(BaseModel):
    claim: str
    context: str  # Source document content or reference
    course_id: str
    user_id: str
    citation_required: bool = True


class VerificationResponse(BaseModel):
    is_verified: bool
    confidence: float = Field(ge=0.0, le=1.0)
    verdict: str  # "verified" | "contradicted" | "insufficient_evidence"
    citation: Optional[Dict[str, Any]] = None
    contradiction_details: Optional[str] = None
    supporting_evidence: List[Dict[str, Any]] = []


class CitationCheckRequest(BaseModel):
    citation: Dict[str, Any]  # {document_id, page_number, section, quote}
    claim: str


class CitationCheckResponse(BaseModel):
    is_valid: bool
    matched_content: Optional[str] = None
    page_confirmed: bool
    location: Optional[str] = None


@router.post("/verify", response_model=VerificationResponse)
async def verify_claim(
    request: VerificationRequest,
    retriever: HybridRetriever = Depends(get_retriever),
):
    """
    Verify a claim against source documents.
    Used by Skeptic agent before issuing hard corrections.
    Returns verdict with exact page citation if verified/contradicted.
    """
    try:
        result = await run_verifier(
            claim=request.claim,
            user_id=request.user_id,
            course_id=request.course_id,
            retriever=retriever,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    verdict_map = {
        "supported": "verified",
        "contradicted": "contradicted",
        "unclear": "insufficient_evidence",
    }
    return VerificationResponse(
        is_verified=result.verdict == "supported",
        confidence=result.confidence,
        verdict=verdict_map[result.verdict],
        citation=result.citation,
        contradiction_details=result.evidence if result.verdict == "contradicted" else None,
        supporting_evidence=[{"source": result.source, "evidence": result.evidence}]
        if result.evidence
        else [],
    )


@router.post("/check-citation", response_model=CitationCheckResponse)
async def check_citation(request: CitationCheckRequest):
    """
    Validate a specific citation.
    Checks if the cited page/section actually contains the claimed content.
    """
    # TODO: Fetch document page, verify quote exists
    return CitationCheckResponse(
        is_valid=False,
        page_confirmed=False,
    )


@router.post("/batch-verify")
async def batch_verify(requests: List[VerificationRequest]):
    """Verify multiple claims in batch"""
    # TODO: Batch verification for efficiency
    return {"results": []}


@router.get("/approved-sources")
async def get_approved_sources(course_id: str):
    """Get list of approved external sources for Researcher agent"""
    # TODO: Return configured approved sources per course
    return {
        "sources": [
            {"name": "Database System Concepts (Silberschatz)", "type": "textbook", "priority": 1},
            {"name": "Introduction to Algorithms (CLRS)", "type": "textbook", "priority": 1},
            {"name": "MIT OpenCourseWare", "type": "course", "priority": 2},
        ]
    }