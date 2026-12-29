import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

SARVAM_API_KEY: str = os.getenv("SARVAM_API_KEY", "").strip()
SARVAM_BASE_URL: str = os.getenv("SARVAM_BASE_URL", "https://api.sarvam.ai").rstrip("/")
SARVAM_DOC_MODEL: str = os.getenv("SARVAM_DOC_MODEL", "sarvam-vision-v1")
SARVAM_LLM_MODEL: str = os.getenv("SARVAM_LLM_MODEL", "sarvam-105b")
SARVAM_TTS_MODEL: str = os.getenv("SARVAM_TTS_MODEL", "bulbul:v3")
SARVAM_STT_MODEL: str = os.getenv("SARVAM_STT_MODEL", "saaras:v4")

DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./dawacheck.db")
UPLOAD_DIR: Path = Path(os.getenv("UPLOAD_DIR", "./uploads")).resolve()
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def is_sarvam_configured() -> bool:
    return bool(SARVAM_API_KEY and len(SARVAM_API_KEY) > 8 and not SARVAM_API_KEY.startswith("MY_"))
