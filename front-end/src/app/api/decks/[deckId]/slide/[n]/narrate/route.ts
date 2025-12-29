import { NextResponse } from "next/server";

type Params = {
  params: Promise<{ deckId: string; n: string }>;
};

export async function POST(_req: Request, { params }: Params) {
  const { deckId, n } = await params;
  const backend = process.env.BACKEND_BASE_URL;

  if (!backend) {
    return NextResponse.json(
      { error: "BACKEND_BASE_URL is not configured" },
      { status: 500 }
    );
  }

  const res = await fetch(`${backend}/decks/${deckId}/slide/${n}/narrate`, {
    method: "POST",
  });
  const json = await res.json();
  if (json?.audioUrl && typeof json.audioUrl === "string") {
    if (json.audioUrl.startsWith("/")) {
      json.audioUrl = `${backend}${json.audioUrl}`;
    }
  }
  return NextResponse.json(json, { status: res.status });
}
