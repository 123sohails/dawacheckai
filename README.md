# DawaCheck AI — Understand Your Medicines. In Your Language.

DawaCheck AI is a multilingual, agentic voice-first medication companion built for elderly users and their caregivers.

## Three Product Pillars

1. **UNDERSTAND** — Prescription intelligence (Sarvam Document AI) with per-field statuses (`Extracted` / `Uncertain` / `User confirmed`), preserved original OCR snapshots, and plain-language medicine explanations sourced from MedlinePlus, openFDA, and NIH RxNorm.
2. **COMMUNICATE** — Bounded Agentic Voice AI (`saaras:v4` STT → `sarvam-105b-conversations` tool orchestrator → 6 SQLite-backed backend tools → `bulbul:v3` TTS) accessible from any screen via the global **Talk** button.
3. **MANAGE** — Verified schedules, live alarms, duplicate-safe Taken / Not Taken dose tracking, 7-day adherence summaries, and consent-controlled caregiver coordination.

## Safety & Trust Principles

- **Educational companion only:** Never diagnoses, infers a doctor’s private prescribing reason, or recommends stopping, skipping, doubling, or changing doses.
- **Verification gate:** Reminders cannot be created from unverified prescriptions, and missing dosage/frequency values are flagged instead of guessed.
- **Hard safety & missed-dose guardrails:** Questions about stopping/changing doses or what to do after missing a dose trigger a refusal/guidance response before any LLM or tool call.
- **Explicit confirmation gate:** `prepare_reminder`, `mark_dose`, and `notify_caregiver` always create an expiring pending action card in SQLite (`agent_pending_actions`) and never execute until the user taps **Confirm**.
- **Caregiver authorization:** Caregiver alerts require explicit user consent (`consent_granted = 1`) and share only concise dose check-in updates (never full prescription images). Revoking sharing immediately blocks alerts and agent notifications (`HTTP 403`).
- **Privacy & secrets:** API keys stay strictly in server environment variables (`process.env`), and `agent_audit_logs` records only metadata (tool name, mode, language, status, latency) with zero prescription text.

## Architecture

```text
+----------------------------------------------------------------------+
| React + Vite + TypeScript + Tailwind CSS (Elderly-First UI)          |
| Palette: #315C45 Deep Green · #F7F1E3 Warm Cream · #E4EDE5 Sage      |
| Global VoiceDock ("Talk") + Today · Upload · Verify · Medicines ·    |
|                             Ask · Reminders · History · Family ·     |
|                             Settings                                 |
+----------------------------------+-----------------------------------+
                                   | /api/*
                                   v
+----------------------------------------------------------------------+
| Express + Node.js API (port 3000, server.ts)                         |
| (Parallel Python FastAPI backend in /backend/main.py)                |
|                                                                      |
|  - SQLite persistence (data/dawacheck.db via node:sqlite WAL)        |
|    Tables: users, prescriptions, medicines (+ original_extracted &   |
|            field_statuses), medication_schedules, dose_logs,         |
|            caregivers (+ consent_granted), alert_logs,               |
|            agent_pending_actions, agent_audit_logs,                  |
|            telegram_settings, telegram_dispatch_log                  |
|                                                                      |
|  - Bounded Voice Agent (server/agent.ts)                             |
|      Tools: get_medicines · explain_medicine · get_schedule ·        |
|             prepare_reminder · mark_dose · notify_caregiver          |
|  - Prescription Field Status Helpers (server/fieldStatus.ts)         |
|  - Public Drug Lookup (openFDA Drug Label API + NIH RxNorm)          |
|  - Sarvam AI Integrations (server/sarvam.ts)                         |
|      * Document AI   POST /doc-ai/v1/job/parse (sarvam-vision-v1)    |
|      * LLM / Router  POST /v2/chat/completions                       |
|                      (sarvam-105b-conversations)                     |
|      * Bulbul TTS    POST /text-to-speech (bulbul:v3, speaker priya) |
|      * Saaras STT    POST /speech-to-text (saaras:v4)                |
|  - Optional Twilio SMS/WhatsApp & Telegram Bot integrations          |
+----------------------------------------------------------------------+
```

## Language Support Matrix

| Language | Script | UI Strings | Curated Reference | Voice Agent Round-Trip | Status |
| :--- | :--- | :---: | :---: | :---: | :--- |
| English (`en`) | Latin | Full | Yes | Saaras → Agent → Bulbul | Live verified |
| Hindi (`hi`) | Devanagari | Full | Yes | Saaras → Agent → Bulbul | Live verified |
| Telugu (`te`) | Telugu | Full | Yes | Saaras → Agent → Bulbul | Live verified |
| Tamil / Kannada / Malayalam / Marathi / Bengali | Native | EN fallback | EN fallback | Prepared for Sarvam | Fallback enabled |

## Environment Setup

Copy `.env.example` to `.env` on the server (never expose keys in the frontend):

```bash
cp .env.example .env
# SARVAM_API_KEY=your_sarvam_subscription_key
# Optional: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER, TWILIO_WHATSAPP_FROM
# Optional: TELEGRAM_BOT_TOKEN
```

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Build for production with `npm run build` and start with `npm start` (`node server.ts`).

## Final Hackathon Demo Story (Telugu-First, 2–3 Minutes)

1. **Upload & Verify:** Upload a prescription (or load a synthetic clinic sample) → inspect **Extracted / Uncertain / User confirmed** field statuses → edit a field to show **Original OCR** is preserved → check the confirmation box and verify.
2. **Understand:** Open **Medicines** to show plain-language explanations, MedlinePlus/openFDA/RxNorm reference links, and the explicit *Why was it prescribed to me?* separation card.
3. **Speak in Telugu:** Switch to **తెలుగు**, tap the global **Talk** button, and ask *"ఈ రాత్రి నేను ఏ మందులు వేసుకోవాలి?"* → hear Sarvam Saaras transcribe it, `get_schedule` query real SQLite data, and Bulbul speak tonight’s verified medicines.
4. **Act with Confirmation:** Say *"Remind me in 10 minutes"* → show the **Confirm / Cancel** card before anything is written to the database → approve it to activate the reminder live.
5. **Track & Caregiver Control:** Record a dose as **Taken** (duplicate prevention blocks repeat entries), test a safety question (*"Should I stop taking Lisinopril?"*), and show **Family** consent controls (**Pause sharing / Allow sharing**).
