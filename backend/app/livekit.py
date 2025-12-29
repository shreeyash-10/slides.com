from datetime import datetime, timedelta, timezone
import jwt
from typing import Optional

from .models import LivekitTokenResponse
from .settings import settings


def mint_token(identity: str, room_name: str, metadata: Optional[dict] = None) -> LivekitTokenResponse:
    """
    Minimal JWT grant builder. LiveKit recommends using their official server SDK,
    but this keeps FastAPI self-contained for now.
    """
    if not settings.livekit_api_key or not settings.livekit_api_secret:
        return LivekitTokenResponse(
            token=None, url=settings.livekit_url, roomName=room_name, identity=identity
        )

    now = datetime.now(tz=timezone.utc)
    expires = now + timedelta(hours=1)

    claims = {
        "sub": identity,
        "iss": settings.livekit_api_key,
        "nbf": int(now.timestamp()),
        "exp": int(expires.timestamp()),
        "video": {
          "room": room_name,
          "roomJoin": True,
          "canPublish": True,
          "canSubscribe": True,
        },
        "metadata": metadata,
    }

    token = jwt.encode(
        claims,
        settings.livekit_api_secret,
        algorithm="HS256",
        headers={"kid": settings.livekit_api_key},
    )

    return LivekitTokenResponse(
        token=token, url=settings.livekit_url, roomName=room_name, identity=identity
    )
