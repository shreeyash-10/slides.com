import { NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";

type RequestBody = {
  identity?: string;
  roomName?: string;
  metadata?: string;
};

export async function POST(req: Request) {
  const { LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_URL } = process.env;

  if (!LIVEKIT_API_KEY || !LIVEKIT_API_SECRET || !LIVEKIT_URL) {
    return NextResponse.json(
      { error: "LIVEKIT_API_KEY/LIVEKIT_API_SECRET/LIVEKIT_URL missing" },
      { status: 500 }
    );
  }

  const body = (await req.json()) as RequestBody;
  const identity = body.identity ?? `presenter-${Math.random().toString(36).slice(2, 8)}`;
  const roomName = body.roomName ?? "cactus-room";

  const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity,
    metadata: body.metadata,
  });

  at.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
  });

  const token = await at.toJwt();

  return NextResponse.json({
    token,
    url: LIVEKIT_URL,
    roomName,
    identity,
  });
}
