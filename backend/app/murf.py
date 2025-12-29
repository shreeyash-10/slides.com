from __future__ import annotations

from typing import Optional
import httpx

from .settings import settings


def generate_murf_audio(
    text: str,
    voice_id: str,
    language: str,
    output_format: str = "mp3",
) -> Optional[str]:
    if not settings.murf_api_key:
        return None

    resolved_voice = voice_id or settings.murf_voice_id or "Matthew"
    resolved_format = output_format or settings.murf_audio_format
    resolved_model = settings.murf_model or "FALCON"
    resolved_locale = settings.murf_multi_native_locale or language

    payload = {
        "text": text,
        "voiceId": resolved_voice,
        "format": resolved_format.upper(),
        "model": resolved_model,
        "multiNativeLocale": resolved_locale,
        "language": language,
    }

    headers = {
        "api-key": settings.murf_api_key,
        "Content-Type": "application/json",
    }

    try:
        response = httpx.post(
            settings.murf_api_url,
            json=payload,
            headers=headers,
            timeout=30,
        )
        response.raise_for_status()
        data = response.json()
        return data.get("audioUrl") or data.get("audio_url")
    except Exception:
        return None
