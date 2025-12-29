from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.staticfiles import StaticFiles
from typing import Optional
from pathlib import Path
import uuid
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from .credits import estimate_credits
from .models import (
    Deck,
    DeckConfig,
    Slide,
    LivekitTokenRequest,
    LivekitTokenResponse,
    StartPresentRequest,
    StartPresentResponse,
    UploadResponse,
)
from .store import deck_store
from .livekit import mint_token
from .agent import start_agent_job
from .settings import settings
from .render import (
    get_pdf_page_count,
    normalize_to_pdf,
    render_pdf_page_to_image,
    save_upload,
)
from .textract import safe_extract_text
from .llm import generate_script
from .murf import generate_murf_audio
from .murf_stream import stream_murf_audio

app = FastAPI(title="Cactus Slides backend", version="0.1.0")
storage_root = Path(settings.storage_dir).resolve()
storage_root.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=str(storage_root)), name="static")
CHARS_PER_MINUTE = 700

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def root():
    return {
        "status": "ok",
        "livekitUrl": settings.livekit_url,
        "demoDeck": "/decks/demo-deck",
    }


@app.post("/upload", response_model=UploadResponse)
async def upload_deck(
    file: UploadFile = File(...),
    slideCount: int = Form(5),
    totalMinutes: int = Form(10),
    perSlideMinutes: Optional[float] = Form(None),
    depth: str = Form("standard"),
    language: str = Form("en-US"),
    llmProvider: str = Form("groq"),
) -> UploadResponse:
    resolved_total = max(1, int(totalMinutes))
    if perSlideMinutes and perSlideMinutes > 0:
        resolved_total = max(1, int(round(perSlideMinutes * slideCount)))

    config = DeckConfig(
        totalMinutes=resolved_total,
        perSlideMinutes=perSlideMinutes if perSlideMinutes else None,
        depth=depth,
        language=language,
        llmProvider=llmProvider,
        creditsEstimated=estimate_credits(resolved_total, depth),
    )
    deck_id = str(uuid.uuid4())
    file_bytes = await file.read()

    deck_dir = storage_root / deck_id
    upload_dir = deck_dir / "uploads"
    slides_dir = deck_dir / "slides"

    slide_total = max(1, slideCount)
    slides: list[Slide] = []

    try:
        saved_path = save_upload(file.filename, file_bytes, upload_dir)
        pdf_path = normalize_to_pdf(saved_path, upload_dir)
        source_pdf_path = deck_dir / "source.pdf"
        if pdf_path != source_pdf_path:
            source_pdf_path.parent.mkdir(parents=True, exist_ok=True)
            pdf_path.replace(source_pdf_path)
        pdf_path = source_pdf_path

        slide_total = max(1, get_pdf_page_count(pdf_path))
        first_image_path = render_pdf_page_to_image(pdf_path, slides_dir, 1)
        first_image_bytes = first_image_path.read_bytes()
        first_text = safe_extract_text(
            first_image_bytes,
            fallback="Extracted text placeholder for slide 1.",
        )
        slides.append(
            Slide(
                number=1,
                text=first_text,
                image=f"/static/{deck_id}/slides/{first_image_path.name}",
            )
        )
        for index in range(2, slide_total + 1):
            slides.append(
                Slide(
                    number=index,
                    text=f"Slide {index} queued for extraction.",
                    image=None,
                )
            )
    except Exception:
        slides = [
            Slide(
                number=index,
                text=f"Slide {index} queued for extraction.",
                image=None,
            )
            for index in range(1, slide_total + 1)
        ]

    deck = deck_store.create_deck(
        name=file.filename,
        slide_count=max(slide_total, len(slides)),
        config=config,
        slides=slides if slides else None,
        deck_id=deck_id,
    )
    return UploadResponse(
        deckId=deck.id, slideCount=len(deck.slides), name=deck.name, config=deck.config
    )


@app.get("/decks/{deck_id}", response_model=Deck)
async def get_deck(deck_id: str):
    deck = deck_store.get_deck(deck_id)
    if not deck:
        raise HTTPException(status_code=404, detail="Deck not found")
    return deck


@app.get("/decks/{deck_id}/slide/{number}")
async def get_slide(deck_id: str, number: int):
    slide = deck_store.get_slide(deck_id, number)
    if not slide:
        raise HTTPException(status_code=404, detail="Slide not found")
    if not slide.image:
        pdf_path = storage_root / deck_id / "source.pdf"
        slides_dir = storage_root / deck_id / "slides"
        if pdf_path.exists():
            try:
                image_path = render_pdf_page_to_image(pdf_path, slides_dir, number)
                image_bytes = image_path.read_bytes()
                extracted_text = safe_extract_text(
                    image_bytes,
                    fallback=f"Extracted text placeholder for slide {number}.",
                )
                updated = deck_store.update_slide(
                    deck_id,
                    number,
                    image=f"/static/{deck_id}/slides/{image_path.name}",
                    text=extracted_text,
                )
                if updated:
                    slide = updated
            except Exception:
                pass
    return {"deckId": deck_id, "slide": slide}


@app.post("/decks/{deck_id}/slide/{number}/narrate")
async def narrate_slide(deck_id: str, number: int):
    deck = deck_store.get_deck(deck_id)
    if not deck:
        raise HTTPException(status_code=404, detail="Deck not found")

    slide = deck_store.get_slide(deck_id, number)
    if not slide:
        raise HTTPException(status_code=404, detail="Slide not found")

    if slide.audioUrl and slide.script:
        return {
            "deckId": deck_id,
            "slideNumber": number,
            "script": slide.script,
            "audioUrl": slide.audioUrl,
            "language": deck.config.language,
        }

    if slide.script and not settings.murf_api_key:
        return {
            "deckId": deck_id,
            "slideNumber": number,
            "script": slide.script,
            "audioUrl": None,
            "language": deck.config.language,
        }

    per_slide_minutes = deck.config.perSlideMinutes or (
        deck.config.totalMinutes / max(1, len(deck.slides))
    )
    max_chars = max(200, int(per_slide_minutes * CHARS_PER_MINUTE))

    script = generate_script(
        slide.text,
        deck.config.depth,
        deck.config.language,
        max_chars,
        deck.config.llmProvider,
    )
    voice_id = settings.murf_voice_id or "Matthew"
    audio_url = generate_murf_audio(
        script,
        voice_id=voice_id,
        language=deck.config.language,
    )

    deck_store.update_slide(
        deck_id,
        number,
        script=script,
        audioUrl=audio_url,
    )

    return {
        "deckId": deck_id,
        "slideNumber": number,
        "script": script,
        "audioUrl": audio_url,
        "language": deck.config.language,
    }


@app.post("/decks/{deck_id}/slide/{number}/stream")
async def stream_slide(deck_id: str, number: int):
    deck = deck_store.get_deck(deck_id)
    if not deck:
        raise HTTPException(status_code=404, detail="Deck not found")

    slide = deck_store.get_slide(deck_id, number)
    if not slide:
        raise HTTPException(status_code=404, detail="Slide not found")

    per_slide_minutes = deck.config.perSlideMinutes or (
        deck.config.totalMinutes / max(1, len(deck.slides))
    )
    max_chars = max(200, int(per_slide_minutes * CHARS_PER_MINUTE))

    script = slide.script or generate_script(
        slide.text,
        deck.config.depth,
        deck.config.language,
        max_chars,
        deck.config.llmProvider,
    )

    deck_store.update_slide(deck_id, number, script=script)

    voice_id = settings.murf_voice_id or "Matthew"
    model = settings.murf_model or "FALCON"
    locale = settings.murf_multi_native_locale or deck.config.language
    sample_rate = settings.murf_stream_sample_rate
    output_format = settings.murf_stream_format

    try:
        audio_stream = stream_murf_audio(
            text=script,
            voice_id=voice_id,
            model=model,
            locale=locale,
            sample_rate=sample_rate,
            output_format=output_format,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    return StreamingResponse(
        audio_stream,
        media_type="audio/pcm",
        headers={
            "X-Audio-Sample-Rate": str(sample_rate),
            "X-Audio-Format": output_format,
        },
    )


@app.post("/livekit/token", response_model=LivekitTokenResponse)
async def livekit_token(request: LivekitTokenRequest) -> LivekitTokenResponse:
    identity = request.identity or "agent"
    room_name = request.roomName or "cactus-room"
    return mint_token(identity=identity, room_name=room_name, metadata=request.metadata)


@app.post("/present/start", response_model=StartPresentResponse)
async def start_present(request: StartPresentRequest) -> StartPresentResponse:
    room_name = request.roomName or f"deck-{request.deckId}"
    deck = deck_store.get_deck(request.deckId)
    llm_provider = deck.config.llmProvider if deck else None
    language = deck.config.language if deck else None
    credits_estimated = deck.config.creditsEstimated if deck else None

    agent = start_agent_job(
        deck_id=request.deckId,
        room_name=room_name,
        llm_provider=llm_provider,
        language=language,
    )

    return StartPresentResponse(
        deckId=request.deckId,
        roomName=room_name,
        agentStatus=agent["status"],
        llmProvider=agent.get("llmProvider"),
        language=agent.get("language"),
        creditsEstimated=credits_estimated,
    )
