"""Shared LLM invocation helpers with Groq rate limiting and Gemini fallback."""

import asyncio
from collections import deque
import re
import time
from typing import Any, TypeVar

from langchain_core.messages import BaseMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_groq import ChatGroq
from pydantic import BaseModel
import structlog

from app.core.config import settings

logger = structlog.get_logger()

SchemaT = TypeVar("SchemaT", bound=BaseModel)

_RETRY_AFTER_RE = re.compile(r"try again in\s+([0-9]+(?:\.[0-9]+)?)s", re.IGNORECASE)


def _estimate_tokens(messages: list[BaseMessage]) -> int:
    """Conservatively estimate prompt + completion tokens for TPM pacing."""
    chars = sum(len(str(getattr(m, "content", "") or "")) for m in messages)
    return max(256, (chars // 3) + 512)


def _is_rate_limit_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "429" in msg or "rate_limit" in msg or "rate limit" in msg


def _parse_retry_after(exc: Exception, default: float = 20.0) -> float:
    match = _RETRY_AFTER_RE.search(str(exc))
    if not match:
        return default
    try:
        return max(1.0, min(60.0, float(match.group(1))))
    except ValueError:
        return default


class _GroqRateLimiter:
    """Sliding-window TPM/RPM + concurrency limiter for Groq calls."""

    def __init__(self) -> None:
        self._window: deque[tuple[float, int]] = deque()
        self._cooldown_until: float = 0.0
        self._locks: dict[int, asyncio.Lock] = {}
        self._semaphores: dict[int, asyncio.Semaphore] = {}

    def _get_lock(self) -> asyncio.Lock:
        loop_id = id(asyncio.get_running_loop())
        lock = self._locks.get(loop_id)
        if lock is None:
            lock = asyncio.Lock()
            self._locks[loop_id] = lock
        return lock

    def _get_semaphore(self) -> asyncio.Semaphore:
        loop_id = id(asyncio.get_running_loop())
        sem = self._semaphores.get(loop_id)
        if sem is None:
            sem = asyncio.Semaphore(max(1, settings.GROQ_MAX_CONCURRENT))
            self._semaphores[loop_id] = sem
        return sem

    def _prune(self, now: float) -> None:
        cutoff = now - 60.0
        while self._window and self._window[0][0] <= cutoff:
            self._window.popleft()

    def mark_rate_limited(self, retry_after: float) -> None:
        self._cooldown_until = max(self._cooldown_until, time.monotonic() + retry_after)

    def reset(self) -> None:
        """Clear rate-limiter state (used by tests)."""
        self._window.clear()
        self._cooldown_until = 0.0
        self._locks.clear()
        self._semaphores.clear()

    async def acquire(self, est_tokens: int, *, has_fallback: bool) -> bool:
        """Reserve TPM/RPM capacity. Returns False if caller should use Gemini fallback."""
        tpm_limit = max(1000, settings.GROQ_TPM_LIMIT)
        rpm_limit = max(1, settings.GROQ_RPM_LIMIT)
        max_wait_before_fallback = 2.0

        while True:
            wait_for = 0.0
            async with self._get_lock():
                now = time.monotonic()
                if self._cooldown_until > now:
                    wait_for = self._cooldown_until - now
                else:
                    self._prune(now)
                    used_tokens = sum(t for _, t in self._window)
                    if (used_tokens + est_tokens <= tpm_limit or not self._window) and len(
                        self._window
                    ) < rpm_limit:
                        self._window.append((now, est_tokens))
                        return True

                    # Compute earliest time enough window entries expire
                    needed = (used_tokens + est_tokens) - tpm_limit
                    freed = 0
                    target_ts = self._window[0][0] + 60.0
                    for ts, tok in self._window:
                        freed += tok
                        target_ts = ts + 60.0
                        if freed >= needed and len(self._window) <= rpm_limit:
                            break
                    wait_for = max(0.05, target_ts - now)

            if has_fallback and wait_for > max_wait_before_fallback:
                return False

            await asyncio.sleep(wait_for)


_groq_limiter = _GroqRateLimiter()


async def invoke_structured_lightweight(
    schema: type[SchemaT],
    messages: list[BaseMessage],
    *,
    temperature: float = 0.0,
    fast: bool = False,
    gemini_cls: Any = None,
) -> SchemaT:
    """Invoke a lightweight structured-output LLM call, preferring Groq with Gemini fallback."""
    has_gemini = bool(settings.GEMINI_API_KEY)

    if settings.GROQ_API_KEY:
        model = settings.GROQ_FAST_MODEL if fast else settings.GROQ_MODEL
        est_tokens = _estimate_tokens(messages)
        acquired = await _groq_limiter.acquire(est_tokens, has_fallback=has_gemini)

        if acquired:
            try:
                async with _groq_limiter._get_semaphore():
                    llm = ChatGroq(
                        model=model,
                        api_key=settings.GROQ_API_KEY,
                        temperature=temperature,
                        max_tokens=8192,
                    )
                    structured_llm = llm.with_structured_output(schema)
                    result = await structured_llm.ainvoke(messages)
                    return schema.model_validate(result)
            except Exception as exc:
                if _is_rate_limit_error(exc):
                    _groq_limiter.mark_rate_limited(_parse_retry_after(exc))
                if not has_gemini:
                    raise
                logger.warning(
                    "Groq lightweight call failed, falling back to Gemini",
                    model=model,
                    error=str(exc),
                )
        else:
            logger.info(
                "Groq rate limit budget reached, routing lightweight call to Gemini",
                model=model,
                estimated_tokens=est_tokens,
            )

    if not has_gemini:
        raise RuntimeError("Set GROQ_API_KEY or GEMINI_API_KEY before calling this agent.")

    gemini_factory = gemini_cls or ChatGoogleGenerativeAI
    llm = gemini_factory(
        model=settings.GEMINI_MODEL,
        google_api_key=settings.GEMINI_API_KEY,
        temperature=temperature,
        max_output_tokens=8192,
    )
    structured_llm = llm.with_structured_output(schema, method="json_schema")
    result = await structured_llm.ainvoke(messages)
    return schema.model_validate(result)
