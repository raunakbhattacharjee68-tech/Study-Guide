from typing import Any

from langchain_core.messages import HumanMessage
import pytest

import app.core.llm as llm_mod
from app.core.config import settings
from app.schemas.agent import RouterOutput


@pytest.fixture(autouse=True)
def _reset_groq_limiter() -> None:
    llm_mod._groq_limiter.reset()


@pytest.mark.asyncio
async def test_lightweight_call_prefers_groq_when_configured(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[dict[str, Any]] = []

    class _FakeStructured:
        async def ainvoke(self, messages: Any) -> dict[str, Any]:
            return {"route": "tutor", "topic": "Graph Algorithms"}

    class _FakeGroq:
        def __init__(self, **kwargs: Any) -> None:
            calls.append(kwargs)

        def with_structured_output(self, schema: Any) -> _FakeStructured:
            return _FakeStructured()

    monkeypatch.setattr(settings, "GROQ_API_KEY", "gsk_test")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    monkeypatch.setattr(llm_mod, "ChatGroq", _FakeGroq)

    res = await llm_mod.invoke_structured_lightweight(
        RouterOutput,
        [HumanMessage(content="Explain Dijkstra's algorithm")],
        fast=True,
    )
    assert res.route == "tutor"
    assert res.topic == "Graph Algorithms"
    assert calls[0]["model"] == settings.GROQ_FAST_MODEL


@pytest.fixture(autouse=True)
def _reset_groq_limiter() -> None:
    llm_mod._groq_limiter.reset()


@pytest.mark.asyncio
async def test_lightweight_call_falls_back_to_gemini_on_groq_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class _FailingStructured:
        async def ainvoke(self, messages: Any) -> dict[str, Any]:
            raise RuntimeError("429 rate limit")

    class _FailingGroq:
        def __init__(self, **kwargs: Any) -> None:
            pass

        def with_structured_output(self, schema: Any) -> _FailingStructured:
            return _FailingStructured()

    class _FallbackStructured:
        async def ainvoke(self, messages: Any) -> dict[str, Any]:
            return {"route": "skeptic", "topic": "Bellman Ford"}

    class _FakeGemini:
        def __init__(self, **kwargs: Any) -> None:
            pass

        def with_structured_output(self, schema: Any, method: str) -> _FallbackStructured:
            assert method == "json_schema"
            return _FallbackStructured()

    monkeypatch.setattr(settings, "GROQ_API_KEY", "gsk_test")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "gemini_test")
    monkeypatch.setattr(llm_mod, "ChatGroq", _FailingGroq)

    res = await llm_mod.invoke_structured_lightweight(
        RouterOutput,
        [HumanMessage(content="Bellman Ford handles negative cycles.")],
        fast=False,
        gemini_cls=_FakeGemini,
    )
    assert res.route == "skeptic"
    assert res.topic == "Bellman Ford"


@pytest.mark.asyncio
async def test_rate_limit_cooldown_routes_subsequent_calls_to_gemini(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    groq_calls = 0
    gemini_calls = 0

    class _RateLimitStructured:
        async def ainvoke(self, messages: Any) -> dict[str, Any]:
            raise RuntimeError("Error code: 429 - rate_limit_exceeded. Please try again in 15.0s")

    class _RateLimitGroq:
        def __init__(self, **kwargs: Any) -> None:
            nonlocal groq_calls
            groq_calls += 1

        def with_structured_output(self, schema: Any) -> _RateLimitStructured:
            return _RateLimitStructured()

    class _FallbackStructured:
        async def ainvoke(self, messages: Any) -> dict[str, Any]:
            return {"route": "tutor", "topic": "Dynamic Programming"}

    class _FakeGemini:
        def __init__(self, **kwargs: Any) -> None:
            nonlocal gemini_calls
            gemini_calls += 1

        def with_structured_output(self, schema: Any, method: str) -> _FallbackStructured:
            return _FallbackStructured()

    monkeypatch.setattr(settings, "GROQ_API_KEY", "gsk_test")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "gemini_test")
    monkeypatch.setattr(llm_mod, "ChatGroq", _RateLimitGroq)

    res1 = await llm_mod.invoke_structured_lightweight(
        RouterOutput,
        [HumanMessage(content="Explain DP")],
        gemini_cls=_FakeGemini,
    )
    res2 = await llm_mod.invoke_structured_lightweight(
        RouterOutput,
        [HumanMessage(content="Explain memoization")],
        gemini_cls=_FakeGemini,
    )

    assert res1.route == "tutor"
    assert res2.route == "tutor"
    assert groq_calls == 1
    assert gemini_calls == 2
