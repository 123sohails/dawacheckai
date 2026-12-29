import re
import httpx


async def lookup_openfda_rxnorm(raw_name: str) -> dict | None:
    """
    Public trusted drug lookup using NIH RxNorm + openFDA Drug Label API.
    No API key required. Hardcoded HTTPS hosts only.
    """
    cleaned = re.sub(r"\b(\d+\s*(mg|mcg|g|ml|iu|er|xr|sr|dr))\b", "", raw_name, flags=re.I)
    cleaned = re.sub(r"[^a-zA-Z0-9\s\-]", " ", cleaned).strip()[:80]
    if len(cleaned) < 2:
        return None

    async with httpx.AsyncClient(timeout=8.0) as client:
        rxcui = None
        normalized = cleaned
        try:
            rx_res = await client.get(
                "https://rxnav.nlm.nih.gov/REST/rxcui.json",
                params={"name": cleaned, "search": "1"},
            )
            if rx_res.is_success:
                group = rx_res.json().get("idGroup", {})
                ids = group.get("rxnormId", [])
                if ids:
                    rxcui = str(ids[0])
                if group.get("name"):
                    normalized = str(group["name"])
        except Exception:
            pass

        for field in ("generic_name", "brand_name", "substance_name"):
            try:
                fda_res = await client.get(
                    "https://api.fda.gov/drug/label.json",
                    params={"search": f'openfda.{field}:"{cleaned}"', "limit": 1},
                )
                if not fda_res.is_success:
                    continue
                results = fda_res.json().get("results", [])
                if not results:
                    continue
                rec = results[0]
                purpose = (rec.get("purpose") or rec.get("indications_and_usage") or [""])[0]
                warnings = (rec.get("warnings") or rec.get("warnings_and_cautions") or [""])[0]
                return {
                    "found": True,
                    "normalized_name": normalized,
                    "rxcui": rxcui,
                    "source_name": f"openFDA Drug Label & NIH RxNorm (RxCUI {rxcui})" if rxcui else "openFDA Drug Label",
                    "general_use": " ".join(purpose.split())[:380],
                    "warnings": " ".join(warnings.split())[:260],
                }
            except Exception:
                continue
    return None
