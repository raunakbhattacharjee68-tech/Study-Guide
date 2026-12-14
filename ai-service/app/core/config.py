"""Settings for the Tutor Agent service."""
import os
from functools import lru_cache
from typing import List

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    INTERNAL_API_SECRET: str = ""

    API_V1_PREFIX: str = "/api/v1"
    ALLOWED_ORIGINS: List[str] = Field(
        default=["http://localhost:3000", "http://localhost:4000"]
    )
    ALLOWED_HOSTS: List[str] = Field(default=["localhost", "127.0.0.1"])

    MONGODB_URI: str = ""
    QDRANT_URL: str = ""
    QDRANT_API_KEY: str = ""
    QDRANT_COLLECTION: str = Field(
        default="porashona-guide",
        validation_alias=AliasChoices("QDRANT_COLLECTION", "QDRANT_COLLECTION_NAME"),
    )

    OPENAI_API_KEY: str = ""
    ANTHROPIC_API_KEY: str = ""
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    GROQ_FAST_MODEL: str = "llama-3.1-8b-instant"
    GROQ_TPM_LIMIT: int = 7500
    GROQ_RPM_LIMIT: int = 28
    GROQ_MAX_CONCURRENT: int = 2
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    LLM_MODEL: str = "gpt-4o-mini"
    FRONTIER_MODEL: str = "claude-3-5-sonnet-20241022"
    FAST_MODEL: str = "claude-3-5-haiku-20241022"
    LLM_TEMPERATURE: float = 0.1

    EMBEDDING_MODEL: str = "sentence-transformers/all-MiniLM-L6-v2"
    RERANKER_MODEL: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"
    HF_TOKEN: str = ""

    CHUNK_SIZE: int = 1000
    CHUNK_OVERLAP: int = 200
    CHUNK_TOKENS: int = 500
    MAX_FILE_SIZE: int = 50 * 1024 * 1024

    # Gemini PDF transcription (handles scanned, photographed, handwritten pages)
    GEMINI_OCR_MODEL: str = ""  # empty -> falls back to GEMINI_MODEL
    PDF_PAGES_PER_REQUEST: int = 5
    PDF_PARSE_CONCURRENCY: int = 4

    DENSE_TOP_K: int = 10
    SPARSE_TOP_K: int = 10
    RERANK_TOP_K: int = 5
    HYBRID_ALPHA: float = 0.5
    RETRIEVAL_CONFIDENCE_THRESHOLD: float = 0.65
    SYLLABUS_RELEVANCE_THRESHOLD: float = 0.22

    VERIFICATION_THRESHOLD: float = 0.85
    CITATION_REQUIRED: bool = True

    MASTERY_DECAY_RATE: float = 0.05
    PREREQUISITE_BOOST_FACTOR: float = 1.5
    WEAKNESS_THRESHOLD: float = 0.6
    PYQ_ALPHA: float = 0.3

    TAVILY_API_KEY: str = ""
    JINA_API_KEY: str = ""
    TAVILY_MAX_RESULTS: int = 5
    JINA_TIMEOUT: int = 10

    BROWSERLESS_TOKEN: str = ""
    BROWSERLESS_WS_URL: str = "wss://chrome.browserless.io"
    PLAYWRIGHT_TIMEOUT: int = 30000
    DYNAMIC_SCRAPE_WHITELIST: List[str] = Field(
        default=["leetcode.com", "codeforces.com", "geeksforgeeks.org", "hackerrank.com"]
    )

    WORKER_CONCURRENCY: int = 4
    JOB_TIMEOUT: int = 300
    MAX_GRAPH_HOPS: int = 25
    GRAPH_RECURSION_LIMIT: int = 50

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    @property
    def reranker_model_name(self) -> str:
        """Map short names that are not CrossEncoder repos to the spec model."""
        aliases = {
            "msmarco-MiniLM-L-6-v3": "cross-encoder/ms-marco-MiniLM-L-6-v2",
            "ms-marco-MiniLM-L-6-v2": "cross-encoder/ms-marco-MiniLM-L-6-v2",
        }
        return aliases.get(self.RERANKER_MODEL, self.RERANKER_MODEL)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
if settings.HF_TOKEN and "HF_TOKEN" not in os.environ:
    os.environ["HF_TOKEN"] = settings.HF_TOKEN
