from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.core.config import settings
from app.core.database import (
    close_connections,
    get_async_qdrant_client,
    init_mongodb,
    init_qdrant,
)
from app.core.web_clients import close_web_clients, init_web_clients
from app.retrieval.dense import DenseEmbedder
from app.retrieval.hybrid import HybridRetriever
from app.retrieval.reranker import CrossEncoderReranker


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_qdrant()
    await init_mongodb()
    await init_web_clients()

    qdrant_client = get_async_qdrant_client()
    try:
        dense_embedder = DenseEmbedder(settings.EMBEDDING_MODEL)
        reranker = CrossEncoderReranker(settings.reranker_model_name)

        app.state.qdrant = qdrant_client
        app.state.retriever = (
            HybridRetriever(qdrant_client, dense_embedder, reranker)
            if qdrant_client is not None
            else None
        )

        yield
    finally:
        await close_connections()
        await close_web_clients()
