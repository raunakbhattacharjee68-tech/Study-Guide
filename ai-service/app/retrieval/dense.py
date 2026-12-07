"""Dense query and passage embeddings. The model is loaded once in __init__."""

from typing import List


class DenseEmbedder:
    def __init__(self, model_name: str) -> None:
        from sentence_transformers import SentenceTransformer

        self.model = SentenceTransformer(model_name)

    def embed_query(self, query: str) -> List[float]:
        return self.model.encode(query, normalize_embeddings=True).tolist()

    def embed_passages(self, texts: List[str]) -> List[List[float]]:
        if not texts:
            return []
        vectors = self.model.encode(texts, normalize_embeddings=True)
        return [vector.tolist() for vector in vectors]
