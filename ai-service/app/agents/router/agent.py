"""Router agent: classifies a student message as a question (Tutor) or claim/explanation (Skeptic)."""

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from app.core.config import settings
from app.schemas.agent import RouterOutput

ROUTER_SYSTEM_PROMPT = """You are a fast Study Room router.
Classify the student's message into one of two routes:
- "tutor": the student is asking a question, requesting a definition/explanation, or asking what the notes say.
- "skeptic": the student is stating an answer, making a factual claim, or explaining their reasoning.
Also extract a concise 2-5 word topic label."""


async def run_router_agent(message: str) -> RouterOutput:
    """Route a Study Room message to 'tutor' or 'skeptic'."""
    if not settings.GEMINI_API_KEY:
        raise RuntimeError("Set GEMINI_API_KEY before calling the router.")

    llm = ChatGoogleGenerativeAI(
        model=settings.GEMINI_MODEL,
        google_api_key=settings.GEMINI_API_KEY,
        temperature=0.0,
    )
    structured_llm = llm.with_structured_output(RouterOutput, method="json_schema")
    return RouterOutput.model_validate(
        await structured_llm.ainvoke(
            [
                SystemMessage(content=ROUTER_SYSTEM_PROMPT),
                HumanMessage(content=message),
            ]
        )
    )
