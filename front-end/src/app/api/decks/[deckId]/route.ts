import { NextResponse } from "next/server";
import { getDeck } from "@/lib/deckStore";

type Params = {
  params: Promise<{ deckId: string }>;
};

export async function GET(_req: Request, { params }: Params) {
  const { deckId } = await params;
  const backend = process.env.BACKEND_BASE_URL;

  if (backend) {
    const res = await fetch(`${backend}/decks/${deckId}`);
    const json = await res.json();
    return NextResponse.json(json, { status: res.status });
  }
  const deck = getDeck(deckId);
  if (!deck) {
    return NextResponse.json({ error: "Deck not found" }, { status: 404 });
  }

  return NextResponse.json({
    deckId: deck.id,
    name: deck.name,
    slideCount: deck.slides.length,
    config: deck.config,
  });
}
