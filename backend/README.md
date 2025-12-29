# Cactus Slides — FastAPI service

Lightweight FastAPI scaffold that mirrors the Next.js API routes and gives you a place to run the LiveKit agent workflow.

## Install & run

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

## Env vars

Create a `.env` file (FastAPI auto-loads via `pydantic-settings`):

```
LIVEKIT_API_KEY=lk_api_key
LIVEKIT_API_SECRET=lk_api_secret
LIVEKIT_URL=https://your-livekit-host
DEEPGRAM_API_KEY=dg_key
GROQ_API_KEY=groq_key
GROQ_MODEL=oss-120b
MURF_API_KEY=murf_key
MURF_API_URL=https://api.murf.ai/v1/speech/generate
MURF_VOICE_ID=
MURF_MODEL=FALCON
MURF_MULTI_NATIVE_LOCALE=en-US
MURF_REGION=GLOBAL
MURF_STREAM_SAMPLE_RATE=24000
MURF_STREAM_FORMAT=PCM
SYSTEM_PROMPT_PATH=prompts/system.md
STORAGE_DIR=storage
BEDROCK_REGION=us-east-1
BEDROCK_MODEL_ID=anthropic.claude-3-5-sonnet-20240620-v1:0
AWS_ACCESS_KEY_ID=aws_key
AWS_SECRET_ACCESS_KEY=aws_secret
AWS_SESSION_TOKEN=aws_session_token
AWS_REGION=us-east-1
```

## Endpoints

- `POST /upload` — accepts `file` (PDF/PPTX) + `slideCount` and renders each slide to PNG, then runs Textract for text. PPTX conversion uses `soffice` (LibreOffice).
- `POST /upload` also accepts `totalMinutes`, `perSlideMinutes`, `depth`, `language`, and `llmProvider` (Groq vs Bedrock) to compute credits.
- `GET /decks/{deck_id}` — deck metadata.
- `GET /decks/{deck_id}/slide/{n}` — slide payload (image + extracted text placeholder).
- `POST /decks/{deck_id}/slide/{n}/narrate` — generates narration script + Murf audio URL (cached per slide).
- `POST /decks/{deck_id}/slide/{n}/stream` — streams Murf PCM audio for real-time playback in the browser (24kHz mono).
- `POST /livekit/token` — minimal JWT builder; replace with official LiveKit server SDK when ready.
- `POST /present/start` — returns room name + queued agent status. Wire this to your agent worker trigger.

The deck store is in-memory; swap with a database or storage service for persistence.

## Murf streaming test (local playback)

Install the SDK + PyAudio (requires PortAudio), then run:

```bash
pip install murf pyaudio
python scripts/murf_stream_test.py
```
