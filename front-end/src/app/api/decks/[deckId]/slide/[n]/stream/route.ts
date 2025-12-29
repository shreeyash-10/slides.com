import { NextResponse } from "next/server";

export const runtime = "nodejs";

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

  const res = await fetch(`${backend}/decks/${deckId}/slide/${n}/stream`, {
    method: "POST",
  });

  if (!res.body) {
    return NextResponse.json(
      { error: "Streaming body unavailable" },
      { status: 502 }
    );
  }

  return new Response(res.body, {
    status: res.status,
    headers: {
      "Content-Type": "audio/pcm",
      "X-Audio-Sample-Rate": res.headers.get("X-Audio-Sample-Rate") ?? "24000",
      "X-Audio-Format": res.headers.get("X-Audio-Format") ?? "PCM",
    },
  });
}
