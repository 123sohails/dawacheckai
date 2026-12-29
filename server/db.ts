import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SAMPLE_PRESCRIPTIONS } from './sampleData.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'dawacheck.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      preferred_language TEXT NOT NULL DEFAULT 'en',
      is_demo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS prescriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      clinic_name TEXT NOT NULL DEFAULT '',
      doctor_name TEXT NOT NULL DEFAULT '',
      patient_label TEXT NOT NULL DEFAULT 'Synthetic Demo Patient',
      file_name TEXT NOT NULL,
      stored_path TEXT,
      preview_url TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1,
      sample_id TEXT,
      status TEXT NOT NULL DEFAULT 'uploaded',
      extraction_mode TEXT,
      extraction_note TEXT,
      raw_text TEXT NOT NULL DEFAULT '',
      verified_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS medicines (
      id TEXT PRIMARY KEY,
      prescription_id TEXT NOT NULL,
      name TEXT NOT NULL,
      strength TEXT NOT NULL DEFAULT '',
      dosage TEXT NOT NULL DEFAULT '',
      frequency TEXT NOT NULL DEFAULT '',
      timing TEXT NOT NULL DEFAULT '',
      duration TEXT NOT NULL DEFAULT '',
      instructions TEXT NOT NULL DEFAULT '',
      needs_review INTEGER NOT NULL DEFAULT 0,
      review_reason TEXT NOT NULL DEFAULT '',
      suggested_times TEXT NOT NULL DEFAULT '[]',
      confidence REAL NOT NULL DEFAULT 0,
      is_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS medication_schedules (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      medicine_id TEXT NOT NULL,
      prescription_id TEXT NOT NULL,
      time_of_day TEXT NOT NULL,
      meal_context TEXT NOT NULL DEFAULT '',
      dosage_label TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (medicine_id) REFERENCES medicines(id) ON DELETE CASCADE,
      FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS dose_logs (
      id TEXT PRIMARY KEY,
      schedule_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      log_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('taken', 'not_taken')),
      note TEXT NOT NULL DEFAULT '',
      confirmed_via TEXT NOT NULL DEFAULT 'tap',
      confirmed_at TEXT NOT NULL,
      FOREIGN KEY (schedule_id) REFERENCES medication_schedules(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE (schedule_id, log_date)
    );

    CREATE TABLE IF NOT EXISTS caregivers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      relationship TEXT NOT NULL DEFAULT 'Family member',
      phone TEXT NOT NULL DEFAULT '',
      channel TEXT NOT NULL CHECK (channel IN ('sms', 'whatsapp', 'telegram')) DEFAULT 'sms',
      telegram_chat_id TEXT,
      notify_missed INTEGER NOT NULL DEFAULT 1,
      notify_daily INTEGER NOT NULL DEFAULT 0,
      notify_taken INTEGER NOT NULL DEFAULT 0,
      notify_unanswered INTEGER NOT NULL DEFAULT 1,
      consent_granted INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS alert_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      caregiver_id TEXT,
      caregiver_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      channel TEXT NOT NULL,
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      delivery_mode TEXT NOT NULL,
      status TEXT NOT NULL,
      provider_ref TEXT,
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS telegram_settings (
      user_id TEXT PRIMARY KEY,
      chat_id TEXT,
      chat_label TEXT NOT NULL DEFAULT '',
      auto_send_enabled INTEGER NOT NULL DEFAULT 1,
      last_update_id INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS telegram_dispatch_log (
      schedule_id TEXT NOT NULL,
      log_date TEXT NOT NULL,
      sent_at TEXT NOT NULL,
      PRIMARY KEY (schedule_id, log_date),
      FOREIGN KEY (schedule_id) REFERENCES medication_schedules(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS telegram_escalation_log (
      schedule_id TEXT NOT NULL,
      log_date TEXT NOT NULL,
      caregiver_id TEXT NOT NULL,
      sent_at TEXT NOT NULL,
      PRIMARY KEY (schedule_id, log_date, caregiver_id),
      FOREIGN KEY (schedule_id) REFERENCES medication_schedules(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agent_pending_actions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      tool_name TEXT NOT NULL CHECK (tool_name IN ('prepare_reminder', 'mark_dose', 'notify_caregiver')),
      summary TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'expired')),
      language TEXT NOT NULL DEFAULT 'en',
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      resolved_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agent_audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      mode TEXT NOT NULL,
      language TEXT NOT NULL,
      status TEXT NOT NULL,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  runMigrations();
  seedDemoDataIfEmpty();
}

function runMigrations() {
  const cols = db.prepare('PRAGMA table_info(medicines)').all() as Array<{ name: string }>;
  const existing = new Set(cols.map((c) => c.name));

  if (!existing.has('original_extracted_json')) {
    db.exec("ALTER TABLE medicines ADD COLUMN original_extracted_json TEXT NOT NULL DEFAULT '{}';");
  }
  if (!existing.has('field_statuses_json')) {
    db.exec("ALTER TABLE medicines ADD COLUMN field_statuses_json TEXT NOT NULL DEFAULT '{}';");
  }

  const cgCols = db.prepare('PRAGMA table_info(caregivers)').all() as Array<{ name: string }>;
  const cgExisting = new Set(cgCols.map((c) => c.name));
  if (!cgExisting.has('consent_granted')) {
    db.exec('ALTER TABLE caregivers ADD COLUMN consent_granted INTEGER NOT NULL DEFAULT 1;');
  }

  const cgSchemaRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'caregivers'")
    .get() as { sql?: string } | undefined;
  if (cgSchemaRow?.sql && !cgSchemaRow.sql.includes("'telegram'")) {
    db.exec('BEGIN TRANSACTION;');
    try {
      db.exec(`
        CREATE TABLE caregivers_new (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          name TEXT NOT NULL,
          relationship TEXT NOT NULL DEFAULT 'Family member',
          phone TEXT NOT NULL DEFAULT '',
          channel TEXT NOT NULL CHECK (channel IN ('sms', 'whatsapp', 'telegram')) DEFAULT 'sms',
          telegram_chat_id TEXT,
          notify_missed INTEGER NOT NULL DEFAULT 1,
          notify_daily INTEGER NOT NULL DEFAULT 0,
          notify_taken INTEGER NOT NULL DEFAULT 0,
          notify_unanswered INTEGER NOT NULL DEFAULT 1,
          consent_granted INTEGER NOT NULL DEFAULT 1,
          is_demo INTEGER NOT NULL DEFAULT 0,
          active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        INSERT INTO caregivers_new (
          id, user_id, name, relationship, phone, channel, telegram_chat_id,
          notify_missed, notify_daily, notify_taken, notify_unanswered,
          consent_granted, is_demo, active, created_at
        )
        SELECT
          id, user_id, name, relationship, phone, channel, NULL,
          notify_missed, notify_daily, 0, 1,
          consent_granted, is_demo, active, created_at
        FROM caregivers;
        DROP TABLE caregivers;
        ALTER TABLE caregivers_new RENAME TO caregivers;
      `);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  } else {
    if (!cgExisting.has('telegram_chat_id')) {
      db.exec('ALTER TABLE caregivers ADD COLUMN telegram_chat_id TEXT;');
    }
    if (!cgExisting.has('notify_taken')) {
      db.exec('ALTER TABLE caregivers ADD COLUMN notify_taken INTEGER NOT NULL DEFAULT 0;');
    }
    if (!cgExisting.has('notify_unanswered')) {
      db.exec('ALTER TABLE caregivers ADD COLUMN notify_unanswered INTEGER NOT NULL DEFAULT 1;');
    }
  }

  const tgCols = db.prepare('PRAGMA table_info(telegram_settings)').all() as Array<{ name: string }>;
  const tgExisting = new Set(tgCols.map((c) => c.name));
  if (!tgExisting.has('timezone')) {
    db.exec("ALTER TABLE telegram_settings ADD COLUMN timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata';");
  }
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPastDateString(daysAgo: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - daysAgo);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DEMO_USER_ID = 'user-demo-primary';

function seedDemoDataIfEmpty() {
  const existingUser = db.prepare('SELECT id FROM users WHERE id = ?').get(DEMO_USER_ID) as { id: string } | undefined;
  const nowIso = new Date().toISOString();

  if (!existingUser) {
    db.prepare(
      'INSERT INTO users (id, name, preferred_language, is_demo, created_at) VALUES (?, ?, ?, 1, ?)',
    ).run(DEMO_USER_ID, 'Lakshmi & Ramesh', 'en', nowIso);
  }

  const rxCount = db.prepare('SELECT COUNT(*) as count FROM prescriptions WHERE user_id = ?').get(DEMO_USER_ID) as {
    count: number;
  };
  if (rxCount.count > 0) return;

  // Seed one verified synthetic prescription so judges can immediately explore Dashboard, Medicines, Reminders & History
  const sample = SAMPLE_PRESCRIPTIONS[0];
  const rxId = 'rx-demo-greenleaf';
  db.prepare(`
    INSERT INTO prescriptions (
      id, user_id, title, clinic_name, doctor_name, patient_label,
      file_name, stored_path, preview_url, mime_type, is_demo, sample_id,
      status, extraction_mode, extraction_note, raw_text, verified_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, 'image/jpeg', 1, ?, 'verified', 'demo_mode', ?, ?, ?, ?)
  `).run(
    rxId,
    DEMO_USER_ID,
    sample.title,
    sample.clinicName,
    sample.doctorName,
    sample.patientLabel,
    'greenleaf_synthetic_sample.jpg',
    sample.previewUrl,
    sample.id,
    'DEMO MODE — Pre-loaded synthetic sample prescription for immediate exploration.',
    sample.rawText,
    nowIso,
    nowIso,
  );

  const scheduleEntries: Array<{ id: string; medicineId: string; time: string; meal: string; dosage: string }> = [];

  for (let i = 0; i < sample.medicines.length; i++) {
    const med = sample.medicines[i];
    const medId = `med-demo-${i + 1}`;
    db.prepare(`
      INSERT INTO medicines (
        id, prescription_id, name, strength, dosage, frequency, timing, duration,
        instructions, needs_review, review_reason, suggested_times, confidence, is_verified, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', ?, ?, 1, ?)
    `).run(
      medId,
      rxId,
      med.name,
      med.strength,
      med.dosage,
      med.frequency,
      med.timing,
      med.duration,
      med.instructions,
      JSON.stringify(med.suggestedTimes),
      med.confidence,
      nowIso,
    );

    med.suggestedTimes.forEach((time, tIdx) => {
      const schedId = `sched-demo-${i + 1}-${tIdx + 1}`;
      const mealLabel = med.timing.toLowerCase().includes('meal')
        ? tIdx === 0
          ? 'With breakfast'
          : 'With dinner'
        : med.timing;
      db.prepare(`
        INSERT INTO medication_schedules (
          id, user_id, medicine_id, prescription_id, time_of_day, meal_context, dosage_label, active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(schedId, DEMO_USER_ID, medId, rxId, time, mealLabel, `${med.dosage} · ${med.strength}`, nowIso);

      scheduleEntries.push({
        id: schedId,
        medicineId: medId,
        time,
        meal: mealLabel,
        dosage: `${med.dosage} · ${med.strength}`,
      });
    });
  }

  // Seed 6 days of synthetic dose history + 1 taken morning dose today
  const today = getTodayDateString();
  const morningSched = scheduleEntries[0];
  if (morningSched) {
    db.prepare(`
      INSERT OR IGNORE INTO dose_logs (id, schedule_id, user_id, log_date, status, note, confirmed_via, confirmed_at)
      VALUES (?, ?, ?, ?, 'taken', 'Confirmed with morning tea (synthetic demo entry)', 'tap', ?)
    `).run(crypto.randomUUID(), morningSched.id, DEMO_USER_ID, today, `${today}T08:08:00.000Z`);
  }

  for (let daysAgo = 1; daysAgo <= 6; daysAgo++) {
    const dateStr = getPastDateString(daysAgo);
    scheduleEntries.forEach((sched, idx) => {
      // One realistic missed dose to show clear adherence summaries
      const status = daysAgo === 3 && idx === 1 ? 'not_taken' : 'taken';
      const note =
        status === 'not_taken'
          ? 'Missed evening dose (synthetic demo entry)'
          : 'Confirmed on schedule (synthetic demo entry)';
      db.prepare(`
        INSERT OR IGNORE INTO dose_logs (id, schedule_id, user_id, log_date, status, note, confirmed_via, confirmed_at)
        VALUES (?, ?, ?, ?, ?, ?, 'tap', ?)
      `).run(crypto.randomUUID(), sched.id, DEMO_USER_ID, dateStr, status, note, `${dateStr}T${sched.time}:00.000Z`);
    });
  }

  const cgCount = db.prepare('SELECT COUNT(*) as count FROM caregivers WHERE user_id = ?').get(DEMO_USER_ID) as {
    count: number;
  };
  if (cgCount.count === 0) {
    db.prepare(`
      INSERT INTO caregivers (id, user_id, name, relationship, phone, channel, notify_missed, notify_daily, is_demo, active, created_at)
      VALUES (?, ?, ?, ?, ?, 'whatsapp', 1, 0, 1, 1, ?)
    `).run('cg-demo-priya', DEMO_USER_ID, 'Priya (Demo Contact)', 'Daughter', '+919000000000', nowIso);
  }
}

export function getOrCreatePrimaryUser() {
  return db
    .prepare('SELECT id, name, preferred_language, is_demo, created_at FROM users WHERE id = ?')
    .get(DEMO_USER_ID) as {
    id: string;
    name: string;
    preferred_language: string;
    is_demo: number;
    created_at: string;
  };
}
