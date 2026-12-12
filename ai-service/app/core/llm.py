"""Shared LLM invocation helpers with Groq free-tier routing and Gemini fallback."""

from typing import Any, TypeVar

from langchain_core.messages import BaseMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_groq import ChatGroq
from pydantic import BaseModel
import structlog

from app.core.config import settings

logger = structlog.get_logger()

SchemaT = TypeVar("SchemaT", bound=BaseModel)


async def invoke_structured_lightweight(
    schema: type[SchemaT],
    messages: list[BaseMessage],
    *,
    temperature: float = 0.0,
    fast: bool = False,
    gemini_cls: Any = None,
) -> SchemaT:
    """Invoke a lightweight structured-output LLM call, preferring Groq with Gemini fallback."""
    if settings.GROQ_API_KEY:
        model = settings.GROQ_FAST_MODEL if fast else settings.GROQ_MODEL
        try:
            llm = ChatGroq(
                model=model,
                api_key=settings.GROQ_API_KEY,
                temperature=temperature,
            )
            structured_llm = llm.with_structured_output(schema)
            result = await structured_llm.ainvoke(messages)
            return schema.model_validate(result)
        except Exception as exc:
            if not settings.GEMINI_API_KEY:
                raise
            logger.warning(
                "Groq lightweight call failed, falling back to Gemini",
                model=model,
                error=str(exc),
            )

    if not settings.GEMINI_API_KEY:
        raise RuntimeError("Set GROQ_API_KEY or GEMINI_API_KEY before calling this agent.")

    gemini_factory = gemini_cls or ChatGoogleGenerativeAI
    llm = gemini_factory(
        model=settings.GEMINI_MODEL,
        google_api_key=settings.GEMINI_API_KEY,
        temperature=temperature,
    )
    structured_llm = llm.with_structured_output(schema, method="json_schema")
    result = await structured_llm.ainvoke(messages)
    return schema.model_validate(result)
