import { NextResponse } from "next/server";
import { RoomServiceClient } from "livekit-server-sdk";

type RequestBody = {
  deckId?: string;
  roomName?: string;
};

export async function POST(req: Request) {
  const {
    LIVEKIT_API_KEY,
    LIVEKIT_API_SECRET,
    LIVEKIT_URL,
    LIVEKIT_DISABLED,
  } = process.env;
  const body = (await req.json()) as RequestBody;

  if (!body.deckId) {
    return NextResponse.json({ error: "deckId is required" }, { status: 400 });
  }

  const roomName = body.roomName ?? `deck-${body.deckId}`;

  const livekitDisabled =
    LIVEKIT_DISABLED === "1" ||
    !LIVEKIT_URL ||
    LIVEKIT_URL.includes("your-livekit-host");

  let roomResponse: unknown = null;
  if (!livekitDisabled && LIVEKIT_API_KEY && LIVEKIT_API_SECRET && LIVEKIT_URL) {
    try {
      const client = new RoomServiceClient(
        LIVEKIT_URL,
        LIVEKIT_API_KEY,
        LIVEKIT_API_SECRET
      );

      roomResponse = await client.createRoom({
        name: roomName,
        emptyTimeout: 300,
        maxParticipants: 10,
      });
    } catch (error) {
      console.warn("[api/present/start] room creation skipped", error);
    }
  }

  return NextResponse.json({
    deckId: body.deckId,
    roomName,
    room: roomResponse,
    agent: {
      status: livekitDisabled ? "disabled" : "queued",
      message: livekitDisabled
        ? "LiveKit is disabled for now. Using Murf-only narration."
        : "Agent worker not wired yet. Add backend URL to trigger.",
    },
  });
}
