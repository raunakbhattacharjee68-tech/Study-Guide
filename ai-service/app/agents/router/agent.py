"""Router agent: classifies a student message as a question (Tutor) or claim/explanation (Skeptic)."""

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from app.core.llm import invoke_structured_lightweight
from app.schemas.agent import RouterOutput

ROUTER_SYSTEM_PROMPT = """You are a fast Study Room router.
Classify the student's message into one of two routes:
- "tutor": the student is asking a question, requesting a definition/explanation, or asking what the notes say.
- "skeptic": the student is stating an answer, making a factual claim, or explaining their reasoning.
Also extract a concise 2-5 word topic label."""


async def run_router_agent(message: str) -> RouterOutput:
    """Route a Study Room message to 'tutor' or 'skeptic'."""
    return await invoke_structured_lightweight(
        RouterOutput,
        [
            SystemMessage(content=ROUTER_SYSTEM_PROMPT),
            HumanMessage(content=message),
        ],
        temperature=0.0,
        fast=True,
        gemini_cls=ChatGoogleGenerativeAI,
    )
