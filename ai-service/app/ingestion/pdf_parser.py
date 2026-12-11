"""Hybrid PDF parser: extract embedded text layers with PyMuPDF first, and
fall back to Gemini OCR only for pages without a usable text layer.
"""

import asyncio
from typing import Dict, List, Tuple

import pymupdf as fitz
import structlog
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from app.core.config import settings

logger = structlog.get_logger()

# Keep each inline request comfortably under Gemini's inline payload limit.
_MAX_BATCH_BYTES = 15 * 1024 * 1024
_MAX_RETRIES = 3
# Pages with images and fewer than this many chars are treated as scanned/watermarked.
_MIN_TEXT_LAYER_CHARS = 30

_TRANSCRIBE_PROMPT = """You are an OCR engine for study material. The attached PDF has {n} page(s).
They may be digital text, scanned pages, phone photographs, or handwritten notes.

For EVERY page, transcribe all readable content faithfully, in reading order:
- Handwriting: transcribe exactly what is written; mark unreadable words as [illegible].
- Math and formulas: write them in LaTeX (inline $...$, display $$...$$).
- Tables: render as Markdown tables.
- Diagrams, figures, graphs: add a one-line description like [Diagram: ...] including any labels.
- Keep headings, numbering, and bullet structure.
- Do NOT summarize, explain, translate, or add content that is not on the page.
- If a page is blank or has no readable content, return an empty string for it.

Return one entry per page, with page_number counting from 1 within this PDF."""


class _PageText(BaseModel):
    page_number: int = Field(description="1-based page number within the attached PDF")
    text: str = Field(description="Full transcription of the page")


class _Transcription(BaseModel):
    pages: List[_PageText]


def _split_tokens(text: str, size: int, overlap: int = 50) -> List[str]:
    tokens = text.split()
    if not tokens:
        return []
    if len(tokens) <= size:
        return [" ".join(tokens)]

    step = max(1, size - overlap)
    chunks: List[str] = []
    for start in range(0, len(tokens), step):
        window = tokens[start : start + size]
        if not window:
            break
        chunks.append(" ".join(window))
        if start + size >= len(tokens):
            break
    return chunks


def get_page_count(pdf_bytes: bytes) -> int:
    with fitz.open(stream=pdf_bytes, filetype="pdf") as document:
        return document.page_count


def _has_usable_text_layer(page: fitz.Page, text: str) -> bool:
    """Return True when a page has an embedded text layer that avoids Gemini OCR."""
    if not text:
        return False
    if len(text) >= _MIN_TEXT_LAYER_CHARS:
        return True
    return not page.get_images()


def _build_ocr_batches(
    source: fitz.Document, ocr_indices: List[int]
) -> List[Tuple[List[int], bytes]]:
    """Return (1_based_page_numbers, sub_pdf_bytes) batches for OCR-only pages."""
    max_pages = max(1, settings.PDF_PAGES_PER_REQUEST)
    page_sizes: List[int] = []
    for index in ocr_indices:
        with fitz.open() as single:
            single.insert_pdf(source, from_page=index, to_page=index)
            page_sizes.append(len(single.tobytes()))

    batches: List[Tuple[List[int], bytes]] = []
    start = 0
    while start < len(ocr_indices):
        end = start
        size = page_sizes[start]
        while (
            end + 1 < len(ocr_indices)
            and end + 1 - start < max_pages
            and size + page_sizes[end + 1] <= _MAX_BATCH_BYTES
        ):
            end += 1
            size += page_sizes[end]

        selected = ocr_indices[start : end + 1]
        with fitz.open() as batch:
            for page_index in selected:
                batch.insert_pdf(source, from_page=page_index, to_page=page_index)
            batches.append(
                ([i + 1 for i in selected], batch.tobytes(garbage=3, deflate=True))
            )
        start = end + 1
    return batches


def _gemini_client() -> genai.Client:
    if not settings.GEMINI_API_KEY:
        raise RuntimeError("Set GEMINI_API_KEY before parsing PDFs.")
    return genai.Client(api_key=settings.GEMINI_API_KEY)


async def _transcribe_batch(
    client: genai.Client, batch_bytes: bytes, n_pages: int
) -> Dict[int, str]:
    """Transcribe one PDF batch; returns {1-based page within batch: text}."""
    model = settings.GEMINI_OCR_MODEL or settings.GEMINI_MODEL
    last_error: Exception | None = None
    for attempt in range(1, _MAX_RETRIES + 1):
        try:
            response = await client.aio.models.generate_content(
                model=model,
                contents=[
                    types.Part.from_bytes(data=batch_bytes, mime_type="application/pdf"),
                    _TRANSCRIBE_PROMPT.format(n=n_pages),
                ],
                config=types.GenerateContentConfig(
                    temperature=0.0,
                    response_mime_type="application/json",
                    response_schema=_Transcription,
                ),
            )
            parsed = response.parsed
            if not isinstance(parsed, _Transcription):
                parsed = _Transcription.model_validate_json(response.text or "")
            return {
                page.page_number: page.text
                for page in parsed.pages
                if 1 <= page.page_number <= n_pages
            }
        except Exception as exc:  # network errors, rate limits, malformed JSON
            last_error = exc
            logger.warning(
                "Gemini PDF transcription failed",
                attempt=attempt,
                model=model,
                error=str(exc),
            )
            if attempt < _MAX_RETRIES:
                await asyncio.sleep(2**attempt)
    raise RuntimeError(f"Gemini ({model}) could not transcribe the PDF: {last_error}")


async def extract_page_texts(pdf_bytes: bytes) -> Tuple[Dict[int, str], int]:
    """Return ({1-based page number: text}, page_count) using text layer first, then Gemini."""
    page_texts: Dict[int, str] = {}
    ocr_indices: List[int] = []
    try:
        with fitz.open(stream=pdf_bytes, filetype="pdf") as source:
            page_count = source.page_count
            if page_count == 0:
                return {}, 0
            for index in range(page_count):
                page = source[index]
                text = (page.get_text("text") or "").strip()
                if _has_usable_text_layer(page, text):
                    page_texts[index + 1] = text
                else:
                    ocr_indices.append(index)
            batches = _build_ocr_batches(source, ocr_indices) if ocr_indices else []
    except Exception as exc:
        raise ValueError("Could not open the PDF file") from exc

    logger.info(
        "PDF text extraction plan",
        total_pages=page_count,
        text_layer_pages=len(page_texts),
        ocr_pages=len(ocr_indices),
    )

    if not batches:
        return page_texts, page_count

    client = _gemini_client()
    semaphore = asyncio.Semaphore(max(1, settings.PDF_PARSE_CONCURRENCY))

    async def run(page_numbers: List[int], data: bytes) -> Dict[int, str]:
        async with semaphore:
            local = await _transcribe_batch(client, data, len(page_numbers))
        return {
            page_numbers[local_page - 1]: text
            for local_page, text in local.items()
            if 1 <= local_page <= len(page_numbers)
        }

    results = await asyncio.gather(*(run(*batch) for batch in batches))
    for result in results:
        page_texts.update(result)
    return page_texts, page_count


def chunk_pages(
    page_texts: Dict[int, str], document_id: str, chunk_tokens: int = 500
) -> List[dict]:
    """Split per-page text into chunks carrying document_id and page_number."""
    chunks: List[dict] = []
    for page_number in sorted(page_texts):
        text = (page_texts[page_number] or "").strip()
        if not text:
            continue
        for piece in _split_tokens(text, chunk_tokens):
            chunks.append(
                {
                    "document_id": document_id,
                    "page_number": page_number,
                    "section": "General",
                    "text": piece,
                }
            )
    return chunks


async def parse_pdf_with_metadata(
    pdf_bytes: bytes, document_id: str, chunk_tokens: int = 500
) -> Tuple[List[dict], int]:
    """Return (chunks, page_count) for a PDF transcribed by Gemini."""
    page_texts, page_count = await extract_page_texts(pdf_bytes)
    return chunk_pages(page_texts, document_id, chunk_tokens), page_count


async def parse_pdf(
    pdf_bytes: bytes, document_id: str, chunk_tokens: int = 500
) -> List[dict]:
    """Return chunks carrying document_id and 1-based page_number."""
    chunks, _ = await parse_pdf_with_metadata(pdf_bytes, document_id, chunk_tokens)
    return chunks
