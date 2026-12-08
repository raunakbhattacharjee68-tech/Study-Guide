"""Extract per-page text from a PDF and split it into ~500-token chunks."""

from typing import List

import pymupdf as fitz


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


def parse_pdf(pdf_bytes: bytes, document_id: str, chunk_tokens: int = 500) -> List[dict]:
    """Return chunks carrying document_id and 1-based page_number."""
    document = fitz.open(stream=pdf_bytes, filetype="pdf")
    chunks: List[dict] = []
    try:
        for index in range(document.page_count):
            page = document.load_page(index)
            page_text = page.get_text("text")
            if not isinstance(page_text, str):
                raise TypeError("PDF page text extraction did not return text")
            text = page_text.strip()
            if not text:
                continue
            for piece in _split_tokens(text, chunk_tokens):
                chunks.append(
                    {
                        "document_id": document_id,
                        "page_number": index + 1,
                        "section": "General",
                        "text": piece,
                    }
                )
    finally:
        document.close()
    return chunks
