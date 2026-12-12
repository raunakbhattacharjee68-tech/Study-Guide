import asyncio
from typing import List

from qdrant_client import AsyncQdrantClient, models

from app.core.config import settings
from app.retrieval.dense import DenseEmbedder
from app.retrieval.reranker import CrossEncoderReranker


class HybridRetriever:
    def __init__(
        self,
        qdrant: AsyncQdrantClient,
        dense: DenseEmbedder,
        reranker: CrossEncoderReranker,
    ):
        self.qdrant = qdrant
        self.dense = dense
        self.reranker = reranker

    async def search(
        self,
        query: str,
        user_id: str,
        course_id: str,
        top_k: int = 5,
        document_types: List[str] | None = None,
    ) -> List[dict]:
        dense_vec = await asyncio.to_thread(self.dense.embed_query, query)

        must_conditions = [
            models.FieldCondition(
                key="user_id", match=models.MatchValue(value=user_id)
            ),
            models.FieldCondition(
                key="course_id", match=models.MatchValue(value=course_id)
            ),
        ]
        if document_types:
            must_conditions.append(
                models.FieldCondition(
                    key="document_type",
                    match=models.MatchAny(any=document_types),
                )
            )

        tenant_filter = models.Filter(must=must_conditions)

        candidate_limit = top_k * 3
        response = await self.qdrant.query_points(
            collection_name=settings.QDRANT_COLLECTION,
            prefetch=[
                models.Prefetch(
                    query=dense_vec,
                    using="dense",
                    filter=tenant_filter,
                    limit=candidate_limit,
                ),
                models.Prefetch(
                    query=models.Document(text=query, model="Qdrant/bm25"),
                    using="sparse",
                    filter=tenant_filter,
                    limit=candidate_limit,
                ),
            ],
            query=models.FusionQuery(fusion=models.Fusion.RRF),
            query_filter=tenant_filter,
            limit=candidate_limit,
            with_payload=True,
        )

        return await self.reranker.rerank(query, response.points, top_k=top_k)
