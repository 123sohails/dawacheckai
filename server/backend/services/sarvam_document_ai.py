import asyncio
from pathlib import Path
import httpx
from config import SARVAM_API_KEY, SARVAM_BASE_URL, SARVAM_DOC_MODEL, is_sarvam_configured


async def parse_prescription_document(file_path: Path | None, file_name: str, mime_type: str, language: str = "en-IN") -> dict:
    """
    Official Sarvam Document AI async job workflow:
      1. POST /doc-ai/v1/job/parse
      2. GET  /doc-ai/v1/job/{job_id}/status
      3. GET  /doc-ai/v1/job/{job_id}/results
    Falls back explicitly to DEMO MODE when SARVAM_API_KEY is not configured.
    """
    if not is_sarvam_configured() or file_path is None or not file_path.exists():
        return {
            "mode": "demo_mode",
            "raw_text": (
                "DEMO MODE — Synthetic Greenleaf Clinic Prescription\n"
                "1. LISINOPRIL 10 MG TABLETS | Take one tablet by mouth daily.\n"
                "2. ATORVASTATIN 20 MG TABLETS | Take one tablet by mouth daily at bedtime.\n"
                "3. METFORMIN 500 MG ER TABLETS | Take one tablet by mouth twice daily with meals."
            ),
            "note": "DEMO MODE — Set SARVAM_API_KEY in .env to run live Sarvam Document AI extraction.",
        }

    headers = {"api-subscription-key": SARVAM_API_KEY}
    async with httpx.AsyncClient(timeout=25.0) as client:
        with file_path.open("rb") as fh:
            files = {"file": (file_name, fh, mime_type)}
            data = {"language": language, "output_format": "md", "model": SARVAM_DOC_MODEL}
            start_res = await client.post(f"{SARVAM_BASE_URL}/doc-ai/v1/job/parse", headers=headers, files=files, data=data)
            start_res.raise_for_status()
            start_json = start_res.json()

        job_id = start_json.get("job_id") or start_json.get("id")
        if not job_id:
            raise RuntimeError("Sarvam Document AI did not return a job_id.")

        status = "queued"
        for _ in range(20):
            await asyncio.sleep(1.5)
            status_res = await client.get(f"{SARVAM_BASE_URL}/doc-ai/v1/job/{job_id}/status", headers=headers)
            if status_res.is_success:
                body = status_res.json()
                status = str(body.get("status") or body.get("state") or "").lower()
                if status in {"completed", "done", "succeeded", "failed", "error"}:
                    break

        if status not in {"completed", "done", "succeeded"}:
            raise RuntimeError(f"Document AI job ended with status: {status}")

        results_res = await client.get(f"{SARVAM_BASE_URL}/doc-ai/v1/job/{job_id}/results", headers=headers)
        results_res.raise_for_status()
        results_json = results_res.json()
        raw_text = (
            results_json.get("markdown")
            or results_json.get("text")
            or results_json.get("content")
            or "\n".join(
                str(block.get("text", "")).strip()
                for doc in results_json.get("documents", [])
                for page in doc.get("pages", [])
                for block in page.get("blocks", [])
                if str(block.get("layout_tag") or block.get("block_type") or block.get("type") or "").lower()
                not in {"image", "figure", "logo"}
                and str(block.get("text", "")).strip()
            )
        )
        return {
            "mode": "live_sarvam",
            "raw_text": raw_text,
            "note": f"Extracted via Sarvam Document AI ({SARVAM_DOC_MODEL}). Human verification required.",
        }
