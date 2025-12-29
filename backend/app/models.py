from typing import List, Optional
from pydantic import BaseModel, Field


class Slide(BaseModel):
    number: int
    text: str
    image: Optional[str] = None
    script: Optional[str] = None
    audioUrl: Optional[str] = None


class DeckConfig(BaseModel):
    totalMinutes: int
    perSlideMinutes: Optional[float] = None
    depth: str
    language: str
    llmProvider: str
    creditsEstimated: int


class Deck(BaseModel):
    id: str
    name: str
    slides: List[Slide]
    config: DeckConfig


class UploadResponse(BaseModel):
    deckId: str = Field(..., alias="deckId")
    slideCount: int
    name: str
    config: DeckConfig


class StartPresentRequest(BaseModel):
    deckId: str
    roomName: Optional[str] = None
    userId: Optional[str] = None


class StartPresentResponse(BaseModel):
    deckId: str
    roomName: str
    agentStatus: str
    llmProvider: Optional[str] = None
    language: Optional[str] = None
    creditsEstimated: Optional[int] = None


class LivekitTokenRequest(BaseModel):
    identity: Optional[str] = None
    roomName: Optional[str] = None
    metadata: Optional[dict] = None


class LivekitTokenResponse(BaseModel):
    token: Optional[str]
    url: Optional[str]
    roomName: str
    identity: str
