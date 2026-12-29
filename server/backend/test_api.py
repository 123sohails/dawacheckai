from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["ok"] is True


def test_voice_demo_fallback():
    res = client.post("/api/voice/generate", json={"text": "Time for medicine.", "language": "en"})
    assert res.status_code == 200
    data = res.json()
    assert data["mode"] in {"demo_browser_tts", "live_sarvam"}
