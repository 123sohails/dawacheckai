import os
import httpx


async def send_twilio_alert(to_phone: str, message: str, channel: str = "whatsapp") -> dict:
    """
    Optional Twilio SMS / WhatsApp caregiver alert sender.
    Falls back cleanly to simulated DEMO MODE if credentials are unset.
    """
    sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    from_sms = os.getenv("TWILIO_FROM_NUMBER", "").strip()
    from_wa = os.getenv("TWILIO_WHATSAPP_FROM", "").strip()

    if not (sid and token and (from_sms or from_wa)):
        return {
            "delivery_mode": "demo_mode",
            "status": "simulated",
            "detail": f"DEMO MODE — Simulated {channel.upper()} alert to {to_phone}. Set TWILIO_* env vars for live sending.",
        }

    use_wa = channel == "whatsapp" and bool(from_wa)
    from_addr = from_wa if use_wa else (from_sms or from_wa)
    to_addr = f"whatsapp:{to_phone}" if (use_wa and not to_phone.startswith("whatsapp:")) else to_phone

    url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
    async with httpx.AsyncClient(timeout=12.0) as client:
        res = await client.post(
            url,
            auth=(sid, token),
            data={"From": from_addr, "To": to_addr, "Body": message[:1200]},
        )
        if not res.is_success:
            return {"delivery_mode": "live_twilio", "status": "failed", "detail": f"Twilio HTTP {res.status_code}"}
        return {"delivery_mode": "live_twilio", "status": "sent", "provider_ref": res.json().get("sid")}
