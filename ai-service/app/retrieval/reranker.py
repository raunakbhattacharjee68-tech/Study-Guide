import asyncio
from typing import List
from sentence_transformers import CrossEncoder


class CrossEncoderReranker:
    def __init__(self, model_name: str):
        self.model = CrossEncoder(model_name)

    async def rerank(self, query: str, points: list, top_k: int = 5) -> List[dict]:
        if not points:
            return []

        pairs = [(query, pt.payload.get("text", "")) for pt in points]
        scores = await asyncio.to_thread(lambda: self.model.predict(pairs).tolist())

        ranked = sorted(zip(points, scores), key=lambda x: x[1], reverse=True)[:top_k]
        return [
            {
                "document_id": pt.payload["document_id"],
                "page_number": pt.payload["page_number"],
                "section": pt.payload.get("section", "General"),
                "text": pt.payload["text"],
                "rerank_score": float(score),
            }
            for pt, score in ranked
        ]