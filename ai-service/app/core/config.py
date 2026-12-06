"""Configuration settings for Python AI Service"""
from functools import lru_cache
from pydantic_settings import BaseSettings
from pydantic import Field
from typing import List, Optional


class Settings(BaseSettings):
    # Environment
    ENVIRONMENT: str = Field(default="development", alias="ENVIRONMENT")

    # API
    API_V1_PREFIX: str = "/api/v1"
    ALLOWED_ORIGINS: List[str] = Field(
        default=["http://localhost:3000", "http://localhost:4000"],
        alias="ALLOWED_ORIGINS"
    )
    ALLOWED_HOSTS: List[str] = Field(
        default=["localhost", "127.0.0.1"],
        alias="ALLOWED_HOSTS"
    )

    # Database (Cloud)
    MONGODB_URI: str = Field(default="", alias="MONGODB_URI")  # MongoDB Atlas
    REDIS_URL: str = Field(default="", alias="REDIS_URL")  # Upstash/Redis Cloud
    QDRANT_URL: str = Field(default="", alias="QDRANT_URL")  # Qdrant Cloud
    QDRANT_API_KEY: str = Field(default="", alias="QDRANT_API_KEY")

    # LLM Providers
    OPENAI_API_KEY: str = Field(default="", alias="OPENAI_API_KEY")
    ANTHROPIC_API_KEY: str = Field(default="", alias="ANTHROPIC_API_KEY")

    # Model Selection (Frontier for reasoning, Fast for routing/verification)
    FRONTIER_MODEL: str = Field(default="claude-3-5-sonnet-20241022", alias="FRONTIER_MODEL")
    FAST_MODEL: str = Field(default="claude-3-5-haiku-20241022", alias="FAST_MODEL")
    EMBEDDING_MODEL: str = Field(
        default="sentence-transformers/all-MiniLM-L6-v2",
        alias="EMBEDDING_MODEL"
    )
    RERANKER_MODEL: str = Field(
        default="cross-encoder/ms-marco-MiniLM-L-6-v2",
        alias="RERANKER_MODEL"
    )
    LLM_TEMPERATURE: float = Field(default=0.1, alias="LLM_TEMPERATURE")

    # Ingestion
    CHUNK_SIZE: int = Field(default=1000, alias="CHUNK_SIZE")
    CHUNK_OVERLAP: int = Field(default=200, alias="CHUNK_OVERLAP")
    MAX_FILE_SIZE: int = Field(default=50 * 1024 * 1024, alias="MAX_FILE_SIZE")  # 50MB

    # Retrieval
    DENSE_TOP_K: int = Field(default=10, alias="DENSE_TOP_K")
    SPARSE_TOP_K: int = Field(default=10, alias="SPARSE_TOP_K")
    RERANK_TOP_K: int = Field(default=5, alias="RERANK_TOP_K")
    HYBRID_ALPHA: float = Field(default=0.5, alias="HYBRID_ALPHA")
    RETRIEVAL_CONFIDENCE_THRESHOLD: float = Field(default=0.65, alias="RETRIEVAL_CONFIDENCE_THRESHOLD")

    # Verification
    VERIFICATION_THRESHOLD: float = Field(default=0.85, alias="VERIFICATION_THRESHOLD")
    CITATION_REQUIRED: bool = Field(default=True, alias="CITATION_REQUIRED")

    # Mastery & PYQ Ranking
    MASTERY_DECAY_RATE: float = Field(default=0.05, alias="MASTERY_DECAY_RATE")
    PREREQUISITE_BOOST_FACTOR: float = Field(default=1.5, alias="PREREQUISITE_BOOST_FACTOR")
    WEAKNESS_THRESHOLD: float = Field(default=0.6, alias="WEAKNESS_THRESHOLD")
    PYQ_ALPHA: float = Field(default=0.3, alias="PYQ_ALPHA")  # Prerequisite boost weight

    # Hybrid Web Layer (95% API / 5% Browser)
    # Fast Path: Tavily + Jina Reader
    TAVILY_API_KEY: str = Field(default="", alias="TAVILY_API_KEY")
    JINA_API_KEY: str = Field(default="", alias="JINA_API_KEY")
    TAVILY_MAX_RESULTS: int = Field(default=5, alias="TAVILY_MAX_RESULTS")
    JINA_TIMEOUT: int = Field(default=10, alias="JINA_TIMEOUT")

    # Deep Path: Playwright + Browserless.io (CDP)
    BROWSERLESS_TOKEN: str = Field(default="", alias="BROWSERLESS_TOKEN")
    BROWSERLESS_WS_URL: str = Field(
        default="wss://chrome.browserless.io",
        alias="BROWSERLESS_WS_URL"
    )
    PLAYWRIGHT_TIMEOUT: int = Field(default=30000, alias="PLAYWRIGHT_TIMEOUT")
    DYNAMIC_SCRAPE_WHITELIST: List[str] = Field(
        default=["leetcode.com", "codeforces.com", "geeksforgeeks.org", "hackerrank.com"],
        alias="DYNAMIC_SCRAPE_WHITELIST"
    )

    # Background Jobs
    WORKER_CONCURRENCY: int = Field(default=4, alias="WORKER_CONCURRENCY")
    JOB_TIMEOUT: int = Field(default=300, alias="JOB_TIMEOUT")

    # Circuit Breaker for LangGraph
    MAX_GRAPH_HOPS: int = Field(default=25, alias="MAX_GRAPH_HOPS")
    GRAPH_RECURSION_LIMIT: int = Field(default=50, alias="GRAPH_RECURSION_LIMIT")

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        case_sensitive = True


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()