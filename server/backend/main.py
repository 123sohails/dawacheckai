import json
import re
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from config import UPLOAD_DIR, is_sarvam_configured
from database import Base, engine, get_db
from models import DoseLog, MedicationSchedule, Medicine, Prescription, User
from schemas import (
    AssistantAskSchema,
    ConfirmDoseSchema,
    CreateReminderSchema,
    MedicineUpdateSchema,
    ProfileUpdateSchema,
    VerifyPrescriptionSchema,
    VoiceGenerateSchema,
)
from services.sarvam_bulbul import synthesize_reminder_voice
from services.sarvam_document_ai import parse_prescription_document
from services.sarvam_saaras import transcribe_voice_input

Base.metadata.create_all(bind=engine)

app = FastAPI(title="DawaCheck API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

ALLOWED_MIME = {"image/jpeg": ".jpg", "image/png": ".png", "application/pdf": ".pdf"}
LANG_BCP47 = {
    "en": "en-IN",
    "hi": "hi-IN",
    "te": "te-IN",
    "ta": "ta-IN",
    "kn": "kn-IN",
    "ml": "ml-IN",
    "mr": "mr-IN",
    "bn": "bn-IN",
}
SAFETY_REFUSAL_PATTERN = re.compile(
    r"\b(stop\s+taking|quit\s+taking|skip\s+(?:my|a)\s+dose|double\s+(?:my|the)\s+dose|change\s+(?:my|the)\s+dose|increase\s+(?:my|the)\s+dose|decrease\s+(?:my|the)\s+dose|diagnos|overdose)\b|बंद\s*कर|खुराक\s*(?:बदल|बढ़ा|घटा)|ఆపేయ|ఆపాల|మోతాదు\s*మార్చ",
    re.IGNORECASE,
)
DEMO_USER_ID = "user-demo-primary"


def ensure_demo_user(db: Session) -> User:
    user = db.get(User, DEMO_USER_ID)
    if not user:
        user = User(id=DEMO_USER_ID, name="Lakshmi & Ramesh", preferred_language="en", is_demo=True)
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


@app.get("/api/health")
def health():
    return {"ok": True, "service": "dawacheck-fastapi", "sarvam_mode": "live" if is_sarvam_configured() else "demo"}


@app.post("/api/prescriptions/upload", status_code=201)
async def upload_prescription(file: UploadFile = File(...), db: Session = Depends(get_db)):
    user = ensure_demo_user(db)
    if file.content_type not in ALLOWED_MIME:
        raise HTTPException(status_code=400, detail="Only JPG, PNG, or PDF files are allowed.")

    content = await file.read()
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File size exceeds 10 MB limit.")

    ext = ALLOWED_MIME[file.content_type]
    stored_name = f"{uuid.uuid4().hex}{ext}"
    dest = (UPLOAD_DIR / stored_name).resolve()
    if not str(dest).startswith(str(UPLOAD_DIR) + "/"):
        raise HTTPException(status_code=400, detail="Invalid file destination.")

    dest.write_bytes(content)

    rx = Prescription(
        id=f"rx-{uuid.uuid4().hex[:12]}",
        user_id=user.id,
        title=Path(file.filename or "prescription").name[:120],
        file_name=Path(file.filename or "prescription").name[:120],
        stored_path=stored_name,
        mime_type=file.content_type,
        is_demo=not is_sarvam_configured(),
        status="uploaded",
    )
    db.add(rx)
    db.commit()
    db.refresh(rx)
    return {"id": rx.id, "title": rx.title, "status": rx.status}


@app.post("/api/prescriptions/{rx_id}/extract")
async def extract_prescription(rx_id: str, db: Session = Depends(get_db)):
    rx = db.get(Prescription, rx_id)
    if not rx:
        raise HTTPException(status_code=404, detail="Prescription not found.")

    file_path = (UPLOAD_DIR / Path(rx.stored_path).name).resolve() if rx.stored_path else None
    result = await parse_prescription_document(file_path, rx.file_name, rx.mime_type)
    rx.status = "extracted"
    rx.extraction_mode = result["mode"]
    rx.extraction_note = result["note"]
    rx.raw_text = result["raw_text"]
    db.commit()
    return {"id": rx.id, "status": rx.status, "mode": rx.extraction_mode, "note": rx.extraction_note, "raw_text": rx.raw_text}


@app.put("/api/prescriptions/{rx_id}/medicines/{med_id}")
def update_medicine(rx_id: str, med_id: str, payload: MedicineUpdateSchema, db: Session = Depends(get_db)):
    med = db.query(Medicine).filter(Medicine.id == med_id, Medicine.prescription_id == rx_id).first()
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found.")
    med.name = payload.name
    med.strength = payload.strength
    med.dosage = payload.dosage
    med.frequency = payload.frequency
    med.timing = payload.timing
    med.duration = payload.duration
    med.instructions = payload.instructions
    med.suggested_times = json.dumps(payload.suggested_times)
    med.needs_review = not bool(payload.dosage.strip() and payload.frequency.strip())
    db.commit()
    return {"id": med.id, "needs_review": med.needs_review}


@app.post("/api/prescriptions/{rx_id}/verify")
def verify_prescription(rx_id: str, _payload: VerifyPrescriptionSchema, db: Session = Depends(get_db)):
    rx = db.get(Prescription, rx_id)
    if not rx:
        raise HTTPException(status_code=404, detail="Prescription not found.")
    if not rx.medicines:
        raise HTTPException(status_code=400, detail="Add at least one medicine before verifying.")

    for med in rx.medicines:
        if not med.dosage.strip() or not med.frequency.strip():
            raise HTTPException(
                status_code=400,
                detail=f"Missing dosage or frequency for {med.name}. DawaCheck never guesses missing instructions.",
            )
        med.is_verified = True
        med.needs_review = False

    rx.status = "verified"
    rx.verified_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": rx.id, "status": rx.status, "verified_at": rx.verified_at.isoformat()}


@app.post("/api/reminders", status_code=201)
def create_reminders(payload: CreateReminderSchema, db: Session = Depends(get_db)):
    user = ensure_demo_user(db)
    med = db.get(Medicine, payload.medicine_id)
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found.")
    if not med.is_verified or med.prescription.status != "verified":
        raise HTTPException(status_code=400, detail="Reminders require a verified prescription first.")

    created = []
    for t in payload.times:
        sched = MedicationSchedule(
            id=f"sched-{uuid.uuid4().hex[:12]}",
            user_id=user.id,
            medicine_id=med.id,
            prescription_id=med.prescription_id,
            time_of_day=t,
            meal_context=payload.meal_context or med.timing,
            dosage_label=f"{med.dosage} · {med.strength}".strip(" ·"),
        )
        db.add(sched)
        created.append(sched.id)
    db.commit()
    return {"created_ids": created}


@app.post("/api/doses/confirm")
def confirm_dose(payload: ConfirmDoseSchema, db: Session = Depends(get_db)):
    user = ensure_demo_user(db)
    sched = db.get(MedicationSchedule, payload.schedule_id)
    if not sched:
        raise HTTPException(status_code=404, detail="Reminder schedule not found.")

    log_date = payload.log_date or date.today().isoformat()
    existing = (
        db.query(DoseLog)
        .filter(DoseLog.schedule_id == sched.id, DoseLog.log_date == log_date)
        .first()
    )
    if existing:
        existing.status = payload.status
        existing.note = payload.note
        existing.confirmed_via = payload.confirmed_via
        existing.confirmed_at = datetime.now(timezone.utc)
    else:
        db.add(
            DoseLog(
                id=uuid.uuid4().hex,
                schedule_id=sched.id,
                user_id=user.id,
                log_date=log_date,
                status=payload.status,
                note=payload.note,
                confirmed_via=payload.confirmed_via,
            )
        )
    db.commit()
    return {"ok": True, "log_date": log_date, "status": payload.status}


@app.post("/api/voice/generate")
async def voice_generate(payload: VoiceGenerateSchema):
    return await synthesize_reminder_voice(payload.text, LANG_BCP47[payload.language])


@app.post("/api/voice/transcribe")
async def voice_transcribe(file: UploadFile = File(...), language: str = Form("en")):
    audio_bytes = await file.read()
    return await transcribe_voice_input(
        audio_bytes,
        file.filename or "audio.webm",
        file.content_type or "audio/webm",
        LANG_BCP47.get(language, "en-IN"),
    )


@app.put("/api/user/profile")
def update_profile(payload: ProfileUpdateSchema, db: Session = Depends(get_db)):
    user = ensure_demo_user(db)
    user.name = payload.name.strip()
    if payload.preferred_language:
        user.preferred_language = payload.preferred_language
    db.commit()
    db.refresh(user)
    return {
        "ok": True,
        "user": {
            "id": user.id,
            "name": user.name,
            "preferredLanguage": user.preferred_language,
            "isDemo": user.is_demo,
        },
    }


@app.post("/api/assistant/ask")
def assistant_ask(payload: AssistantAskSchema):
    q = payload.question.strip()
    if SAFETY_REFUSAL_PATTERN.search(q):
        messages = {
            "hi": "मैं दवा रोकने, छोड़ने या खुराक बदलने की सलाह नहीं दे सकता। कृपया कोई भी बदलाव करने से पहले अपने डॉक्टर या फार्मासिस्ट से सलाह लें।",
            "te": "మందు ఆపడం, మానేయడం లేదా మోతాదు మార్చడం గురించి నేను సలహా ఇవ్వలేను. దయచేసి ఏ మార్పు చేసే ముందు మీ వైద్యుడు లేదా ఫార్మసిస్ట్‌ను సంప్రదించండి.",
            "en": "I cannot advise stopping, skipping, or changing the dose of a medicine, or provide a diagnosis. Please consult your doctor or pharmacist before making any changes.",
        }
        return {
            "mode": "safety_refusal",
            "language": payload.language,
            "medicineName": payload.medicine_hint,
            "answer": messages.get(payload.language, messages["en"]),
            "whyPrescribedNote": "Only your prescribing doctor or pharmacist knows what is right for your health.",
            "sourceName": "DawaCheck Safety Policy",
            "sourceUrl": "",
            "safetyFlag": True,
            "reminderPhrase": "",
        }

    return {
        "mode": "demo_mode" if not is_sarvam_configured() else "unavailable",
        "language": payload.language,
        "medicineName": payload.medicine_hint,
        "answer": (
            "Connect SARVAM_API_KEY and the full trusted reference lookup on this FastAPI service "
            "for live grounded answers. Never rely on unverified guesses for medication decisions."
        ),
        "whyPrescribedNote": "DawaCheck cannot determine the individual doctor’s reason from a medicine name alone.",
        "sourceName": "DawaCheck FastAPI Reference Bridge",
        "sourceUrl": "",
        "safetyFlag": False,
        "reminderPhrase": "",
    }

