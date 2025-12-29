import { randomUUID } from "crypto";
import {
  type DepthLevel,
  type LlmProvider,
  estimateCredits,
} from "./credits";

export type Slide = {
  number: number;
  text: string;
  image?: string;
  script?: string;
  audioUrl?: string;
};

export type DeckConfig = {
  totalMinutes: number;
  perSlideMinutes?: number;
  depth: DepthLevel;
  language: string;
  llmProvider: LlmProvider;
  creditsEstimated: number;
};

export type Deck = {
  id: string;
  name: string;
  slides: Slide[];
  config: DeckConfig;
};

const globalStore = globalThis as unknown as {
  __deckStore?: Map<string, Deck>;
};

export const deckStore: Map<string, Deck> =
  globalStore.__deckStore ?? new Map<string, Deck>();

if (!globalStore.__deckStore) {
  globalStore.__deckStore = deckStore;
}

const demoDeckId = "demo-deck";
if (!deckStore.has(demoDeckId)) {
  const demoConfig: DeckConfig = {
    totalMinutes: 12,
    perSlideMinutes: 4,
    depth: "standard",
    language: "en-US",
    llmProvider: "groq",
    creditsEstimated: estimateCredits(12, "standard"),
  };
  deckStore.set(demoDeckId, {
    id: demoDeckId,
    name: "Demo deck",
    config: demoConfig,
    slides: [
      {
        number: 1,
        text: "Welcome to the demo deck. Replace this with extracted text once Textract/STT wiring is ready.",
        image: "https://placehold.co/1200x675/10182b/eff2ff?text=Demo+Slide+1",
      },
      {
        number: 2,
        text: "Q&A window extends when the mic hears you. LiveKit handles the turn detection.",
        image: "https://placehold.co/1200x675/10212b/eff2ff?text=Demo+Slide+2",
      },
      {
        number: 3,
        text: "Groq answers + Murf TTS routes back into the room via the agent.",
        image: "https://placehold.co/1200x675/0f1d2a/eff2ff?text=Demo+Slide+3",
      },
    ],
  });
}

export function createDeck(
  name: string,
  slideCount: number,
  config: Omit<DeckConfig, "creditsEstimated">,
  textSeed = "Placeholder extracted text"
): Deck {
  const id = randomUUID();
  const slides: Slide[] = Array.from({ length: slideCount }).map((_, idx) => ({
    number: idx + 1,
    text: `${textSeed} for slide ${idx + 1}. Replace with Textract/Deepgram pipeline.`,
    image: `https://placehold.co/1200x675/0b1221/eff2ff?text=Slide+${idx + 1}`,
  }));

  const deck: Deck = {
    id,
    name,
    slides,
    config: {
      ...config,
      creditsEstimated: estimateCredits(config.totalMinutes, config.depth),
    },
  };

  deckStore.set(id, deck);
  return deck;
}

export function getDeck(deckId: string): Deck | undefined {
  return deckStore.get(deckId);
}

export function getSlide(deckId: string, slideNumber: number): Slide | null {
  const deck = deckStore.get(deckId);
  if (!deck) return null;

  const slide = deck.slides.find((s) => s.number === slideNumber);
  return slide ?? null;
}
