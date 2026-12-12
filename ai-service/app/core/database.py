"""Database initialization for Python AI Service (Cloud-Ready)"""
import structlog
from qdrant_client import QdrantClient, AsyncQdrantClient
from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.ingestion.indexer import ensure_collection

logger = structlog.get_logger()

# Global clients (initialized on startup)
_qdrant_client: QdrantClient | None = None
_async_qdrant_client: AsyncQdrantClient | None = None
_mongodb_client: AsyncIOMotorClient | None = None


async def init_qdrant() -> QdrantClient | None:
    """Initialize Qdrant clients and ensure the shared QDRANT_COLLECTION exists."""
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

    await ensure_collection(_async_qdrant_client)
    logger.info("Qdrant collection ready", collection=settings.QDRANT_COLLECTION)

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
    await db.masteries.create_index(
        [("userId", 1), ("courseId", 1), ("topicId", 1)], unique=True
    )
    await db.prerequisite_graphs.create_index([("course_id", 1), ("topic_id", 1)])
    await db.quiz_attempts.create_index([("user_id", 1), ("created_at", -1)])
    await db.ingestion_jobs.create_index([("user_id", 1), ("status", 1)])
    await db.web_scrape_jobs.create_index([("user_id", 1), ("status", 1)])

    logger.info("MongoDB Atlas initialized with indexes")
    return _mongodb_client


def get_qdrant_client() -> QdrantClient | None:
    """Get sync Qdrant client instance"""
    return _qdrant_client


def get_async_qdrant_client() -> AsyncQdrantClient | None:
    """Get async Qdrant client instance"""
    return _async_qdrant_client


def get_mongodb_client() -> AsyncIOMotorClient | None:
    """Get MongoDB client instance"""
    return _mongodb_client


async def close_connections():
    """Close all database connections"""
    global _qdrant_client, _async_qdrant_client, _mongodb_client

    if _async_qdrant_client:
        await _async_qdrant_client.close()
    if _qdrant_client:
        _qdrant_client.close()
    if _mongodb_client:
        _mongodb_client.close()
    logger.info("All database connections closed")