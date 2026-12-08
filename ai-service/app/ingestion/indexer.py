"""Create the hybrid Qdrant collection and upsert note chunks."""

import asyncio
import uuid

from qdrant_client import AsyncQdrantClient, models

from app.core.config import settings
from app.ingestion.pdf_parser import parse_pdf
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
    for field in ("user_id", "course_id"):
        if field not in collection.payload_schema:
            await client.create_payload_index(
                collection_name=name,
                field_name=field,
                field_schema=models.PayloadSchemaType.KEYWORD,
            )


async def index_pdf(
    client: AsyncQdrantClient,
    embedder: DenseEmbedder,
    pdf_bytes: bytes,
    *,
    document_id: str,
    user_id: str,
    course_id: str,
) -> int:
    await ensure_collection(client)
    chunks = await asyncio.to_thread(
        parse_pdf, pdf_bytes, document_id, settings.CHUNK_TOKENS
    )
    if not chunks:
        raise ValueError("PDF has no extractable text")

    vectors = await asyncio.to_thread(
        embedder.embed_passages, [chunk["text"] for chunk in chunks]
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
    return len(points)
