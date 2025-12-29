from typing import Dict, Optional


def start_agent_job(
    deck_id: str,
    room_name: str,
    llm_provider: Optional[str] = None,
    language: Optional[str] = None,
) -> Dict[str, str]:
    """
    Placeholder for the LiveKit Agent worker bootstrap.
    Wire this into a background worker (Fly.io/Render) that:
    - joins the LiveKit room
    - enables turn detection
    - streams audio to Deepgram
    - routes LLM calls to Groq or AWS Bedrock based on llm_provider
    - sends answer -> Murf TTS back into the room
    """
    return {
        "status": "queued",
        "deckId": deck_id,
        "roomName": room_name,
        "llmProvider": llm_provider or "groq",
        "language": language or "en-US",
        "message": "Attach your agent worker trigger here.",
    }
