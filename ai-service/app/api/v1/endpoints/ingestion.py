"""Ingestion API endpoints"""
from fastapi import APIRouter, UploadFile, File, Form, Depends, HTTPException, BackgroundTasks
from typing import List, Optional
from pydantic import BaseModel

router = APIRouter()


class IngestionJobResponse(BaseModel):
    job_id: str
    status: str
    message: str


class IngestionStatus(BaseModel):
    job_id: str
    status: str  # pending, processing, completed, failed
    progress: float
    documents_processed: int
    total_documents: int
    error: Optional[str] = None


@router.post("/upload", response_model=IngestionJobResponse)
async def upload_documents(
    background_tasks: BackgroundTasks,
    files: List[UploadFile] = File(...),
    course_id: str = Form(...),
    user_id: str = Form(...),
    document_type: str = Form(default="notes"),  # notes, pyq, syllabus, reference
):
    """
    Upload documents for processing.
    Supports PDF, LaTeX, DOCX, Markdown, and plain text.
    """
    # TODO: Validate files, create job, queue for background processing
    return IngestionJobResponse(
        job_id="job_placeholder",
        status="pending",
        message="Documents queued for processing",
    )


@router.get("/status/{job_id}", response_model=IngestionStatus)
async def get_ingestion_status(job_id: str):
    """Get the status of an ingestion job"""
    # TODO: Fetch status from Redis/MongoDB
    return IngestionStatus(
        job_id=job_id,
        status="processing",
        progress=0.5,
        documents_processed=1,
        total_documents=2,
    )


@router.post("/process/{job_id}")
async def process_ingestion_job(job_id: str, background_tasks: BackgroundTasks):
    """Trigger processing of an ingestion job"""
    # TODO: Queue the ingestion pipeline
    return {"message": "Processing started", "job_id": job_id}


@router.delete("/job/{job_id}")
async def cancel_ingestion_job(job_id: str):
    """Cancel a pending ingestion job"""
    # TODO: Cancel background job
    return {"message": "Job cancelled", "job_id": job_id}