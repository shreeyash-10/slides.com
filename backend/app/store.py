import uuid
from typing import Dict, Optional

from .credits import estimate_credits
from .models import Deck, DeckConfig, Slide


class DeckStore:
    def __init__(self) -> None:
        self._store: Dict[str, Deck] = {}
        self._seed_demo()

    def _seed_demo(self) -> None:
        demo_config = DeckConfig(
            totalMinutes=12,
            perSlideMinutes=4,
            depth="standard",
            language="en-US",
            llmProvider="groq",
            creditsEstimated=estimate_credits(12, "standard"),
        )
        demo_slides = [
            Slide(
                number=1,
                text="Welcome to the demo deck. Swap this out with extracted text once Textract is wired.",
                image="https://placehold.co/1200x675/10182b/eff2ff?text=Demo+Slide+1",
            ),
            Slide(
                number=2,
                text="Listening window extends when user speaks. LiveKit agent handles turn detection.",
                image="https://placehold.co/1200x675/0f1d2a/eff2ff?text=Demo+Slide+2",
            ),
            Slide(
                number=3,
                text="Groq answer + Murf TTS route back into the room through the agent.",
                image="https://placehold.co/1200x675/0b1524/eff2ff?text=Demo+Slide+3",
            ),
        ]
        self._store["demo-deck"] = Deck(
            id="demo-deck", name="Demo deck", slides=demo_slides, config=demo_config
        )

    def create_deck(
        self,
        name: str,
        slide_count: int,
        config: DeckConfig,
        slides: Optional[list[Slide]] = None,
        deck_id: Optional[str] = None,
        seed_text: str = "Placeholder",
    ) -> Deck:
        deck_id = deck_id or str(uuid.uuid4())
        if slides is None:
            slides = [
                Slide(
                    number=i + 1,
                    text=f"{seed_text} for slide {i + 1}. Replace with extraction pipeline output.",
                    image=f"https://placehold.co/1200x675/0b1221/eff2ff?text=Slide+{i + 1}",
                )
                for i in range(max(slide_count, 1))
            ]
        deck = Deck(id=deck_id, name=name, slides=slides, config=config)
        self._store[deck_id] = deck
        return deck

    def get_deck(self, deck_id: str) -> Optional[Deck]:
        return self._store.get(deck_id)

    def get_slide(self, deck_id: str, number: int) -> Optional[Slide]:
        deck = self._store.get(deck_id)
        if not deck:
            return None
        for slide in deck.slides:
            if slide.number == number:
                return slide
        return None

    def update_slide(self, deck_id: str, number: int, **updates) -> Optional[Slide]:
        slide = self.get_slide(deck_id, number)
        if not slide:
            return None
        for key, value in updates.items():
            if hasattr(slide, key):
                setattr(slide, key, value)
        return slide


deck_store = DeckStore()
