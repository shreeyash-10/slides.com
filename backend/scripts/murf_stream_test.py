import os
import pyaudio
from murf import Murf, MurfRegion

SAMPLE_RATE = 24000
CHANNELS = 1
FORMAT = pyaudio.paInt16


def play_streaming_audio():
    api_key = os.getenv("MURF_API_KEY")
    voice_id = os.getenv("MURF_VOICE_ID", "Matthew")
    model = os.getenv("MURF_MODEL", "FALCON")
    locale = os.getenv("MURF_MULTI_NATIVE_LOCALE", "en-US")
    region = os.getenv("MURF_REGION", "GLOBAL")

    client = Murf(
        api_key=api_key,
        region=getattr(MurfRegion, region, MurfRegion.GLOBAL),
    )

    audio_stream = client.text_to_speech.stream(
        text="Hi, How are you doing today?",
        voice_id=voice_id,
        model=model,
        multi_native_locale=locale,
        sample_rate=SAMPLE_RATE,
        format="PCM",
    )

    pa = pyaudio.PyAudio()
    stream = pa.open(format=FORMAT, channels=CHANNELS, rate=SAMPLE_RATE, output=True)
    try:
        print("Starting audio playback...")
        for chunk in audio_stream:
            if chunk:
                stream.write(chunk)
    except Exception as exc:
        print(f"Error during streaming: {exc}")
    finally:
        stream.stop_stream()
        stream.close()
        pa.terminate()
        print("Audio streaming and playback complete!")


if __name__ == "__main__":
    play_streaming_audio()
