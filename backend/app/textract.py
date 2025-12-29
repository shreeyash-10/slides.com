from __future__ import annotations

from typing import Optional
import boto3

from .settings import settings


def _build_textract_client():
    region = settings.aws_region or settings.bedrock_region or "us-east-1"
    session = boto3.Session(
        aws_access_key_id=settings.aws_access_key_id,
        aws_secret_access_key=settings.aws_secret_access_key,
        aws_session_token=settings.aws_session_token,
        region_name=region,
    )
    return session.client("textract", region_name=region)


def extract_text_from_image(image_bytes: bytes) -> str:
    if not settings.aws_access_key_id or not settings.aws_secret_access_key:
        return ""

    client = _build_textract_client()
    response = client.detect_document_text(Document={"Bytes": image_bytes})

    lines = [
        block["Text"]
        for block in response.get("Blocks", [])
        if block.get("BlockType") == "LINE"
    ]
    return "\n".join(lines).strip()


def safe_extract_text(image_bytes: bytes, fallback: Optional[str] = None) -> str:
    try:
        text = extract_text_from_image(image_bytes)
        return text or (fallback or "")
    except Exception:
        return fallback or ""
