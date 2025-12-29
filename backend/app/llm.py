from __future__ import annotations

import json
from typing import Optional
from pathlib import Path

import boto3
import httpx

from .settings import settings


BASE_DIR = Path(__file__).resolve().parent.parent


def _load_system_prompt() -> str:
    prompt_path = Path(settings.system_prompt_path)
    if not prompt_path.is_absolute():
        prompt_path = BASE_DIR / prompt_path
    if not prompt_path.exists():
        return ""
    try:
        return prompt_path.read_text(encoding="utf-8").strip()
    except Exception:
        return ""


def _build_prompt(text: str, depth: str, language: str, max_chars: int) -> str:
    system_prompt = _load_system_prompt()
    instructions = (
        f"You are a presentation narrator. Explain the slide content below in {language}.\n"
        f"Depth: {depth}. Keep it under {max_chars} characters.\n\n"
        f"Slide content:\n{text}\n"
    )
    if system_prompt:
        return f"{system_prompt}\n\n{instructions}"
    return instructions


def _call_groq(prompt: str, max_chars: int) -> Optional[str]:
    if not settings.groq_api_key:
        return None

    headers = {
        "Authorization": f"Bearer {settings.groq_api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": settings.groq_model,
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": min(512, max_chars // 4 + 32),
        "temperature": 0.4,
    }
    try:
        response = httpx.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers=headers,
            json=payload,
            timeout=30,
        )
        response.raise_for_status()
        data = response.json()
        return data["choices"][0]["message"]["content"].strip()
    except Exception:
        return None


def _call_bedrock(prompt: str, max_chars: int) -> Optional[str]:
    if not settings.bedrock_model_id:
        return None

    region = settings.bedrock_region or settings.aws_region or "us-east-1"
    session = boto3.Session(
        aws_access_key_id=settings.aws_access_key_id,
        aws_secret_access_key=settings.aws_secret_access_key,
        aws_session_token=settings.aws_session_token,
        region_name=region,
    )
    client = session.client("bedrock-runtime", region_name=region)

    body = {
        "anthropic_version": "bedrock-2023-05-31",
        "max_tokens": min(512, max_chars // 4 + 32),
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0.4,
    }
    try:
        response = client.invoke_model(
            modelId=settings.bedrock_model_id,
            body=json.dumps(body),
        )
        payload = json.loads(response["body"].read())
        return payload["content"][0]["text"].strip()
    except Exception:
        return None


def generate_script(
    text: str,
    depth: str,
    language: str,
    max_chars: int,
    provider: str,
) -> str:
    prompt = _build_prompt(text, depth, language, max_chars)

    output = None
    if provider == "bedrock":
        output = _call_bedrock(prompt, max_chars)
    else:
        output = _call_groq(prompt, max_chars)

    if not output:
        output = text.strip()

    if max_chars and len(output) > max_chars:
        return output[: max_chars - 3].rstrip() + "..."
    return output
