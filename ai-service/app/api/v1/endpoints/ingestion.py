from pathlib import Path
from typing import List, Optional

from fastapi import (
    APIRouter,
    BackgroundTasks,
    File,
    Form,
    HTTPException,
    Request,
    UploadFile,
)
from pydantic import BaseModel

from app.ingestion.indexer import index_pdf

router = APIRouter()


class IngestionJobResponse(BaseModel):
    job_id: str
    status: str
    message: str


class IngestionStatus(BaseModel):
    job_id: str
    status: str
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
    document_type: str = Form(default="notes"),
):
    return IngestionJobResponse(
        job_id="job_placeholder",
        status="pending",
        message="Documents queued for processing",
    )


@router.get("/status/{job_id}", response_model=IngestionStatus)
async def get_ingestion_status(job_id: str):
    return IngestionStatus(
        job_id=job_id,
        status="processing",
        progress=0.5,
        documents_processed=1,
        total_documents=2,
    )


@router.post("/process/{job_id}")
async def process_ingestion_job(job_id: str, background_tasks: BackgroundTasks):
    return {"message": "Processing started", "job_id": job_id}


@router.delete("/job/{job_id}")
async def cancel_ingestion_job(job_id: str):
    return {"message": "Job cancelled", "job_id": job_id}


@router.post("/upload-notes")
async def upload_notes(
    request: Request,
    file: UploadFile = File(...),
    user_id: str = Form(...),
    course_id: str = Form(...),
    document_id: str = Form(default=""),
):
    """Index one PDF into the tenant-scoped Qdrant collection."""
    filename = file.filename or ""
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Upload a PDF file")

    pdf_bytes = await file.read()
    if not pdf_bytes:
        raise HTTPException(status_code=400, detail="Empty file")

    from app.core.config import settings

    if len(pdf_bytes) > settings.MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="PDF exceeds the size limit")

    doc_id = document_id.strip() or Path(filename).stem
    try:
        indexed = await index_pdf(
            request.app.state.qdrant,
            request.app.state.retriever.dense,
            pdf_bytes,
            document_id=doc_id,
            user_id=user_id,
            course_id=course_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "document_id": doc_id,
        "user_id": user_id,
        "course_id": course_id,
        "chunks_indexed": indexed,
    }
