"""Hybrid Web Layer: Tavily + Jina Reader (Fast Path) + Browserless Playwright (Deep Path)"""
import structlog
from typing import Optional, List, Dict, Any
from urllib.parse import urlparse
import httpx
from playwright.async_api import async_playwright, Browser, BrowserContext, Playwright

from app.core.config import settings

logger = structlog.get_logger()

# Global clients
_tavily_client: Optional[httpx.AsyncClient] = None
_jina_client: Optional[httpx.AsyncClient] = None
_playwright: Optional[Playwright] = None
_browser: Optional[Browser] = None
_browser_context: Optional[BrowserContext] = None


async def init_web_clients():
    """Initialize web clients for hybrid research layer"""
    global _tavily_client, _jina_client, _browser, _browser_context

    # Fast Path: Tavily Search API
    if settings.TAVILY_API_KEY:
        _tavily_client = httpx.AsyncClient(
            base_url="https://api.tavily.com",
            headers={"Authorization": f"Bearer {settings.TAVILY_API_KEY}"},
            timeout=30.0,
        )
        logger.info("Tavily client initialized")

    # Fast Path: Jina Reader API
    if settings.JINA_API_KEY:
        _jina_client = httpx.AsyncClient(
            base_url="https://r.jina.ai",
            headers={"Authorization": f"Bearer {settings.JINA_API_KEY}"},
            timeout=settings.JINA_TIMEOUT,
        )
        logger.info("Jina Reader client initialized")

    # Deep Path: Browserless Playwright (lazy init on first use)
    if settings.BROWSERLESS_TOKEN:
        logger.info("Browserless token configured (lazy initialization)")


async def close_web_clients():
    """Close all web clients"""
    global _tavily_client, _jina_client, _playwright, _browser, _browser_context

    if _tavily_client:
        await _tavily_client.aclose()
        _tavily_client = None
    if _jina_client:
        await _jina_client.aclose()
        _jina_client = None
    if _browser_context:
        await _browser_context.close()
        _browser_context = None
    if _browser:
        await _browser.close()
        _browser = None
    if _playwright:
        await _playwright.stop()
        _playwright = None

    logger.info("Web clients closed")


# ===================== FAST PATH: Tavily Search =====================

async def tavily_search(
    query: str,
    max_results: int = 5,
    search_depth: str = "advanced",
    include_domains: Optional[List[str]] = None,
) -> List[Dict[str, Any]]:
    """
    Search using Tavily API - returns clean, ranked results with snippets.
    Used by Verifier and Researcher for fast fact-checking.
    """
    if not _tavily_client:
        raise RuntimeError("Tavily not configured. Set TAVILY_API_KEY.")

    payload = {
        "query": query,
        "max_results": max_results,
        "search_depth": search_depth,
        "include_answer": True,
        "include_raw_content": False,
    }
    if include_domains:
        payload["include_domains"] = include_domains

    response = await _tavily_client.post("/search", json=payload)
    response.raise_for_status()
    data = response.json()

    results = data.get("results", [])
    if results and data.get("answer") is not None:
        results[0].setdefault("answer", data.get("answer"))
    return results


async def tavily_qna_search(query: str) -> Dict[str, Any]:
    """Tavily Q&A search for direct answers with citations."""
    if not _tavily_client:
        raise RuntimeError("Tavily not configured. Set TAVILY_API_KEY.")

    response = await _tavily_client.post("/qna/search", json={"query": query})
    response.raise_for_status()
    return response.json()


# ===================== FAST PATH: Jina Reader =====================

async def jina_read(url: str) -> str:
    """
    Extract clean Markdown from any URL using Jina Reader API.
    Handles PDFs, articles, documentation - returns readable text.
    """
    if not _jina_client:
        raise RuntimeError("Jina Reader not configured. Set JINA_API_KEY.")

    # Jina Reader: GET https://r.jina.ai/http://<URL>
    response = await _jina_client.get(f"/{url}")
    response.raise_for_status()
    return response.text


async def jina_summarize(url: str) -> Dict[str, Any]:
    """Get summary + key points from URL via Jina."""
    if not _jina_client:
        raise RuntimeError("Jina Reader not configured. Set JINA_API_KEY.")

    response = await _jina_client.post("/summarize", json={"url": url})
    response.raise_for_status()
    return response.json()


# ===================== DEEP PATH: Browserless Playwright =====================

async def get_browser_context() -> BrowserContext:
    """Lazy-initialize browser context via Browserless CDP."""
    global _playwright, _browser, _browser_context

    if _browser_context:
        return _browser_context

    if not settings.BROWSERLESS_TOKEN:
        raise RuntimeError("Browserless not configured. Set BROWSERLESS_TOKEN.")

    cdp_url = f"{settings.BROWSERLESS_WS_URL}?token={settings.BROWSERLESS_TOKEN}"

    _playwright = await async_playwright().start()
    _browser = await _playwright.chromium.connect_over_cdp(cdp_url)
    _browser_context = await _browser.new_context(
        viewport={"width": 1280, "height": 720},
        user_agent="Mozilla/5.0 (compatible; StudyGuide-AI/1.0; +https://studyguide.ai/bot)",
    )

    logger.info("Browserless Playwright context initialized")
    return _browser_context


async def scrape_dynamic_page(
    url: str,
    wait_for_selector: Optional[str] = None,
    wait_for_timeout: int = 5000,
    extract_script: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Scrape a dynamic JS-heavy page via Browserless CDP.
    Used by Quizmaster for interactive practice portals (5% of cases).
    """
    # Check whitelist using parsed hostname to prevent URL substring bypasses
    hostname = (urlparse(url).hostname or "").lower()
    allowed = any(
        hostname == domain.lower() or hostname.endswith(f".{domain.lower()}")
        for domain in settings.DYNAMIC_SCRAPE_WHITELIST
    )
    if not allowed:
        raise ValueError(f"Domain not in whitelist for dynamic scraping: {url}")

    context = await get_browser_context()
    page = await context.new_page()

    try:
        await page.goto(url, wait_until="networkidle", timeout=settings.PLAYWRIGHT_TIMEOUT)

        if wait_for_selector:
            await page.wait_for_selector(wait_for_selector, timeout=wait_for_timeout)
        else:
            await page.wait_for_timeout(wait_for_timeout)

        if extract_script:
            result = await page.evaluate(extract_script)
        else:
            result = {
                "html": await page.content(),
                "text": await page.inner_text("body"),
                "url": page.url,
            }

        return {"success": True, "data": result}

    except Exception as e:
        logger.error(f"Dynamic scrape failed for {url}: {e}")
        return {"success": False, "error": str(e)}

    finally:
        await page.close()


# ===================== UNIFIED INTERFACE =====================

async def web_fact_check(claim: str, sources: Optional[List[str]] = None) -> Dict[str, Any]:
    """
    Unified fact-checking: Tavily search + Jina read for verification.
    Used by Verifier node in LangGraph.
    """
    results = await tavily_search(claim, max_results=settings.TAVILY_MAX_RESULTS)

    verified_sources = []
    for result in results:
        url = result.get("url")
        if not url:
            continue

        # Read full content via Jina for citation verification
        try:
            content = await jina_read(url)
            verified_sources.append({
                "url": url,
                "title": result.get("title"),
                "snippet": result.get("content"),
                "full_content": content[:5000],  # Truncate for token limits
                "score": result.get("score", 0),
            })
        except Exception as e:
            logger.warning(f"Jina read failed for {url}: {e}")
            verified_sources.append({
                "url": url,
                "title": result.get("title"),
                "snippet": result.get("content"),
                "error": str(e),
            })

    return {
        "claim": claim,
        "sources": verified_sources,
        "answer": results[0].get("answer") if results else None,
    }


async def web_research_topic(topic: str, syllabus_context: str = "") -> Dict[str, Any]:
    """
    Deep research for missing syllabus topics.
    Used by Researcher node when retrieval confidence < threshold.
    """
    query = f"{topic} {syllabus_context}".strip()
    results = await tavily_search(
        query,
        max_results=settings.TAVILY_MAX_RESULTS,
        search_depth="advanced",
    )

    detailed_sources = []
    for result in results[:3]:  # Top 3 for deep reading
        url = result.get("url")
        if not url:
            continue
        try:
            content = await jina_read(url)
            detailed_sources.append({
                "url": url,
                "title": result.get("title"),
                "content": content,
                "relevance": result.get("score", 0),
            })
        except Exception as e:
            logger.warning(f"Deep read failed for {url}: {e}")

    return {
        "topic": topic,
        "summary": results[0].get("answer") if results else "",
        "sources": detailed_sources,
    }


def get_tavily_client() -> Optional[httpx.AsyncClient]:
    return _tavily_client


def get_jina_client() -> Optional[httpx.AsyncClient]:
    return _jina_client