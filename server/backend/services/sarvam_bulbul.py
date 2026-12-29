import httpx
from config import SARVAM_API_KEY, SARVAM_BASE_URL, SARVAM_TTS_MODEL, is_sarvam_configured


async def synthesize_reminder_voice(text: str, target_language_code: str = "en-IN", speaker: str = "priya") -> dict:
    """
    Calls official Sarvam Bulbul Text-to-Speech API (POST /text-to-speech).
    Returns base64 WAV audio or explicit DEMO MODE fallback instruction for browser speech synthesis.
    """
    if not is_sarvam_configured():
        return {
            "mode": "demo_browser_tts",
            "model": "browser-speech-synthesis",
            "language_code": target_language_code,
            "audio_base64": None,
            "mime_type": None,
            "note": "DEMO MODE — Set SARVAM_API_KEY in .env to generate Sarvam Bulbul voice audio.",
        }

    headers = {
        "api-subscription-key": SARVAM_API_KEY,
        "Content-Type": "application/json",
    }
    payload = {
        "text": text[:2400],
        "target_language_code": target_language_code,
        "speaker": speaker,
        "model": SARVAM_TTS_MODEL,
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        res = await client.post(f"{SARVAM_BASE_URL}/text-to-speech", headers=headers, json=payload)
        res.raise_for_status()
        audios = res.json().get("audios", [])
        if not audios:
            raise RuntimeError("Sarvam Bulbul returned an empty audio array.")
        return {
            "mode": "live_sarvam",
            "model": SARVAM_TTS_MODEL,
            "language_code": target_language_code,
            "audio_base64": audios[0],
            "mime_type": "audio/wav",
            "note": f"Generated with Sarvam Bulbul ({SARVAM_TTS_MODEL}).",
        }
