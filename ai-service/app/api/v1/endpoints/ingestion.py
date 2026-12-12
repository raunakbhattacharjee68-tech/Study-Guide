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
import structlog

from app.core.database import get_mongodb_client
from app.ingestion.indexer import index_pdf
from app.ingestion.topic_extractor import (
    count_and_update_pyq_frequencies,
    extract_and_seed_syllabus_topics,
    to_object_id,
)

logger = structlog.get_logger()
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


_course_uploads: dict[tuple[str, str], set[str]] = {}


def _record_upload(user_id: str, course_id: str, document_type: str) -> None:
    key = (user_id, course_id)
    _course_uploads.setdefault(key, set()).add(document_type)


def get_course_readiness(
    user_id: str,
    course_id: str,
    *,
    has_text_syllabus: bool = False,
    uploaded_types: set[str] | None = None,
) -> dict:
    uploaded = (
        uploaded_types
        if uploaded_types is not None
        else _course_uploads.get((user_id, course_id), set())
    )
    has_syllabus = has_text_syllabus or ("syllabus" in uploaded)
    has_notes = "notes" in uploaded
    has_pyq = "pyq" in uploaded
    missing_mode1 = [
        kind
        for kind, present in (("syllabus", has_syllabus), ("notes", has_notes))
        if not present
    ]
    missing_mode2 = [
        kind
        for kind, present in (
            ("syllabus", has_syllabus),
            ("notes", has_notes),
            ("pyq", has_pyq),
        )
        if not present
    ]
    return {
        "user_id": user_id,
        "course_id": course_id,
        "has_syllabus": has_syllabus,
        "has_notes": has_notes,
        "has_pyq": has_pyq,
        "mode1_ready": has_syllabus and has_notes,
        "mode2_ready": has_syllabus and has_notes and has_pyq,
        "missing_for_mode1": missing_mode1,
        "missing_for_mode2": missing_mode2,
    }


async def resolve_course_readiness(user_id: str, course_id: str) -> dict:
    """Compute readiness using MongoDB text syllabus + uploaded documents when available."""
    has_text_syllabus = False
    uploaded_types = set(_course_uploads.get((user_id, course_id), set()))

    client = get_mongodb_client()
    if client is not None:
        try:
            db = client.get_database()
            u_candidates: list[object] = [user_id, to_object_id(user_id)]
            c_candidates: list[object] = [course_id, to_object_id(course_id)]
            course = await db.courses.find_one(
                {"_id": {"$in": c_candidates}, "userId": {"$in": u_candidates}},
                {"syllabusText": 1, "syllabus": 1},
            )
            if course:
                syllabus_text = str(course.get("syllabusText") or "").strip()
                syllabus_list = course.get("syllabus") or []
                has_text_syllabus = bool(syllabus_text) or bool(syllabus_list)

            docs = await db.documents.find(
                {
                    "userId": {"$in": u_candidates},
                    "courseId": {"$in": c_candidates},
                    "status": {"$ne": "failed"},
                },
                {"type": 1},
            ).to_list(length=100)
            for doc in docs:
                doc_type = doc.get("type")
                if isinstance(doc_type, str):
                    uploaded_types.add(doc_type)
        except Exception as exc:
            logger.warning("MongoDB readiness lookup failed", error=str(exc))

    return get_course_readiness(
        user_id,
        course_id,
        has_text_syllabus=has_text_syllabus,
        uploaded_types=uploaded_types,
    )


async def _handle_pdf_upload(
    request: Request,
    file: UploadFile,
    user_id: str,
    course_id: str,
    document_id: str,
    document_type: str,
) -> dict:
    """Validate and index one PDF of the given document_type into Qdrant."""
    filename = file.filename or ""
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Upload a PDF file")

    pdf_bytes = await file.read()
    if not pdf_bytes:
        raise HTTPException(status_code=400, detail="Empty file")

    from app.core.config import settings

    if len(pdf_bytes) > settings.MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="PDF exceeds the size limit")

    doc_id = (
        document_id.strip() if isinstance(document_id, str) else ""
    ) or Path(filename).stem
    try:
        indexed = await index_pdf(
            request.app.state.qdrant,
            request.app.state.retriever.dense,
            pdf_bytes,
            document_id=doc_id,
            user_id=user_id,
            course_id=course_id,
            document_type=document_type,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:  # Gemini not configured or transcription failed
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    _record_upload(user_id, course_id, document_type)
    if isinstance(indexed, dict):
        chunks_indexed = indexed.get("chunks_indexed", 0)
        page_count = indexed.get("page_count", 0)
        file_hash = indexed.get("file_hash", "")
        duplicate = indexed.get("duplicate", False)
        out_of_syllabus_filtered = indexed.get("out_of_syllabus_filtered", 0)
    else:
        chunks_indexed = indexed
        page_count = 0
        file_hash = ""
        duplicate = False
        out_of_syllabus_filtered = 0

    seeded_topics: list[dict] = []
    pyq_counts: dict[str, int] = {}
    if document_type == "syllabus":
        try:
            seeded_topics = await extract_and_seed_syllabus_topics(
                pdf_bytes, user_id, course_id
            )
        except Exception as exc:
            logger.warning("Syllabus topic extraction skipped", error=str(exc))
    elif document_type == "pyq":
        try:
            parsed_text = indexed.get("parsed_text") if isinstance(indexed, dict) else None
            pyq_counts = await count_and_update_pyq_frequencies(
                pdf_bytes, user_id, course_id, parsed_text=parsed_text
            )
        except Exception as exc:
            logger.warning("PYQ frequency counting skipped", error=str(exc))

    return {
        "document_id": doc_id,
        "document_type": document_type,
        "user_id": user_id,
        "course_id": course_id,
        "chunks_indexed": chunks_indexed,
        "page_count": page_count,
        "file_hash": file_hash,
        "duplicate": duplicate,
        "out_of_syllabus_filtered": out_of_syllabus_filtered,
        "topics_seeded": len(seeded_topics),
        "pyq_topic_counts": pyq_counts,
        "readiness": await resolve_course_readiness(user_id, course_id),
    }


@router.post("/upload-notes")
async def upload_notes(
    request: Request,
    file: UploadFile = File(...),
    user_id: str = Form(...),
    course_id: str = Form(...),
    document_id: str = Form(default=""),
):
    """Index one notes PDF into the tenant-scoped Qdrant collection."""
    return await _handle_pdf_upload(
        request, file, user_id, course_id, document_id, "notes"
    )


@router.post("/upload-syllabus")
async def upload_syllabus(
    request: Request,
    file: UploadFile = File(...),
    user_id: str = Form(...),
    course_id: str = Form(...),
    document_id: str = Form(default=""),
):
    """Reject PDF syllabus uploads; syllabi are entered as text on each subject."""
    raise HTTPException(
        status_code=400,
        detail="Syllabus must be entered as text on the subject, not uploaded as a PDF.",
    )


@router.post("/upload-pyq")
async def upload_pyq(
    request: Request,
    file: UploadFile = File(...),
    user_id: str = Form(...),
    course_id: str = Form(...),
    document_id: str = Form(default=""),
):
    """Index one PYQ PDF into the tenant-scoped Qdrant collection."""
    return await _handle_pdf_upload(
        request, file, user_id, course_id, document_id, "pyq"
    )


@router.get("/readiness/{user_id}/{course_id}")
async def course_readiness(user_id: str, course_id: str):
    """Return whether text syllabus, notes, and PYQs are present for Mode 1 and Mode 2."""
    return await resolve_course_readiness(user_id, course_id)
