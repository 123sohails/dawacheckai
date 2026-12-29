import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  db,
  DEMO_USER_ID,
  getOrCreatePrimaryUser,
  getPastDateString,
  getTodayDateString,
  initDatabase,
} from './server/db.ts';
import { SUPPORTED_LANGUAGES, type SupportedLang } from './server/medicineReference.ts';
import { SAMPLE_PRESCRIPTIONS } from './server/sampleData.ts';
import {
  extractPrescriptionDocument,
  generateMedicineExplanation,
  generateVoiceReminder,
  getSarvamConfigSummary,
  transcribeAudioCommand,
} from './server/sarvam.ts';
import { getNotificationConfigSummary, sendCaregiverAlert } from './server/notifications.ts';
import { answerMedicineQuestion } from './server/assistant.ts';
import {
  getTelegramConfigSummary,
  getTelegramPollDiagnostics,
  getTelegramSettings,
  isValidChatId,
  isValidTimezone,
  processTelegramUpdates,
  saveTelegramSettings,
  sendTelegramCaregiverAlert,
  sendTelegramMissedAlert,
  sendTelegramReminder,
  startTelegramBackgroundWorkers,
} from './server/telegram.ts';
import {
  buildOriginalSnapshot,
  computeInitialFieldStatuses,
  computeUpdatedFieldStatuses,
  safeParseJsonObject,
  type MedicineFieldStatuses,
  type MedicineOriginalSnapshot,
} from './server/fieldStatus.ts';
import {
  expireOldPendingActions,
  listPendingActions,
  runVoiceAgent,
  type PendingToolName,
} from './server/agent.ts';

initDatabase();

const UPLOAD_DIR = path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf']);
const ALLOWED_EXT_MAP = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['application/pdf', '.pdf'],
]);

function hasValidMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}

const uploadPrescription = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const uploadAudio = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 },
});

const langSchema = z.enum(['en', 'hi', 'te', 'ta', 'kn', 'ml', 'mr', 'bn']);

const updateMedicineSchema = z.object({
  name: z.string().trim().min(1).max(120),
  strength: z.string().trim().max(60).optional().default(''),
  dosage: z.string().trim().max(80).optional().default(''),
  frequency: z.string().trim().max(80).optional().default(''),
  timing: z.string().trim().max(120).optional().default(''),
  duration: z.string().trim().max(80).optional().default(''),
  instructions: z.string().trim().max(400).optional().default(''),
  suggestedTimes: z.array(z.string().regex(/^\d{2}:\d{2}$/)).max(6).optional().default([]),
});

const createReminderSchema = z.object({
  medicineId: z.string().min(1),
  times: z.array(z.string().regex(/^\d{2}:\d{2}$/)).min(1).max(6),
  mealContext: z.string().trim().max(120).optional().default(''),
});

const confirmDoseSchema = z.object({
  scheduleId: z.string().min(1),
  status: z.enum(['taken', 'not_taken']),
  note: z.string().trim().max(240).optional().default(''),
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  confirmedVia: z.enum(['tap', 'voice', 'telegram']).optional().default('tap'),
});

function formatMedicineRow(row: Record<string, unknown>) {
  let suggestedTimes: string[] = [];
  try {
    const parsed = JSON.parse(String(row.suggested_times || '[]'));
    if (Array.isArray(parsed)) suggestedTimes = parsed.map(String);
  } catch {
    suggestedTimes = [];
  }
  const currentSnapshot = buildOriginalSnapshot({
    name: String(row.name || ''),
    strength: String(row.strength || ''),
    dosage: String(row.dosage || ''),
    frequency: String(row.frequency || ''),
    timing: String(row.timing || ''),
    duration: String(row.duration || ''),
    instructions: String(row.instructions || ''),
  });
  const parsedOriginal = safeParseJsonObject<Partial<MedicineOriginalSnapshot>>(
    row.original_extracted_json,
    {},
  );
  const originalExtracted: MedicineOriginalSnapshot =
    Object.keys(parsedOriginal).length > 0
      ? buildOriginalSnapshot(parsedOriginal)
      : currentSnapshot;

  const fallbackStatuses = computeInitialFieldStatuses(
    currentSnapshot,
    Boolean(row.needs_review),
    Boolean(row.is_verified),
  );
  const parsedStatuses = safeParseJsonObject<Partial<MedicineFieldStatuses>>(
    row.field_statuses_json,
    {},
  );
  const fieldStatuses: MedicineFieldStatuses = {
    name: parsedStatuses.name || fallbackStatuses.name,
    strength: parsedStatuses.strength || fallbackStatuses.strength,
    dosage: parsedStatuses.dosage || fallbackStatuses.dosage,
    frequency: parsedStatuses.frequency || fallbackStatuses.frequency,
    timing: parsedStatuses.timing || fallbackStatuses.timing,
    duration: parsedStatuses.duration || fallbackStatuses.duration,
    instructions: parsedStatuses.instructions || fallbackStatuses.instructions,
  };

  return {
    id: String(row.id),
    prescriptionId: String(row.prescription_id),
    name: String(row.name),
    strength: String(row.strength || ''),
    dosage: String(row.dosage || ''),
    frequency: String(row.frequency || ''),
    timing: String(row.timing || ''),
    duration: String(row.duration || ''),
    instructions: String(row.instructions || ''),
    needsReview: Boolean(row.needs_review),
    reviewReason: String(row.review_reason || ''),
    suggestedTimes,
    confidence: Number(row.confidence || 0),
    isVerified: Boolean(row.is_verified),
    createdAt: String(row.created_at),
    originalExtracted,
    fieldStatuses,
  };
}

function formatPrescriptionRow(row: Record<string, unknown>, includeMedicines = true) {
  const medicines = includeMedicines
    ? (db.prepare('SELECT * FROM medicines WHERE prescription_id = ? ORDER BY created_at ASC').all(String(row.id)) as Array<
        Record<string, unknown>
      >).map(formatMedicineRow)
    : [];

  return {
    id: String(row.id),
    title: String(row.title),
    clinicName: String(row.clinic_name || ''),
    doctorName: String(row.doctor_name || ''),
    patientLabel: String(row.patient_label || 'Synthetic Demo Patient'),
    fileName: String(row.file_name),
    previewUrl: row.stored_path ? `/api/prescriptions/${String(row.id)}/file` : String(row.preview_url),
    mimeType: String(row.mime_type),
    isDemo: Boolean(row.is_demo),
    sampleId: row.sample_id ? String(row.sample_id) : null,
    status: String(row.status),
    extractionMode: row.extraction_mode ? String(row.extraction_mode) : null,
    extractionNote: row.extraction_note ? String(row.extraction_note) : null,
    rawText: String(row.raw_text || ''),
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    createdAt: String(row.created_at),
    medicines,
  };
}

function getRemindersForDate(dateStr: string) {
  const rows = db
    .prepare(`
      SELECT
        s.id, s.medicine_id, s.prescription_id, s.time_of_day, s.meal_context, s.dosage_label, s.active, s.created_at,
        m.name AS medicine_name, m.strength AS medicine_strength, m.dosage AS medicine_dosage,
        m.frequency AS medicine_frequency, m.timing AS medicine_timing, m.instructions AS medicine_instructions,
        p.title AS prescription_title, p.verified_at AS prescription_verified_at,
        d.status AS dose_status, d.confirmed_at AS dose_confirmed_at, d.note AS dose_note, d.confirmed_via AS dose_via
      FROM medication_schedules s
      INNER JOIN medicines m ON m.id = s.medicine_id
      INNER JOIN prescriptions p ON p.id = s.prescription_id
      LEFT JOIN dose_logs d ON d.schedule_id = s.id AND d.log_date = ?
      WHERE s.user_id = ? AND s.active = 1
      ORDER BY s.time_of_day ASC
    `)
    .all(dateStr, DEMO_USER_ID) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    medicineId: String(r.medicine_id),
    prescriptionId: String(r.prescription_id),
    prescriptionTitle: String(r.prescription_title),
    verifiedAt: r.prescription_verified_at ? String(r.prescription_verified_at) : null,
    medicineName: String(r.medicine_name),
    strength: String(r.medicine_strength || ''),
    dosage: String(r.medicine_dosage || ''),
    frequency: String(r.medicine_frequency || ''),
    timing: String(r.medicine_timing || ''),
    instructions: String(r.medicine_instructions || ''),
    timeOfDay: String(r.time_of_day),
    mealContext: String(r.meal_context || ''),
    dosageLabel: String(r.dosage_label || ''),
    todayStatus: r.dose_status ? (String(r.dose_status) as 'taken' | 'not_taken') : 'pending',
    confirmedAt: r.dose_confirmed_at ? String(r.dose_confirmed_at) : null,
    doseNote: r.dose_note ? String(r.dose_note) : '',
    confirmedVia: r.dose_via ? String(r.dose_via) : null,
  }));
}

const app = express();
app.use(express.json({ limit: '1mb' }));

// Security headers suitable for preview iframe
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// 1. Health & Sarvam config status (no secrets exposed)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'dawacheck-api', date: getTodayDateString() });
});

app.get('/api/config/status', async (_req, res) => {
  const user = getOrCreatePrimaryUser();
  const telegram = await getTelegramConfigSummary();
  res.json({
    sarvam: getSarvamConfigSummary(),
    drugLookup: {
      enabled: process.env.OPENFDA_ENABLED !== 'false',
      providers: ['Curated Reference Library', 'NIH RxNorm', 'openFDA Drug Label API'],
      requiresKey: false,
    },
    telegram,
    notifications: getNotificationConfigSummary(),
    database: {
      engine: 'SQLite',
      file: 'data/dawacheck.db',
    },
    languages: SUPPORTED_LANGUAGES,
    user: {
      id: user.id,
      name: user.name,
      preferredLanguage: user.preferred_language,
      isDemo: Boolean(user.is_demo),
    },
  });
});

// Live public drug reference search (curated library -> openFDA + NIH RxNorm)
app.get('/api/reference/lookup', async (req, res) => {
  const rawName = typeof req.query.name === 'string' ? req.query.name.trim() : '';
  if (rawName.length < 2 || rawName.length > 80) {
    res.status(400).json({ error: 'Please enter a medicine name (2–80 characters).' });
    return;
  }
  const langParam = typeof req.query.lang === 'string' ? req.query.lang : 'en';
  const lang: SupportedLang = langSchema.safeParse(langParam).success ? (langParam as SupportedLang) : 'en';

  const info = await generateMedicineExplanation(rawName, lang);
  res.json({
    query: rawName,
    language: lang,
    info,
    safetyNotice:
      'General medicine reference only — not a personal diagnosis. Always consult your doctor or pharmacist before starting, changing, or stopping any medicine.',
  });
});

app.put('/api/user/language', (req, res) => {
  const parsed = z.object({ language: langSchema }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Unsupported language selection.' });
    return;
  }
  db.prepare('UPDATE users SET preferred_language = ? WHERE id = ?').run(parsed.data.language, DEMO_USER_ID);
  res.json({ ok: true, preferredLanguage: parsed.data.language });
});

app.put('/api/user/profile', (req, res) => {
  const parsed = z
    .object({
      name: z.string().trim().min(1).max(80),
      preferredLanguage: langSchema.optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid profile name (1–80 characters).' });
    return;
  }
  if (parsed.data.preferredLanguage) {
    db.prepare('UPDATE users SET name = ?, preferred_language = ? WHERE id = ?').run(
      parsed.data.name,
      parsed.data.preferredLanguage,
      DEMO_USER_ID,
    );
  } else {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(parsed.data.name, DEMO_USER_ID);
  }
  const updated = getOrCreatePrimaryUser();
  res.json({
    ok: true,
    user: {
      id: updated.id,
      name: updated.name,
      preferredLanguage: updated.preferred_language,
      isDemo: Boolean(updated.is_demo),
    },
  });
});

// Safety-guarded grounded multilingual Voice/Text Q&A assistant
app.post('/api/assistant/ask', async (req, res) => {
  const parsed = z
    .object({
      question: z.string().trim().min(2).max(500),
      medicineHint: z.string().trim().max(120).optional().default(''),
      language: langSchema.optional().default('en'),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Please ask a short question (2–500 characters).' });
    return;
  }

  try {
    const result = await answerMedicineQuestion({
      question: parsed.data.question,
      medicineHint: parsed.data.medicineHint || undefined,
      lang: parsed.data.language,
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to answer right now.',
    });
  }
});

// Bounded Agentic Voice AI endpoints (6 real SQLite-backed tools + explicit confirmation gate)
app.post('/api/agent/message', async (req, res) => {
  const parsed = z
    .object({
      message: z.string().trim().min(2).max(500),
      language: langSchema.optional().default('en'),
      medicineHint: z.string().trim().max(120).optional().default(''),
      recentContext: z
        .object({
          lastMedicineName: z.string().trim().max(120).optional(),
          lastTool: z.string().trim().max(40).optional(),
        })
        .optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Please speak or enter a short message (2–500 characters).' });
    return;
  }

  try {
    const result = await runVoiceAgent({
      message: parsed.data.message,
      language: parsed.data.language,
      medicineHint: parsed.data.medicineHint || undefined,
      recentContext: parsed.data.recentContext,
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Voice agent is unavailable right now.',
    });
  }
});

app.get('/api/agent/actions', (_req, res) => {
  res.json({ actions: listPendingActions() });
});

app.post('/api/agent/confirm', async (req, res) => {
  const parsed = z
    .object({
      actionId: z.string().trim().min(1).max(80),
      decision: z.enum(['confirm', 'cancel']),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid confirmation request.' });
    return;
  }

  expireOldPendingActions();
  const row = db
    .prepare(`
      SELECT id, tool_name, summary, payload_json, status, language, created_at, expires_at, resolved_at
      FROM agent_pending_actions
      WHERE id = ? AND user_id = ?
    `)
    .get(parsed.data.actionId, DEMO_USER_ID) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Pending action not found.' });
    return;
  }

  if (String(row.status) !== 'pending') {
    res.status(409).json({
      error: `This action was already ${String(row.status)}. Please ask again if you need a new one.`,
    });
    return;
  }

  const nowIso = new Date().toISOString();
  const toolName = String(row.tool_name) as PendingToolName;
  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(String(row.payload_json || '{}')) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (parsed.data.decision === 'cancel') {
    db.prepare(`UPDATE agent_pending_actions SET status = 'cancelled', resolved_at = ? WHERE id = ?`).run(
      nowIso,
      parsed.data.actionId,
    );
    res.json({
      ok: true,
      decision: 'cancel',
      executed: false,
      message: 'Cancelled — no changes were made.',
      action: {
        id: String(row.id),
        toolName,
        summary: String(row.summary),
        detail: String(payload.detail || ''),
        status: 'cancelled',
        language: String(row.language || 'en'),
        createdAt: String(row.created_at),
        expiresAt: String(row.expires_at),
        resolvedAt: nowIso,
      },
    });
    return;
  }

  // Execute ONLY the explicitly approved bounded action
  let executedMessage = 'Action completed.';
  if (toolName === 'prepare_reminder') {
    const medicineId = String(payload.medicineId || '');
    const timeOfDay = String(payload.timeOfDay || '');
    const mealContext = String(payload.mealContext || '');
    if (!medicineId || !/^\d{2}:\d{2}$/.test(timeOfDay)) {
      res.status(400).json({ error: 'Reminder details are incomplete.' });
      return;
    }

    const medRow = db
      .prepare(`
        SELECT m.id, m.prescription_id, m.name, m.strength, m.dosage, m.is_verified, p.status AS rx_status
        FROM medicines m
        INNER JOIN prescriptions p ON p.id = m.prescription_id
        WHERE m.id = ? AND p.user_id = ?
      `)
      .get(medicineId, DEMO_USER_ID) as Record<string, unknown> | undefined;

    if (!medRow || String(medRow.rx_status) !== 'verified' || !medRow.is_verified) {
      res.status(400).json({
        error: 'Cannot activate reminder because this medicine is no longer verified.',
      });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM medication_schedules WHERE medicine_id = ? AND time_of_day = ? AND active = 1')
      .get(medicineId, timeOfDay) as { id: string } | undefined;

    if (!existing) {
      const schedId = `sched-${crypto.randomUUID().slice(0, 12)}`;
      const dosageLabel = [String(medRow.dosage || ''), String(medRow.strength || '')].filter(Boolean).join(' · ');
      db.prepare(`
        INSERT INTO medication_schedules (
          id, user_id, medicine_id, prescription_id, time_of_day, meal_context, dosage_label, active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(
        schedId,
        DEMO_USER_ID,
        medicineId,
        String(medRow.prescription_id),
        timeOfDay,
        mealContext,
        dosageLabel,
        nowIso,
      );
      executedMessage = `Reminder activated for ${String(medRow.name)} ${String(medRow.strength || '')} at ${timeOfDay}.`.trim();
    } else {
      executedMessage = `A reminder for ${String(medRow.name)} at ${timeOfDay} is already active.`;
    }
  } else if (toolName === 'mark_dose') {
    const scheduleId = String(payload.scheduleId || '');
    const status = payload.status === 'not_taken' ? 'not_taken' : 'taken';
    const outcome = await recordDoseConfirmation({
      scheduleId,
      status,
      note: 'Confirmed via DawaCheck Voice Agent',
      confirmedVia: 'voice',
    });
    if (!outcome) {
      res.status(404).json({ error: 'Scheduled dose no longer exists.' });
      return;
    }
    executedMessage =
      status === 'taken'
        ? 'Dose recorded as Taken in your history.'
        : 'Dose recorded as Not Taken. Check caregiver alerts for status.';
  } else if (toolName === 'notify_caregiver') {
    const caregiverId = String(payload.caregiverId || '');
    const message = String(payload.message || '');
    const cg = db
      .prepare('SELECT * FROM caregivers WHERE id = ? AND user_id = ? AND active = 1')
      .get(caregiverId, DEMO_USER_ID) as Record<string, unknown> | undefined;
    if (!cg) {
      res.status(404).json({ error: 'Caregiver contact is no longer active.' });
      return;
    }
    if (!cg.consent_granted) {
      res.status(403).json({
        error: 'Sharing permission for this caregiver has been revoked. No message was sent.',
      });
      return;
    }
    const { channel, sent, destination } = await dispatchToCaregiver(cg, message);
    db.prepare(`
      INSERT INTO alert_logs (
        id, user_id, caregiver_id, caregiver_name, phone, channel, event_type,
        message, delivery_mode, status, provider_ref, detail, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'voice_agent_update', ?, ?, ?, ?, ?, ?)
    `).run(
      `alert-${crypto.randomUUID().slice(0, 12)}`,
      DEMO_USER_ID,
      String(cg.id),
      String(cg.name),
      destination,
      channel,
      message,
      sent.deliveryMode,
      sent.status,
      sent.providerRef,
      sent.detail,
      nowIso,
    );
    executedMessage =
      sent.status === 'simulated'
        ? `Caregiver update logged in Demo Mode for ${String(cg.name)} (no live SMS/WhatsApp provider configured).`
        : sent.status === 'sent'
          ? `Caregiver update sent to ${String(cg.name)}.`
          : `Could not deliver caregiver update: ${sent.detail}`;
  }

  db.prepare(`UPDATE agent_pending_actions SET status = 'confirmed', resolved_at = ? WHERE id = ?`).run(
    nowIso,
    parsed.data.actionId,
  );

  res.json({
    ok: true,
    decision: 'confirm',
    executed: true,
    message: executedMessage,
    action: {
      id: String(row.id),
      toolName,
      summary: String(row.summary),
      detail: String(payload.detail || ''),
      status: 'confirmed',
      language: String(row.language || 'en'),
      createdAt: String(row.created_at),
      expiresAt: String(row.expires_at),
      resolvedAt: nowIso,
    },
  });
});

// 2. Sample synthetic prescriptions
app.get('/api/sample-prescriptions', (_req, res) => {
  res.json({
    samples: SAMPLE_PRESCRIPTIONS.map((s) => ({
      id: s.id,
      title: s.title,
      subtitle: s.subtitle,
      clinicName: s.clinicName,
      doctorName: s.doctorName,
      dateLabel: s.dateLabel,
      previewUrl: s.previewUrl,
      medicineCount: s.medicines.length,
    })),
  });
});

// 3. Dashboard summary
app.get('/api/dashboard', (_req, res) => {
  const today = getTodayDateString();
  const user = getOrCreatePrimaryUser();
  const reminders = getRemindersForDate(today);
  const takenCount = reminders.filter((r) => r.todayStatus === 'taken').length;
  const missedCount = reminders.filter((r) => r.todayStatus === 'not_taken').length;
  const pendingCount = reminders.filter((r) => r.todayStatus === 'pending').length;

  const medicineCountRow = db
    .prepare(`
      SELECT COUNT(DISTINCT m.id) AS count
      FROM medicines m
      INNER JOIN prescriptions p ON p.id = m.prescription_id
      WHERE p.user_id = ? AND p.status = 'verified'
    `)
    .get(DEMO_USER_ID) as { count: number };

  const pendingReviewRow = db
    .prepare("SELECT COUNT(*) AS count FROM prescriptions WHERE user_id = ? AND status != 'verified'")
    .get(DEMO_USER_ID) as { count: number };

  // 7-day adherence rate from dose_logs
  const weekStart = getPastDateString(6);
  const weekTotals = db
    .prepare(`
      SELECT
        SUM(CASE WHEN status = 'taken' THEN 1 ELSE 0 END) AS taken,
        COUNT(*) AS total
      FROM dose_logs
      WHERE user_id = ? AND log_date >= ?
    `)
    .get(DEMO_USER_ID, weekStart) as { taken: number | null; total: number };

  const adherencePercent =
    weekTotals.total > 0 ? Math.round(((weekTotals.taken || 0) / weekTotals.total) * 100) : 0;

  const now = new Date();
  const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const upcoming = reminders.filter((r) => r.todayStatus === 'pending');
  const nextReminder = upcoming.find((r) => r.timeOfDay >= currentHHMM) ?? upcoming[0] ?? null;

  res.json({
    date: today,
    user: {
      name: user.name,
      preferredLanguage: user.preferred_language,
    },
    counts: {
      scheduledToday: reminders.length,
      taken: takenCount,
      pending: pendingCount,
      missed: missedCount,
      verifiedMedicines: medicineCountRow.count,
      unverifiedPrescriptions: pendingReviewRow.count,
      weeklyAdherencePercent: adherencePercent,
      weeklyLogsTotal: weekTotals.total,
    },
    nextReminder,
    todaySchedule: reminders,
  });
});

// 4. Prescriptions list, detail, secure file preview, upload, extract, edit, verify
app.get('/api/prescriptions', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM prescriptions WHERE user_id = ? ORDER BY created_at DESC')
    .all(DEMO_USER_ID) as Array<Record<string, unknown>>;
  res.json({ prescriptions: rows.map((r) => formatPrescriptionRow(r, true)) });
});

app.get('/api/prescriptions/:id', (req, res) => {
  const row = db
    .prepare('SELECT * FROM prescriptions WHERE id = ? AND user_id = ?')
    .get(req.params.id, DEMO_USER_ID) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Prescription not found.' });
    return;
  }
  res.json({ prescription: formatPrescriptionRow(row, true) });
});

app.get('/api/prescriptions/:id/file', (req, res) => {
  const row = db
    .prepare('SELECT stored_path, mime_type, file_name FROM prescriptions WHERE id = ? AND user_id = ?')
    .get(req.params.id, DEMO_USER_ID) as
    | { stored_path: string | null; mime_type: string; file_name: string }
    | undefined;

  if (!row || !row.stored_path) {
    res.status(404).json({ error: 'Uploaded file not found.' });
    return;
  }

  const resolved = path.resolve(UPLOAD_DIR, path.basename(row.stored_path));
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Stored file is unavailable.' });
    return;
  }

  res.setHeader('Content-Type', row.mime_type);
  res.setHeader('Content-Disposition', 'inline');
  res.sendFile(resolved);
});

app.post('/api/prescriptions/upload', uploadPrescription.single('file'), (req, res) => {
  const sampleId = typeof req.body?.sampleId === 'string' ? req.body.sampleId.trim() : '';
  const nowIso = new Date().toISOString();
  const rxId = `rx-${crypto.randomUUID().slice(0, 12)}`;

  if (sampleId) {
    const sample = SAMPLE_PRESCRIPTIONS.find((s) => s.id === sampleId);
    if (!sample) {
      res.status(400).json({ error: 'Invalid sample prescription ID.' });
      return;
    }

    db.prepare(`
      INSERT INTO prescriptions (
        id, user_id, title, clinic_name, doctor_name, patient_label,
        file_name, stored_path, preview_url, mime_type, is_demo, sample_id,
        status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, 'image/jpeg', 1, ?, 'uploaded', ?)
    `).run(
      rxId,
      DEMO_USER_ID,
      sample.title,
      sample.clinicName,
      sample.doctorName,
      sample.patientLabel,
      `${sample.id}.jpg`,
      sample.previewUrl,
      sample.id,
      nowIso,
    );

    const row = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(rxId) as Record<string, unknown>;
    res.status(201).json({ prescription: formatPrescriptionRow(row, true) });
    return;
  }

  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Please select a JPG, PNG, or PDF prescription file (max 10 MB).' });
    return;
  }

  if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !hasValidMagicBytes(file.buffer, file.mimetype)) {
    res.status(400).json({ error: 'Only valid JPG, PNG, or PDF files are accepted.' });
    return;
  }

  const ext = ALLOWED_EXT_MAP.get(file.mimetype) || '.bin';
  const storedName = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(UPLOAD_DIR, storedName);
  if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload destination.' });
    return;
  }

  fs.writeFileSync(targetPath, file.buffer);
  const safeDisplayTitle = path.basename(file.originalname).replace(/[^\w.\- ]/g, '').slice(0, 80) || 'Uploaded Prescription';

  db.prepare(`
    INSERT INTO prescriptions (
      id, user_id, title, clinic_name, doctor_name, patient_label,
      file_name, stored_path, preview_url, mime_type, is_demo, sample_id,
      status, created_at
    ) VALUES (?, ?, ?, '', '', 'Confirm patient details', ?, ?, '', ?, 0, NULL, 'uploaded', ?)
  `).run(
    rxId,
    DEMO_USER_ID,
    safeDisplayTitle,
    safeDisplayTitle,
    storedName,
    file.mimetype,
    nowIso,
  );

  const row = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(rxId) as Record<string, unknown>;
  res.status(201).json({ prescription: formatPrescriptionRow(row, true) });
});

app.post('/api/prescriptions/:id/extract', async (req, res) => {
  try {
    const row = db
      .prepare('SELECT * FROM prescriptions WHERE id = ? AND user_id = ?')
      .get(req.params.id, DEMO_USER_ID) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Prescription not found.' });
      return;
    }

    const langParam = typeof req.body?.language === 'string' ? req.body.language : 'en';
    const lang: SupportedLang = langSchema.safeParse(langParam).success ? (langParam as SupportedLang) : 'en';

    const storedPath = row.stored_path ? path.resolve(UPLOAD_DIR, path.basename(String(row.stored_path))) : undefined;
    if (storedPath && !storedPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid stored file path.' });
      return;
    }

    const result = await extractPrescriptionDocument({
      filePath: storedPath,
      originalName: String(row.file_name),
      mimeType: String(row.mime_type),
      sampleId: row.sample_id ? String(row.sample_id) : null,
      language: lang,
    });

    const nowIso = new Date().toISOString();
    // Replace any previous unverified extracted rows for this prescription
    db.prepare('DELETE FROM medicines WHERE prescription_id = ?').run(req.params.id);

    for (const med of result.medicines) {
      const missingCritical = !med.name.trim() || !med.dosage.trim() || !med.frequency.trim();
      const needsReview = Boolean(med.needsReview || missingCritical);
      const reviewReason =
        med.reviewReason ||
        (missingCritical ? 'Missing dosage or frequency — please confirm directly from the prescription.' : '');
      const snapshot = buildOriginalSnapshot({
        name: med.name,
        strength: med.strength,
        dosage: med.dosage,
        frequency: med.frequency,
        timing: med.timing,
        duration: med.duration,
        instructions: med.instructions,
      });
      const fieldStatuses = computeInitialFieldStatuses(snapshot, needsReview, false);

      db.prepare(`
        INSERT INTO medicines (
          id, prescription_id, name, strength, dosage, frequency, timing, duration,
          instructions, needs_review, review_reason, suggested_times, confidence, is_verified,
          original_extracted_json, field_statuses_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
      `).run(
        `med-${crypto.randomUUID().slice(0, 12)}`,
        req.params.id,
        med.name,
        med.strength,
        med.dosage,
        med.frequency,
        med.timing,
        med.duration,
        med.instructions,
        needsReview ? 1 : 0,
        reviewReason,
        JSON.stringify(med.suggestedTimes || []),
        med.confidence ?? 0,
        JSON.stringify(snapshot),
        JSON.stringify(fieldStatuses),
        nowIso,
      );
    }

    db.prepare(`
      UPDATE prescriptions
      SET status = 'extracted',
          clinic_name = ?,
          doctor_name = ?,
          extraction_mode = ?,
          extraction_note = ?,
          raw_text = ?,
          verified_at = NULL
      WHERE id = ?
    `).run(result.clinicName, result.doctorName, result.mode, result.sourceNote, result.rawText, req.params.id);

    const updated = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(req.params.id) as Record<string, unknown>;
    res.json({
      prescription: formatPrescriptionRow(updated, true),
      warning: result.warning || null,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to extract prescription details right now.',
    });
  }
});

app.put('/api/prescriptions/:id/medicines/:medId', (req, res) => {
  const parsed = updateMedicineSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please check the medicine fields and use HH:MM for times.' });
    return;
  }

  const medRow = db
    .prepare(`
      SELECT m.* FROM medicines m
      INNER JOIN prescriptions p ON p.id = m.prescription_id
      WHERE m.id = ? AND m.prescription_id = ? AND p.user_id = ?
    `)
    .get(req.params.medId, req.params.id, DEMO_USER_ID) as Record<string, unknown> | undefined;

  if (!medRow) {
    res.status(404).json({ error: 'Medicine record not found.' });
    return;
  }

  const d = parsed.data;
  const missingCritical = !d.dosage.trim() || !d.frequency.trim();
  const updatedSnapshot = buildOriginalSnapshot({
    name: d.name,
    strength: d.strength,
    dosage: d.dosage,
    frequency: d.frequency,
    timing: d.timing,
    duration: d.duration,
    instructions: d.instructions,
  });
  const parsedOriginal = safeParseJsonObject<Partial<MedicineOriginalSnapshot>>(
    medRow.original_extracted_json,
    {},
  );
  // Preserve original OCR snapshot — never overwrite it on user edits
  const originalSnapshot =
    Object.keys(parsedOriginal).length > 0
      ? buildOriginalSnapshot(parsedOriginal)
      : buildOriginalSnapshot({
          name: String(medRow.name || ''),
          strength: String(medRow.strength || ''),
          dosage: String(medRow.dosage || ''),
          frequency: String(medRow.frequency || ''),
          timing: String(medRow.timing || ''),
          duration: String(medRow.duration || ''),
          instructions: String(medRow.instructions || ''),
        });
  const prevStatuses = safeParseJsonObject<MedicineFieldStatuses>(
    medRow.field_statuses_json,
    computeInitialFieldStatuses(originalSnapshot, Boolean(medRow.needs_review), Boolean(medRow.is_verified)),
  );
  const nextStatuses = computeUpdatedFieldStatuses({
    previous: prevStatuses,
    original: originalSnapshot,
    updated: updatedSnapshot,
  });

  db.prepare(`
    UPDATE medicines
    SET name = ?, strength = ?, dosage = ?, frequency = ?, timing = ?, duration = ?,
        instructions = ?, suggested_times = ?, needs_review = ?, review_reason = ?,
        original_extracted_json = ?, field_statuses_json = ?
    WHERE id = ?
  `).run(
    d.name,
    d.strength,
    d.dosage,
    d.frequency,
    d.timing,
    d.duration,
    d.instructions,
    JSON.stringify(d.suggestedTimes),
    missingCritical ? 1 : 0,
    missingCritical ? 'Dosage or frequency is still missing. Please confirm before verifying.' : '',
    JSON.stringify(originalSnapshot),
    JSON.stringify(nextStatuses),
    req.params.medId,
  );

  const updated = db.prepare('SELECT * FROM medicines WHERE id = ?').get(req.params.medId) as Record<string, unknown>;
  res.json({ medicine: formatMedicineRow(updated) });
});

app.post('/api/prescriptions/:id/verify', (req, res) => {
  const parsed = z.object({ confirmedByUser: z.literal(true) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Explicit user confirmation is required before verifying a prescription.' });
    return;
  }

  const rxRow = db
    .prepare('SELECT * FROM prescriptions WHERE id = ? AND user_id = ?')
    .get(req.params.id, DEMO_USER_ID) as Record<string, unknown> | undefined;

  if (!rxRow) {
    res.status(404).json({ error: 'Prescription not found.' });
    return;
  }

  const meds = db
    .prepare('SELECT * FROM medicines WHERE prescription_id = ?')
    .all(req.params.id) as Array<Record<string, unknown>>;

  if (meds.length === 0) {
    res.status(400).json({ error: 'No medicines found on this prescription yet.' });
    return;
  }

  const incomplete = meds.filter((m) => !String(m.name || '').trim() || !String(m.dosage || '').trim() || !String(m.frequency || '').trim());
  if (incomplete.length > 0) {
    res.status(400).json({
      error: `Please complete dosage and frequency for: ${incomplete.map((m) => String(m.name)).join(', ')}. DawaCheck never guesses missing values.`,
    });
    return;
  }

  const nowIso = new Date().toISOString();
  const confirmedStatuses = JSON.stringify({
    name: 'confirmed',
    strength: 'confirmed',
    dosage: 'confirmed',
    frequency: 'confirmed',
    timing: 'confirmed',
    duration: 'confirmed',
    instructions: 'confirmed',
  });
  db.prepare(
    "UPDATE medicines SET is_verified = 1, needs_review = 0, review_reason = '', field_statuses_json = ? WHERE prescription_id = ?",
  ).run(confirmedStatuses, req.params.id);
  db.prepare("UPDATE prescriptions SET status = 'verified', verified_at = ? WHERE id = ?").run(nowIso, req.params.id);

  const updated = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(req.params.id) as Record<string, unknown>;
  res.json({ prescription: formatPrescriptionRow(updated, true) });
});

app.delete('/api/prescriptions/:id', (req, res) => {
  const row = db
    .prepare('SELECT stored_path FROM prescriptions WHERE id = ? AND user_id = ?')
    .get(req.params.id, DEMO_USER_ID) as { stored_path: string | null } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Prescription not found.' });
    return;
  }

  if (row.stored_path) {
    const resolved = path.resolve(UPLOAD_DIR, path.basename(row.stored_path));
    if (resolved.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  }

  db.prepare('DELETE FROM prescriptions WHERE id = ? AND user_id = ?').run(req.params.id, DEMO_USER_ID);
  res.json({ ok: true });
});

// 5. Medicines list & trusted general-use information API
app.get('/api/medicines', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT m.*, p.title AS prescription_title, p.doctor_name, p.status AS prescription_status,
             p.verified_at AS prescription_verified_at, p.is_demo AS prescription_is_demo
      FROM medicines m
      INNER JOIN prescriptions p ON p.id = m.prescription_id
      WHERE p.user_id = ?
      ORDER BY p.status = 'verified' DESC, m.name ASC
    `)
    .all(DEMO_USER_ID) as Array<Record<string, unknown>>;

  res.json({
    medicines: rows.map((r) => ({
      ...formatMedicineRow(r),
      prescriptionTitle: String(r.prescription_title),
      doctorName: String(r.doctor_name || ''),
      prescriptionStatus: String(r.prescription_status),
      prescriptionVerifiedAt: r.prescription_verified_at ? String(r.prescription_verified_at) : null,
      prescriptionIsDemo: Boolean(r.prescription_is_demo),
    })),
  });
});

app.get('/api/medicines/:id/info', async (req, res) => {
  const langParam = typeof req.query.lang === 'string' ? req.query.lang : 'en';
  const lang: SupportedLang = langSchema.safeParse(langParam).success ? (langParam as SupportedLang) : 'en';

  const row = db
    .prepare(`
      SELECT m.*, p.status AS prescription_status, p.verified_at AS prescription_verified_at, p.doctor_name
      FROM medicines m
      INNER JOIN prescriptions p ON p.id = m.prescription_id
      WHERE m.id = ? AND p.user_id = ?
    `)
    .get(req.params.id, DEMO_USER_ID) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  const info = await generateMedicineExplanation(String(row.name), lang);
  res.json({
    medicine: formatMedicineRow(row),
    prescriptionStatus: String(row.prescription_status),
    verifiedAt: row.prescription_verified_at ? String(row.prescription_verified_at) : null,
    doctorName: String(row.doctor_name || ''),
    language: lang,
    info,
    safetyNotice:
      'General medicine information is for understanding only and is not a diagnosis. Always consult your doctor or pharmacist before changing or stopping any medicine.',
  });
});

// 6. Reminders & scheduling (STRICTLY requires verified prescription)
app.get('/api/reminders', (req, res) => {
  const dateParam = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
    ? req.query.date
    : getTodayDateString();
  res.json({
    date: dateParam,
    reminders: getRemindersForDate(dateParam),
  });
});

app.post('/api/reminders', (req, res) => {
  const parsed = createReminderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please select a valid medicine and at least one HH:MM reminder time.' });
    return;
  }

  const medRow = db
    .prepare(`
      SELECT m.*, p.status AS prescription_status, p.id AS rx_id
      FROM medicines m
      INNER JOIN prescriptions p ON p.id = m.prescription_id
      WHERE m.id = ? AND p.user_id = ?
    `)
    .get(parsed.data.medicineId, DEMO_USER_ID) as Record<string, unknown> | undefined;

  if (!medRow) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  if (String(medRow.prescription_status) !== 'verified' || !medRow.is_verified) {
    res.status(400).json({
      error: 'Reminders can only be created from verified prescriptions. Please review and verify this prescription first.',
    });
    return;
  }

  const nowIso = new Date().toISOString();
  const createdIds: string[] = [];

  for (const time of parsed.data.times) {
    const existing = db
      .prepare('SELECT id FROM medication_schedules WHERE medicine_id = ? AND time_of_day = ? AND active = 1')
      .get(parsed.data.medicineId, time) as { id: string } | undefined;

    if (existing) {
      createdIds.push(existing.id);
      continue;
    }

    const schedId = `sched-${crypto.randomUUID().slice(0, 12)}`;
    const dosageLabel = [String(medRow.dosage || ''), String(medRow.strength || '')].filter(Boolean).join(' · ');
    db.prepare(`
      INSERT INTO medication_schedules (
        id, user_id, medicine_id, prescription_id, time_of_day, meal_context, dosage_label, active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(
      schedId,
      DEMO_USER_ID,
      parsed.data.medicineId,
      String(medRow.rx_id),
      time,
      parsed.data.mealContext || String(medRow.timing || ''),
      dosageLabel,
      nowIso,
    );
    createdIds.push(schedId);
  }

  res.status(201).json({
    createdIds,
    reminders: getRemindersForDate(getTodayDateString()),
  });
});

app.delete('/api/reminders/:id', (req, res) => {
  const result = db
    .prepare('DELETE FROM medication_schedules WHERE id = ? AND user_id = ?')
    .run(req.params.id, DEMO_USER_ID);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Reminder not found.' });
    return;
  }
  res.json({ ok: true });
});

// 7. Dose confirmation, automatic missed-dose caregiver alerts & Medication History
const caregiverSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    relationship: z.string().trim().max(60).optional().default('Family member'),
    phone: z
      .string()
      .trim()
      .optional()
      .default('')
      .refine(
        (v) => v === '' || /^\+?[0-9\s\-]{7,18}$/.test(v),
        'Please enter a valid phone number (e.g. +919876543210).',
      ),
    channel: z.enum(['sms', 'whatsapp', 'telegram']).optional().default('whatsapp'),
    telegramChatId: z.string().trim().optional().default(''),
    notifyMissed: z.boolean().optional().default(true),
    notifyDaily: z.boolean().optional().default(false),
    notifyTaken: z.boolean().optional().default(false),
    notifyUnanswered: z.boolean().optional().default(true),
    consentGranted: z.boolean().optional().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.channel === 'telegram') {
      if (!isValidChatId(data.telegramChatId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['telegramChatId'],
          message: 'Please enter a valid numeric Telegram Chat ID (e.g. -5390269701).',
        });
      }
    } else if (!data.phone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: 'Please enter a valid phone number for SMS or WhatsApp alerts.',
      });
    }
  });

function formatCaregiverRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    name: String(r.name),
    relationship: String(r.relationship || 'Family member'),
    phone: String(r.phone || ''),
    channel: String(r.channel) as 'sms' | 'whatsapp' | 'telegram',
    telegramChatId: r.telegram_chat_id ? String(r.telegram_chat_id) : null,
    notifyMissed: Boolean(r.notify_missed),
    notifyDaily: Boolean(r.notify_daily),
    notifyTaken: Boolean(r.notify_taken),
    notifyUnanswered: r.notify_unanswered === undefined ? true : Boolean(r.notify_unanswered),
    consentGranted: r.consent_granted === undefined ? true : Boolean(r.consent_granted),
    isDemo: Boolean(r.is_demo),
    createdAt: String(r.created_at),
  };
}

async function dispatchToCaregiver(cg: Record<string, unknown>, message: string) {
  const rawChannel = String(cg.channel);
  if (rawChannel === 'telegram') {
    const chatId = String(cg.telegram_chat_id || '').trim();
    const sent = await sendTelegramCaregiverAlert({ chatId, text: message });
    return {
      channel: 'telegram' as const,
      destination: chatId ? `tg:${chatId}` : 'telegram',
      sent,
    };
  }
  const channel = rawChannel === 'sms' ? ('sms' as const) : ('whatsapp' as const);
  const phone = String(cg.phone || '');
  const sent = await sendCaregiverAlert({ toPhone: phone, channel, message });
  return {
    channel,
    destination: phone,
    sent,
  };
}

async function dispatchCaregiverDoseAlerts(params: {
  eventType: 'missed_dose' | 'dose_taken';
  medicineName: string;
  strength: string;
  timeOfDay: string;
  logDate: string;
}) {
  const filterCol = params.eventType === 'missed_dose' ? 'notify_missed' : 'notify_taken';
  const caregivers = db
    .prepare(`SELECT * FROM caregivers WHERE user_id = ? AND active = 1 AND ${filterCol} = 1 AND consent_granted = 1`)
    .all(DEMO_USER_ID) as Array<Record<string, unknown>>;

  const user = getOrCreatePrimaryUser();
  const notifiedTelegramChats = new Set<string>();
  const results: Array<{ caregiverName: string; status: string; deliveryMode: string; detail: string }> = [];

  for (const cg of caregivers) {
    const message =
      params.eventType === 'missed_dose'
        ? `DawaCheck Alert: ${user.name} marked ${params.medicineName} ${params.strength} (${params.timeOfDay} dose on ${params.logDate}) as Not Taken. Please check in kindly or call when convenient.`
        : `DawaCheck Update: ${user.name} confirmed taking ${params.medicineName} ${params.strength} (${params.timeOfDay} dose on ${params.logDate}).`;
    const { channel, sent, destination } = await dispatchToCaregiver(cg, message);
    if (channel === 'telegram' && cg.telegram_chat_id) {
      notifiedTelegramChats.add(String(cg.telegram_chat_id).trim());
    }
    db.prepare(`
      INSERT INTO alert_logs (
        id, user_id, caregiver_id, caregiver_name, phone, channel, event_type,
        message, delivery_mode, status, provider_ref, detail, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `alert-${crypto.randomUUID().slice(0, 12)}`,
      DEMO_USER_ID,
      String(cg.id),
      String(cg.name),
      destination,
      channel,
      params.eventType,
      message,
      sent.deliveryMode,
      sent.status,
      sent.providerRef,
      sent.detail,
      new Date().toISOString(),
    );
    results.push({
      caregiverName: String(cg.name),
      status: sent.status,
      deliveryMode: sent.deliveryMode,
      detail: sent.detail,
    });
  }
  return { results, notifiedTelegramChats };
}

function parseHHMMMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

async function checkUnansweredDoseEscalations(now: { hhmm: string; dateStr: string }) {
  const nowMin = parseHHMMMinutes(now.hhmm);
  if (nowMin === null) return;

  const caregivers = db
    .prepare(
      "SELECT * FROM caregivers WHERE user_id = ? AND active = 1 AND consent_granted = 1 AND notify_unanswered = 1 AND channel = 'telegram' AND telegram_chat_id IS NOT NULL",
    )
    .all(DEMO_USER_ID) as Array<Record<string, unknown>>;
  if (caregivers.length === 0) return;

  const user = getOrCreatePrimaryUser();
  const pending = getRemindersForDate(now.dateStr).filter((r) => r.todayStatus === 'pending');

  for (const rem of pending) {
    const schedMin = parseHHMMMinutes(rem.timeOfDay);
    if (schedMin === null) continue;
    const overdueMin = nowMin - schedMin;
    // Escalate once between 30 minutes and 3 hours past scheduled time
    if (overdueMin < 30 || overdueMin > 180) continue;

    for (const cg of caregivers) {
      const cgId = String(cg.id);
      const alreadySent = db
        .prepare(
          'SELECT 1 FROM telegram_escalation_log WHERE schedule_id = ? AND log_date = ? AND caregiver_id = ?',
        )
        .get(rem.id, now.dateStr, cgId);
      if (alreadySent) continue;

      const message = `DawaCheck Reminder Check-In: ${user.name} has not confirmed ${rem.medicineName} ${rem.strength} (scheduled for ${rem.timeOfDay}, ${overdueMin} min ago). Please consider calling to check in.`;
      const { channel, sent, destination } = await dispatchToCaregiver(cg, message);

      if (sent.status === 'sent') {
        db.prepare(
          'INSERT OR IGNORE INTO telegram_escalation_log (schedule_id, log_date, caregiver_id, sent_at) VALUES (?, ?, ?, ?)',
        ).run(rem.id, now.dateStr, cgId, new Date().toISOString());
      }

      db.prepare(`
        INSERT INTO alert_logs (
          id, user_id, caregiver_id, caregiver_name, phone, channel, event_type,
          message, delivery_mode, status, provider_ref, detail, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'unanswered_escalation', ?, ?, ?, ?, ?, ?)
      `).run(
        `alert-${crypto.randomUUID().slice(0, 12)}`,
        DEMO_USER_ID,
        cgId,
        String(cg.name),
        destination,
        channel,
        message,
        sent.deliveryMode,
        sent.status,
        sent.providerRef,
        sent.detail,
        new Date().toISOString(),
      );
    }
  }
}

app.get('/api/caregivers', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM caregivers WHERE user_id = ? AND active = 1 ORDER BY created_at DESC')
    .all(DEMO_USER_ID) as Array<Record<string, unknown>>;
  res.json({ caregivers: rows.map(formatCaregiverRow) });
});

app.post('/api/caregivers', (req, res) => {
  const parsed = caregiverSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please check caregiver details.' });
    return;
  }
  const d = parsed.data;
  const cleanedPhone = d.phone ? d.phone.replace(/[\s\-]/g, '') : '';
  const tgChatId = d.channel === 'telegram' ? d.telegramChatId.trim() : null;
  const id = `cg-${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(`
    INSERT INTO caregivers (
      id, user_id, name, relationship, phone, channel, telegram_chat_id,
      notify_missed, notify_daily, notify_taken, notify_unanswered, consent_granted, is_demo, active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)
  `).run(
    id,
    DEMO_USER_ID,
    d.name,
    d.relationship,
    cleanedPhone,
    d.channel,
    tgChatId,
    d.notifyMissed ? 1 : 0,
    d.notifyDaily ? 1 : 0,
    d.notifyTaken ? 1 : 0,
    d.notifyUnanswered ? 1 : 0,
    d.consentGranted ? 1 : 0,
    new Date().toISOString(),
  );
  const row = db.prepare('SELECT * FROM caregivers WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ caregiver: formatCaregiverRow(row) });
});

app.patch('/api/caregivers/:id/consent', (req, res) => {
  const parsed = z
    .object({
      consentGranted: z.boolean(),
      notifyMissed: z.boolean().optional(),
      notifyTaken: z.boolean().optional(),
      notifyUnanswered: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid caregiver permission update.' });
    return;
  }
  const existing = db
    .prepare('SELECT * FROM caregivers WHERE id = ? AND user_id = ? AND active = 1')
    .get(req.params.id, DEMO_USER_ID) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Caregiver contact not found.' });
    return;
  }
  const nextMissed =
    parsed.data.notifyMissed !== undefined ? (parsed.data.notifyMissed ? 1 : 0) : Number(existing.notify_missed || 0);
  const nextTaken =
    parsed.data.notifyTaken !== undefined ? (parsed.data.notifyTaken ? 1 : 0) : Number(existing.notify_taken || 0);
  const nextUnanswered =
    parsed.data.notifyUnanswered !== undefined
      ? parsed.data.notifyUnanswered
        ? 1
        : 0
      : existing.notify_unanswered === undefined
        ? 1
        : Number(existing.notify_unanswered || 0);
  db.prepare(
    'UPDATE caregivers SET consent_granted = ?, notify_missed = ?, notify_taken = ?, notify_unanswered = ? WHERE id = ? AND user_id = ?',
  ).run(
    parsed.data.consentGranted ? 1 : 0,
    nextMissed,
    nextTaken,
    nextUnanswered,
    req.params.id,
    DEMO_USER_ID,
  );
  const updated = db.prepare('SELECT * FROM caregivers WHERE id = ?').get(req.params.id) as Record<string, unknown>;
  res.json({ caregiver: formatCaregiverRow(updated) });
});

app.delete('/api/caregivers/:id', (req, res) => {
  const result = db.prepare('DELETE FROM caregivers WHERE id = ? AND user_id = ?').run(req.params.id, DEMO_USER_ID);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Caregiver contact not found.' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/alerts/logs', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM alert_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(DEMO_USER_ID) as Array<Record<string, unknown>>;
  res.json({
    logs: rows.map((r) => ({
      id: String(r.id),
      caregiverName: String(r.caregiver_name),
      phone: String(r.phone),
      channel: String(r.channel),
      eventType: String(r.event_type),
      message: String(r.message),
      deliveryMode: String(r.delivery_mode),
      status: String(r.status),
      detail: String(r.detail || ''),
      createdAt: String(r.created_at),
    })),
  });
});

app.post('/api/alerts/test', async (req, res) => {
  const parsed = z
    .object({
      caregiverId: z.string().min(1),
      mode: z.enum(['checkin', 'unanswered_escalation']).optional().default('checkin'),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please select a caregiver contact.' });
    return;
  }
  const cg = db
    .prepare('SELECT * FROM caregivers WHERE id = ? AND user_id = ? AND active = 1')
    .get(parsed.data.caregiverId, DEMO_USER_ID) as Record<string, unknown> | undefined;
  if (!cg) {
    res.status(404).json({ error: 'Caregiver contact not found.' });
    return;
  }
  if (!cg.consent_granted) {
    res.status(403).json({
      error: 'Caregiver sharing permission is turned off. Enable consent before sending a check-in.',
    });
    return;
  }
  const user = getOrCreatePrimaryUser();
  let eventType: 'test_checkin' | 'unanswered_escalation' = 'test_checkin';
  let message = `DawaCheck check-in test for ${user.name}: Your caregiver alert channel is connected. You will receive updates if a dose is marked Not Taken, left unanswered, or confirmed (if enabled).`;

  if (parsed.data.mode === 'unanswered_escalation') {
    eventType = 'unanswered_escalation';
    const today = getTodayDateString();
    const allToday = getRemindersForDate(today);
    const sample = allToday.find((r) => r.todayStatus === 'pending') || allToday[0];
    const medName = sample?.medicineName || 'Lisinopril';
    const strength = sample?.strength || '10 mg';
    const timeOfDay = sample?.timeOfDay || '08:00';
    message = `DawaCheck Reminder Check-In: ${user.name} has not confirmed ${medName} ${strength} (scheduled for ${timeOfDay}, 30 min ago). Please consider calling to check in.`;
  }

  const { channel, sent, destination } = await dispatchToCaregiver(cg, message);

  const id = `alert-${crypto.randomUUID().slice(0, 12)}`;
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO alert_logs (
      id, user_id, caregiver_id, caregiver_name, phone, channel, event_type,
      message, delivery_mode, status, provider_ref, detail, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    DEMO_USER_ID,
    String(cg.id),
    String(cg.name),
    destination,
    channel,
    eventType,
    message,
    sent.deliveryMode,
    sent.status,
    sent.providerRef,
    sent.detail,
    nowIso,
  );

  res.json({ ok: sent.status !== 'failed', result: sent });
});

async function recordDoseConfirmation(params: {
  scheduleId: string;
  status: 'taken' | 'not_taken';
  note: string;
  confirmedVia: 'tap' | 'voice' | 'telegram';
  logDate?: string;
}) {
  const sched = db
    .prepare(`
      SELECT s.id, s.time_of_day, m.name AS medicine_name, m.strength AS medicine_strength
      FROM medication_schedules s
      INNER JOIN medicines m ON m.id = s.medicine_id
      WHERE s.id = ? AND s.user_id = ?
    `)
    .get(params.scheduleId, DEMO_USER_ID) as
    | { id: string; time_of_day: string; medicine_name: string; medicine_strength: string }
    | undefined;

  if (!sched) return null;

  const logDate = params.logDate || getTodayDateString();
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO dose_logs (id, schedule_id, user_id, log_date, status, note, confirmed_via, confirmed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (schedule_id, log_date) DO UPDATE SET
      status = excluded.status,
      note = excluded.note,
      confirmed_via = excluded.confirmed_via,
      confirmed_at = excluded.confirmed_at
  `).run(
    crypto.randomUUID(),
    params.scheduleId,
    DEMO_USER_ID,
    logDate,
    params.status,
    params.note,
    params.confirmedVia,
    nowIso,
  );

  const dispatch = await dispatchCaregiverDoseAlerts({
    eventType: params.status === 'not_taken' ? 'missed_dose' : 'dose_taken',
    medicineName: sched.medicine_name,
    strength: sched.medicine_strength,
    timeOfDay: sched.time_of_day,
    logDate,
  });
  const triggeredAlerts = dispatch.results;

  const primaryChatId = getTelegramSettings().chat_id?.trim() || '';
  if (
    params.status === 'not_taken' &&
    params.confirmedVia !== 'telegram' &&
    primaryChatId &&
    !dispatch.notifiedTelegramChats.has(primaryChatId)
  ) {
    const user = getOrCreatePrimaryUser();
    const tgAlert = await sendTelegramMissedAlert({
      userName: user.name,
      medicineName: sched.medicine_name,
      strength: sched.medicine_strength,
      timeOfDay: sched.time_of_day,
      logDate,
    });
    if (tgAlert.deliveryMode === 'live_telegram') {
      db.prepare(`
        INSERT INTO alert_logs (
          id, user_id, caregiver_id, caregiver_name, phone, channel, event_type,
          message, delivery_mode, status, provider_ref, detail, created_at
        ) VALUES (?, ?, NULL, 'Telegram Bot', 'linked-chat', 'telegram', 'missed_dose', ?, ?, ?, ?, ?, ?)
      `).run(
        `alert-${crypto.randomUUID().slice(0, 12)}`,
        DEMO_USER_ID,
        tgAlert.previewText,
        tgAlert.deliveryMode,
        tgAlert.status,
        tgAlert.providerRef,
        tgAlert.detail,
        new Date().toISOString(),
      );
    }
  }

  return { logDate, triggeredAlerts };
}

// Telegram Bot endpoints (token stays strictly in server env; zero browser token exposure)
app.get('/api/telegram/status', async (_req, res) => {
  res.json(await getTelegramConfigSummary());
});

app.post('/api/telegram/link', async (req, res) => {
  const parsed = z
    .object({
      chatId: z.string().trim().nullable(),
      chatLabel: z.string().trim().max(80).optional(),
      autoSendEnabled: z.boolean().optional(),
      timezone: z.string().trim().max(64).optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid Telegram link details.' });
    return;
  }

  if (parsed.data.chatId !== null && parsed.data.chatId !== '' && !isValidChatId(parsed.data.chatId)) {
    res.status(400).json({ error: 'Chat ID must be numeric (for example 123456789). Message /start to your bot to find it.' });
    return;
  }

  if (parsed.data.timezone !== undefined && !isValidTimezone(parsed.data.timezone)) {
    res.status(400).json({ error: 'Invalid timezone identifier.' });
    return;
  }

  saveTelegramSettings({
    chatId: parsed.data.chatId === '' ? null : parsed.data.chatId,
    chatLabel: parsed.data.chatLabel,
    autoSendEnabled: parsed.data.autoSendEnabled,
    timezone: parsed.data.timezone,
  });

  res.json({ ok: true, telegram: await getTelegramConfigSummary() });
});

app.put('/api/telegram/timezone', async (req, res) => {
  const parsed = z
    .object({
      timezone: z.string().trim().min(1).max(64),
    })
    .safeParse(req.body);

  if (!parsed.success || !isValidTimezone(parsed.data.timezone)) {
    res.status(400).json({ error: 'Please provide a valid IANA timezone (for example Asia/Kolkata).' });
    return;
  }

  const current = getTelegramSettings();
  saveTelegramSettings({
    chatId: current.chat_id,
    timezone: parsed.data.timezone,
  });

  res.json({ ok: true, timezone: parsed.data.timezone, telegram: await getTelegramConfigSummary() });
});

app.post('/api/telegram/sync', async (_req, res) => {
  const result = await processTelegramUpdates(async (scheduleId, status) => {
    const out = await recordDoseConfirmation({
      scheduleId,
      status,
      note: 'Confirmed via Telegram button',
      confirmedVia: 'telegram',
    });
    return Boolean(out);
  });
  res.json({
    ok: true,
    processed: result.processed,
    seenCount: result.seenCount,
    busy: result.busy || false,
    error: result.error || null,
    webhookActive: result.webhookActive || false,
    diagnostics: getTelegramPollDiagnostics(),
    telegram: await getTelegramConfigSummary(),
  });
});

app.post('/api/telegram/test', async (req, res) => {
  const parsed = z
    .object({
      scheduleId: z.string().trim().optional(),
      language: langSchema.optional(),
    })
    .safeParse(req.body || {});

  const user = getOrCreatePrimaryUser();
  const lang: SupportedLang = parsed.success && parsed.data.language
    ? parsed.data.language
    : ((langSchema.safeParse(user.preferred_language).success ? user.preferred_language : 'en') as SupportedLang);

  const today = getTodayDateString();
  const allToday = getRemindersForDate(today);
  const chosen =
    (parsed.success && parsed.data.scheduleId
      ? allToday.find((r) => r.id === parsed.data.scheduleId)
      : undefined) ||
    allToday.find((r) => r.todayStatus === 'pending') ||
    allToday[0];

  const payload = chosen
    ? {
        scheduleId: chosen.id,
        medicineName: chosen.medicineName,
        strength: chosen.strength,
        dosage: chosen.dosage,
        mealContext: chosen.mealContext || chosen.timing,
        timeOfDay: chosen.timeOfDay,
        lang,
      }
    : {
        scheduleId: 'demo-preview',
        medicineName: 'Lisinopril',
        strength: '10mg',
        dosage: '1 tablet',
        mealContext: 'With water',
        timeOfDay: '08:00',
        lang,
      };

  const sent = await sendTelegramReminder(payload);

  db.prepare(`
    INSERT INTO alert_logs (
      id, user_id, caregiver_id, caregiver_name, phone, channel, event_type,
      message, delivery_mode, status, provider_ref, detail, created_at
    ) VALUES (?, ?, NULL, 'Telegram Bot', 'linked-chat', 'telegram', 'telegram_reminder', ?, ?, ?, ?, ?, ?)
  `).run(
    `alert-${crypto.randomUUID().slice(0, 12)}`,
    DEMO_USER_ID,
    sent.previewText,
    sent.deliveryMode,
    sent.status,
    sent.providerRef,
    sent.detail,
    new Date().toISOString(),
  );

  res.json({ ok: sent.status !== 'failed', result: sent, reminder: chosen || null });
});

app.post('/api/doses/confirm', async (req, res) => {
  const parsed = confirmDoseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid dose confirmation details.' });
    return;
  }

  const outcome = await recordDoseConfirmation({
    scheduleId: parsed.data.scheduleId,
    status: parsed.data.status,
    note: parsed.data.note,
    confirmedVia: parsed.data.confirmedVia,
    logDate: parsed.data.logDate,
  });

  if (!outcome) {
    res.status(404).json({ error: 'Reminder schedule not found.' });
    return;
  }

  res.json({
    ok: true,
    logDate: outcome.logDate,
    status: parsed.data.status,
    alertsTriggered: outcome.triggeredAlerts,
    reminders: getRemindersForDate(outcome.logDate),
  });
});

app.get('/api/history', (req, res) => {
  const range = req.query.range === 'daily' ? 'daily' : 'weekly';
  const startDate = range === 'daily' ? getTodayDateString() : getPastDateString(6);

  const logs = db
    .prepare(`
      SELECT
        d.id, d.schedule_id, d.log_date, d.status, d.note, d.confirmed_via, d.confirmed_at,
        s.time_of_day, s.meal_context, s.dosage_label,
        m.name AS medicine_name, m.strength AS medicine_strength
      FROM dose_logs d
      INNER JOIN medication_schedules s ON s.id = d.schedule_id
      INNER JOIN medicines m ON m.id = s.medicine_id
      WHERE d.user_id = ? AND d.log_date >= ?
      ORDER BY d.log_date DESC, s.time_of_day DESC
    `)
    .all(DEMO_USER_ID, startDate) as Array<Record<string, unknown>>;

  const formattedLogs = logs.map((r) => ({
    id: String(r.id),
    scheduleId: String(r.schedule_id),
    logDate: String(r.log_date),
    status: String(r.status) as 'taken' | 'not_taken',
    note: String(r.note || ''),
    confirmedVia: String(r.confirmed_via || 'tap'),
    confirmedAt: String(r.confirmed_at),
    timeOfDay: String(r.time_of_day),
    mealContext: String(r.meal_context || ''),
    dosageLabel: String(r.dosage_label || ''),
    medicineName: String(r.medicine_name),
    strength: String(r.medicine_strength || ''),
  }));

  const taken = formattedLogs.filter((l) => l.status === 'taken').length;
  const missed = formattedLogs.filter((l) => l.status === 'not_taken').length;
  const total = formattedLogs.length;

  // Daily breakdown for weekly bar summary
  const daysBack = range === 'daily' ? 0 : 6;
  const dailySummary: Array<{ date: string; taken: number; missed: number; total: number }> = [];
  for (let i = daysBack; i >= 0; i--) {
    const dt = getPastDateString(i);
    const matching = formattedLogs.filter((l) => l.logDate === dt);
    dailySummary.push({
      date: dt,
      taken: matching.filter((l) => l.status === 'taken').length,
      missed: matching.filter((l) => l.status === 'not_taken').length,
      total: matching.length,
    });
  }

  res.json({
    range,
    startDate,
    summary: {
      taken,
      missed,
      total,
      adherencePercent: total > 0 ? Math.round((taken / total) * 100) : 0,
    },
    dailySummary,
    logs: formattedLogs,
  });
});

// 8. Voice generation (Sarvam Bulbul TTS) & optional STT (Sarvam Saaras)
app.post('/api/voice/generate', async (req, res) => {
  const parsed = z
    .object({
      text: z.string().trim().min(1).max(2000),
      language: langSchema.optional().default('en'),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid reminder text and language.' });
    return;
  }

  const audio = await generateVoiceReminder(parsed.data.text, parsed.data.language);
  res.json(audio);
});

app.post('/api/voice/transcribe', uploadAudio.single('file'), async (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Please record or attach an audio clip.' });
    return;
  }
  const langParam = typeof req.body?.language === 'string' ? req.body.language : 'en';
  const lang: SupportedLang = langSchema.safeParse(langParam).success ? (langParam as SupportedLang) : 'en';

  const result = await transcribeAudioCommand(file.buffer, file.originalname || 'voice.webm', file.mimetype, lang);
  res.json(result);
});

// Multer & generic API error handler
app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    res.status(400).json({ error: `Upload error: ${err.message}` });
    return;
  }
  if (err) {
    res.status(500).json({ error: err.message || 'Internal server error.' });
    return;
  }
  next();
});

async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DawaCheck running at http://localhost:${PORT} (Sarvam mode: ${getSarvamConfigSummary().mode})`);
    startTelegramBackgroundWorkers({
      getPendingDueReminders: (hhmm, dateStr) =>
        getRemindersForDate(dateStr)
          .filter((r) => r.todayStatus === 'pending' && r.timeOfDay === hhmm)
          .map((r) => ({
            id: r.id,
            medicineName: r.medicineName,
            strength: r.strength,
            dosage: r.dosage,
            mealContext: r.mealContext || r.timing,
            timeOfDay: r.timeOfDay,
          })),
      getUserLang: () => {
        const u = getOrCreatePrimaryUser();
        return (langSchema.safeParse(u.preferred_language).success ? u.preferred_language : 'en') as SupportedLang;
      },
      getTodayDate: getTodayDateString,
      onDoseAction: async (scheduleId, status) => {
        const out = await recordDoseConfirmation({
          scheduleId,
          status,
          note: 'Confirmed via Telegram button',
          confirmedVia: 'telegram',
        });
        return Boolean(out);
      },
      onLoggedSend: ({ result }) => {
        db.prepare(`
          INSERT INTO alert_logs (
            id, user_id, caregiver_id, caregiver_name, phone, channel, event_type,
            message, delivery_mode, status, provider_ref, detail, created_at
          ) VALUES (?, ?, NULL, 'Telegram Bot', 'linked-chat', 'telegram', 'telegram_auto_reminder', ?, ?, ?, ?, ?, ?)
        `).run(
          `alert-${crypto.randomUUID().slice(0, 12)}`,
          DEMO_USER_ID,
          result.previewText,
          result.deliveryMode,
          result.status,
          result.providerRef,
          result.detail,
          new Date().toISOString(),
        );
      },
      onCheckEscalations: async ({ hhmm, dateStr }) => {
        await checkUnansweredDoseEscalations({ hhmm, dateStr });
      },
    });
  });
}

startServer();
