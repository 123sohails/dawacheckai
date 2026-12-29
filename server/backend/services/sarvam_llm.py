import json
import httpx
from config import SARVAM_API_KEY, SARVAM_BASE_URL, SARVAM_LLM_MODEL, is_sarvam_configured


async def explain_medicine_simple(medicine_name: str, reference_facts: dict, language_label: str = "English") -> dict:
    """
    Calls official Sarvam Chat Completions API (POST /v2/chat/completions) using sarvam-105b,
    strictly grounded in trusted reference facts to avoid hallucinated medical claims.
    """
    if not is_sarvam_configured():
        return {
            "mode": "demo_mode",
            "general_use": reference_facts.get("general_use", "Verified reference unavailable."),
            "simple_explanation": reference_facts.get(
                "simple_explanation",
                "Please ask your doctor or pharmacist for details about this medicine.",
            ),
            "important_info": reference_facts.get("important_info", []),
        }

    headers = {
        "api-subscription-key": SARVAM_API_KEY,
        "Content-Type": "application/json",
    }
    payload = {
        "model": SARVAM_LLM_MODEL,
        "temperature": 0.2,
        "max_tokens": 700,
        "messages": [
            {
                "role": "system",
                "content": (
                    "Explain medicine reference facts simply for elderly users. "
                    "Never diagnose, never invent uses, and never advise changing or stopping medication. "
                    "Return strict JSON only."
                ),
            },
            {
                "role": "user",
                "content": (
                    f"Language: {language_label}\n"
                    f"Medicine: {medicine_name}\n"
                    f"Reference facts: {json.dumps(reference_facts)}\n"
                    'Return JSON: {"general_use": str, "simple_explanation": str, "important_info": [str]}'
                ),
            },
        ],
    }
    async with httpx.AsyncClient(timeout=18.0) as client:
        res = await client.post(f"{SARVAM_BASE_URL}/v2/chat/completions", headers=headers, json=payload)
        res.raise_for_status()
        content = res.json()["choices"][0]["message"]["content"].strip()
        cleaned = content.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
        parsed = json.loads(cleaned)
        parsed["mode"] = "live_sarvam"
        return parsed
