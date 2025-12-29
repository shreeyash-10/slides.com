import { NextResponse } from "next/server";
import { getDeck, getSlide } from "@/lib/deckStore";

type Params = {
  params: Promise<{ deckId: string; n: string }>;
};

export async function GET(_req: Request, { params }: Params) {
  const { deckId, n } = await params;
  const slideNumber = Number(n);
  if (Number.isNaN(slideNumber) || slideNumber < 1) {
    return NextResponse.json(
      { error: "Slide index must be a positive number" },
      { status: 400 }
    );
  }

  const backend = process.env.BACKEND_BASE_URL;
  if (backend) {
    const res = await fetch(`${backend}/decks/${deckId}/slide/${slideNumber}`);
    const json = await res.json();
    if (json?.slide?.image && typeof json.slide.image === "string") {
      if (json.slide.image.startsWith("/")) {
        json.slide.image = `${backend}${json.slide.image}`;
      }
    }
    return NextResponse.json(json, { status: res.status });
  }

  const deck = getDeck(deckId);
  if (!deck) {
    return NextResponse.json({ error: "Deck not found" }, { status: 404 });
  }

  const slide = getSlide(deckId, slideNumber);
  if (!slide) {
    return NextResponse.json({ error: "Slide not found" }, { status: 404 });
  }

  return NextResponse.json({
    deckId,
    deckName: deck.name,
    slide,
  });
}
