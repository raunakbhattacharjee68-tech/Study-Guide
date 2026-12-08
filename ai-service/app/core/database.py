"""Database initialization for Python AI Service (Cloud-Ready)"""
import structlog
from qdrant_client import QdrantClient, AsyncQdrantClient
from qdrant_client.models import Distance, VectorParams, SparseVectorParams, SparseIndexParams
from motor.motor_asyncio import AsyncIOMotorClient
import redis.asyncio as redis

from app.core.config import settings

logger = structlog.get_logger()

# Global clients (initialized on startup)
_qdrant_client: QdrantClient | None = None
_async_qdrant_client: AsyncQdrantClient | None = None
_mongodb_client: AsyncIOMotorClient | None = None
_redis_client: redis.Redis | None = None


async def init_qdrant() -> QdrantClient | None:
    """Initialize Qdrant Cloud client and create collections with dense + sparse vectors"""
    global _qdrant_client, _async_qdrant_client

    if not settings.QDRANT_URL:
        logger.warning("QDRANT_URL not configured, skipping Qdrant initialization")
        return None

    _qdrant_client = QdrantClient(
        url=settings.QDRANT_URL,
        api_key=settings.QDRANT_API_KEY if settings.QDRANT_API_KEY else None,
    )
    _async_qdrant_client = AsyncQdrantClient(
        url=settings.QDRANT_URL,
        api_key=settings.QDRANT_API_KEY if settings.QDRANT_API_KEY else None,
    )

    # Collections with dense + sparse (BM25) vectors for hybrid search
    collections = {
        "documents": {
            "dense": VectorParams(size=384, distance=Distance.COSINE),
            "sparse": SparseVectorParams(index=SparseIndexParams(on_disk=False)),
        },
        "pyqs": {
            "dense": VectorParams(size=384, distance=Distance.COSINE),
            "sparse": SparseVectorParams(index=SparseIndexParams(on_disk=False)),
        },
        "notes": {
            "dense": VectorParams(size=384, distance=Distance.COSINE),
            "sparse": SparseVectorParams(index=SparseIndexParams(on_disk=False)),
        },
        "formulas": {
            "dense": VectorParams(size=384, distance=Distance.COSINE),
            "sparse": SparseVectorParams(index=SparseIndexParams(on_disk=False)),
        },
    }

    for name, vectors_config in collections.items():
        try:
            _qdrant_client.get_collection(name)
            logger.info(f"Qdrant collection '{name}' already exists")
        except Exception:
            _qdrant_client.create_collection(
                collection_name=name,
                vectors_config=vectors_config["dense"],
                sparse_vectors_config={"bm25": vectors_config["sparse"]},
            )
            logger.info(f"Created Qdrant collection '{name}' with dense + sparse vectors")

    return _qdrant_client


async def init_mongodb() -> AsyncIOMotorClient | None:
    """Initialize MongoDB Atlas connection"""
    global _mongodb_client

    if not settings.MONGODB_URI:
        logger.warning("MONGODB_URI not configured, skipping MongoDB initialization")
        return None

    _mongodb_client = AsyncIOMotorClient(
        settings.MONGODB_URI,
        maxPoolSize=10,
        serverSelectionTimeoutMS=5000,
    )
    db = _mongodb_client.get_database()

    # Create indexes
    await db.users.create_index("email", unique=True)
    await db.mastery.create_index([("user_id", 1), ("topic_id", 1)], unique=True)
    await db.prerequisite_graphs.create_index([("course_id", 1), ("topic_id", 1)])
    await db.quiz_attempts.create_index([("user_id", 1), ("created_at", -1)])
    await db.ingestion_jobs.create_index([("user_id", 1), ("status", 1)])
    await db.web_scrape_jobs.create_index([("user_id", 1), ("status", 1)])

    logger.info("MongoDB Atlas initialized with indexes")
    return _mongodb_client


async def init_redis() -> redis.Redis | None:
    """Initialize Redis/Upstash connection (optional)"""
    global _redis_client

    if not settings.REDIS_URL:
        logger.warning("REDIS_URL not configured, skipping Redis initialization")
        return None

    try:
        _redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)
        if _redis_client is not None:
            await _redis_client.ping()
        logger.info("Redis/Upstash connected")
        return _redis_client
    except Exception as e:
        logger.warning(f"Redis connection failed (continuing without cache): {e}")
        return None


def get_qdrant_client() -> QdrantClient | None:
    """Get sync Qdrant client instance"""
    return _qdrant_client


def get_async_qdrant_client() -> AsyncQdrantClient | None:
    """Get async Qdrant client instance"""
    return _async_qdrant_client


def get_mongodb_client() -> AsyncIOMotorClient | None:
    """Get MongoDB client instance"""
    return _mongodb_client


def get_redis_client() -> redis.Redis | None:
    """Get Redis client instance"""
    return _redis_client


async def close_connections():
    """Close all database connections"""
    global _qdrant_client, _async_qdrant_client, _mongodb_client, _redis_client

    if _async_qdrant_client:
        await _async_qdrant_client.close()
    if _qdrant_client:
        _qdrant_client.close()
    if _mongodb_client:
        _mongodb_client.close()
    if _redis_client:
        await _redis_client.close()
    logger.info("All database connections closed")