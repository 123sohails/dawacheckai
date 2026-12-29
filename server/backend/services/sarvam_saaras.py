import httpx
from config import SARVAM_API_KEY, SARVAM_BASE_URL, SARVAM_STT_MODEL, is_sarvam_configured


async def transcribe_voice_input(audio_bytes: bytes, file_name: str, mime_type: str, language_code: str = "en-IN") -> dict:
    """
    Calls official Sarvam Saaras Speech-to-Text API (POST /speech-to-text).
    """
    if not is_sarvam_configured():
        return {
            "mode": "demo_mode",
            "transcript": "",
            "note": "DEMO MODE — Set SARVAM_API_KEY in .env to enable Sarvam Saaras speech recognition.",
        }

    headers = {"api-subscription-key": SARVAM_API_KEY}
    files = {"file": (file_name, audio_bytes, mime_type)}
    data = {"model": SARVAM_STT_MODEL, "mode": "transcribe", "language_code": language_code}

    async with httpx.AsyncClient(timeout=20.0) as client:
        res = await client.post(f"{SARVAM_BASE_URL}/speech-to-text", headers=headers, files=files, data=data)
        res.raise_for_status()
        return {
            "mode": "live_sarvam",
            "transcript": str(res.json().get("transcript", "")).strip(),
            "note": f"Transcribed with Sarvam Saaras ({SARVAM_STT_MODEL}).",
        }
