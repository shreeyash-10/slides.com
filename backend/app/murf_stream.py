from __future__ import annotations

from typing import Iterable
from murf import Murf, MurfRegion

from .settings import settings


def _resolve_region(name: str) -> MurfRegion:
    return getattr(MurfRegion, name, MurfRegion.GLOBAL)


def stream_murf_audio(
    text: str,
    voice_id: str,
    model: str,
    locale: str,
    sample_rate: int,
    output_format: str,
) -> Iterable[bytes]:
    if not settings.murf_api_key:
        raise RuntimeError("MURF_API_KEY is not configured.")

    client = Murf(
        api_key=settings.murf_api_key,
        region=_resolve_region(settings.murf_region),
    )

    return client.text_to_speech.stream(
        text=text,
        voice_id=voice_id,
        model=model,
        multi_native_locale=locale,
        sample_rate=sample_rate,
        format=output_format,
    )
