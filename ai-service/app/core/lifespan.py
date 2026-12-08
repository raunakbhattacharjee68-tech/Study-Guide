from contextlib import asynccontextmanager

from fastapi import FastAPI
from qdrant_client import AsyncQdrantClient

from app.core.config import settings
from app.core.database import (
    close_connections,
    init_mongodb,
    init_qdrant,
    init_redis,
)
from app.core.web_clients import close_web_clients, init_web_clients
from app.retrieval.dense import DenseEmbedder
from app.retrieval.hybrid import HybridRetriever
from app.retrieval.reranker import CrossEncoderReranker


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_qdrant()
    await init_mongodb()
    await init_redis()
    await init_web_clients()

    qdrant_client = AsyncQdrantClient(
        url=settings.QDRANT_URL,
        api_key=settings.QDRANT_API_KEY or None,
    )
    try:
        dense_embedder = DenseEmbedder(settings.EMBEDDING_MODEL)
        reranker = CrossEncoderReranker(settings.reranker_model_name)

        app.state.qdrant = qdrant_client
        app.state.retriever = HybridRetriever(qdrant_client, dense_embedder, reranker)

        yield
    finally:
        await qdrant_client.close()
        await close_connections()
        await close_web_clients()
