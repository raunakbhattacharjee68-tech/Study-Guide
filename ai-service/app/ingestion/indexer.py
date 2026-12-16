"""Create the hybrid Qdrant collection and upsert note chunks."""

import asyncio
import hashlib
import math
import uuid

from qdrant_client import AsyncQdrantClient, models

from app.core.config import settings
from app.ingestion.pdf_parser import get_page_count, parse_pdf_with_metadata
from app.retrieval.dense import DenseEmbedder

DENSE_SIZE = 384


async def ensure_collection(client: AsyncQdrantClient) -> None:
    name = settings.QDRANT_COLLECTION
    if not await client.collection_exists(name):
        await client.create_collection(
            collection_name=name,
            vectors_config={
                "dense": models.VectorParams(
                    size=DENSE_SIZE, distance=models.Distance.COSINE
                ),
            },
            sparse_vectors_config={
                "sparse": models.SparseVectorParams(modifier=models.Modifier.IDF),
            },
        )

    collection = await client.get_collection(collection_name=name)
    for field in ("user_id", "course_id", "document_type", "file_hash", "document_id"):
        if field not in collection.payload_schema:
            await client.create_payload_index(
                collection_name=name,
                field_name=field,
                field_schema=models.PayloadSchemaType.KEYWORD,
            )


async def _has_duplicate_hash(
    client: AsyncQdrantClient,
    *,
    user_id: str,
    course_id: str,
    document_type: str,
    file_hash: str,
) -> bool:
    """Return True if Qdrant already holds points for this file hash in the same scope."""
    result = await client.count(
        collection_name=settings.QDRANT_COLLECTION,
        count_filter=models.Filter(
            must=[
                models.FieldCondition(
                    key="user_id", match=models.MatchValue(value=user_id)
                ),
                models.FieldCondition(
                    key="course_id", match=models.MatchValue(value=course_id)
                ),
                models.FieldCondition(
                    key="document_type", match=models.MatchValue(value=document_type)
                ),
                models.FieldCondition(
                    key="file_hash", match=models.MatchValue(value=file_hash)
                ),
            ]
        ),
        exact=False,
    )
    return result.count > 0


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


async def _fetch_syllabus_vectors(
    client: AsyncQdrantClient,
    *,
    user_id: str,
    course_id: str,
) -> list[list[float]]:
    """Fetch dense vectors of indexed syllabus chunks for this user & course."""
    if not hasattr(client, "scroll"):
        return []
    points, _ = await client.scroll(
        collection_name=settings.QDRANT_COLLECTION,
        scroll_filter=models.Filter(
            must=[
                models.FieldCondition(
                    key="user_id", match=models.MatchValue(value=user_id)
                ),
                models.FieldCondition(
                    key="course_id", match=models.MatchValue(value=course_id)
                ),
                models.FieldCondition(
                    key="document_type", match=models.MatchValue(value="syllabus")
                ),
            ]
        ),
        limit=200,
        with_payload=False,
        with_vectors=["dense"],
    )
    vectors: list[list[float]] = []
    for pt in points:
        vec = pt.vector
        if isinstance(vec, dict):
            vec = vec.get("dense")
        if isinstance(vec, list) and vec:
            vectors.append(vec)
    return vectors


def _filter_by_syllabus(
    chunks: list[dict],
    vectors: list[list[float]],
    syllabus_vectors: list[list[float]],
    threshold: float,
) -> tuple[list[dict], list[list[float]], int]:
    """Keep chunks that are at least loosely related to any syllabus chunk."""
    if not syllabus_vectors:
        return chunks, vectors, 0

    kept_chunks: list[dict] = []
    kept_vectors: list[list[float]] = []
    for chunk, vec in zip(chunks, vectors):
        max_sim = max(_cosine_similarity(vec, svec) for svec in syllabus_vectors)
        if max_sim >= threshold:
            kept_chunks.append(chunk)
            kept_vectors.append(vec)

    filtered_out = len(chunks) - len(kept_chunks)
    if not kept_chunks:
        raise ValueError("Document is completely out of syllabus scope")
    return kept_chunks, kept_vectors, filtered_out


async def index_pdf(
    client: AsyncQdrantClient,
    embedder: DenseEmbedder,
    pdf_bytes: bytes,
    *,
    document_id: str,
    user_id: str,
    course_id: str,
    document_type: str = "notes",
) -> dict:
    await ensure_collection(client)
    file_hash = hashlib.sha256(pdf_bytes).hexdigest()

    # Check duplicates before parsing so re-uploads don't spend Gemini calls.
    if await _has_duplicate_hash(
        client,
        user_id=user_id,
        course_id=course_id,
        document_type=document_type,
        file_hash=file_hash,
    ):
        try:
            page_count = await asyncio.to_thread(get_page_count, pdf_bytes)
        except Exception:
            page_count = 0
        return {
            "chunks_indexed": 0,
            "page_count": page_count,
            "file_hash": file_hash,
            "duplicate": True,
            "out_of_syllabus_filtered": 0,
        }

    chunks, page_count = await parse_pdf_with_metadata(
        pdf_bytes, document_id, settings.CHUNK_TOKENS
    )
    if not chunks:
        raise ValueError("PDF has no readable text")

    vectors = await asyncio.to_thread(
        embedder.embed_passages, [chunk["text"] for chunk in chunks]
    )

    filtered_out = 0
    if document_type != "syllabus":
        syllabus_vectors = await _fetch_syllabus_vectors(
            client, user_id=user_id, course_id=course_id
        )
        chunks, vectors, filtered_out = _filter_by_syllabus(
            chunks,
            vectors,
            syllabus_vectors,
            settings.SYLLABUS_RELEVANCE_THRESHOLD,
        )

    points = [
        models.PointStruct(
            id=str(uuid.uuid4()),
            vector={
                "dense": vector,
                "sparse": models.Document(text=chunk["text"], model="Qdrant/bm25"),
            },
            payload={
                "document_id": chunk["document_id"],
                "document_type": document_type,
                "file_hash": file_hash,
                "page_number": chunk["page_number"],
                "section": chunk["section"],
                "text": chunk["text"],
                "user_id": user_id,
                "course_id": course_id,
            },
        )
        for chunk, vector in zip(chunks, vectors)
    ]
    await client.upsert(collection_name=settings.QDRANT_COLLECTION, points=points)
    return {
        "chunks_indexed": len(points),
        "page_count": page_count,
        "file_hash": file_hash,
        "duplicate": False,
        "out_of_syllabus_filtered": filtered_out,
        "parsed_text": "\n".join(chunk["text"] for chunk in chunks),
    }
