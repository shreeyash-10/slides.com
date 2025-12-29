from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    storage_dir: str = "storage"

    livekit_api_key: Optional[str] = None
    livekit_api_secret: Optional[str] = None
    livekit_url: Optional[str] = None

    deepgram_api_key: Optional[str] = None
    groq_api_key: Optional[str] = None
    groq_model: str = "oss-120b"
    murf_api_key: Optional[str] = None
    murf_api_url: str = "https://api.murf.ai/v1/speech/generate"
    murf_voice_id: Optional[str] = "Matthew"
    murf_model: str = "FALCON"
    murf_multi_native_locale: Optional[str] = None
    murf_audio_format: str = "mp3"
    murf_region: str = "GLOBAL"
    murf_stream_sample_rate: int = 24000
    murf_stream_format: str = "PCM"

    system_prompt_path: str = "prompts/system.md"
    bedrock_region: Optional[str] = None
    bedrock_model_id: Optional[str] = None
    aws_access_key_id: Optional[str] = None
    aws_secret_access_key: Optional[str] = None
    aws_session_token: Optional[str] = None
    aws_region: Optional[str] = None

    agent_webhook_url: Optional[str] = None


settings = Settings()
