import { db, DEMO_USER_ID } from './db.ts';
import type { SupportedLang } from './medicineReference.ts';
import { generateVoiceReminder, isSarvamConfigured } from './sarvam.ts';

const TELEGRAM_API_BASE = 'https://api.telegram.org';
const CHAT_ID_PATTERN = /^-?\d{4,20}$/;

export interface TelegramSettingsRow {
  user_id: string;
  chat_id: string | null;
  chat_label: string;
  auto_send_enabled: number;
  last_update_id: number;
  timezone: string;
  updated_at: string;
}

export interface TelegramSendResult {
  deliveryMode: 'live_telegram' | 'demo_mode';
  status: 'sent' | 'simulated' | 'failed';
  providerRef: string | null;
  voiceSent: boolean;
  previewText: string;
  detail: string;
}

let cachedBotUsername: string | null = null;
let cachedBotFetchAt = 0;

export function isTelegramConfigured(): boolean {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  return Boolean(token && /^\d+:[A-Za-z0-9_-]{20,}$/.test(token));
}

function getBotToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

export function isValidChatId(value: string): boolean {
  return CHAT_ID_PATTERN.test(value.trim());
}

export function isValidTimezone(tz: string): boolean {
  const trimmed = tz.trim();
  if (!trimmed || trimmed.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function getNowPartsInTimezone(tz: string): { hhmm: string; dateStr: string } {
  const safeTz = isValidTimezone(tz) ? tz.trim() : 'Asia/Kolkata';
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(new Date());
  const pick = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const rawHour = pick('hour');
  const hour = rawHour === '24' ? '00' : rawHour;
  return {
    dateStr: `${pick('year')}-${pick('month')}-${pick('day')}`,
    hhmm: `${hour}:${pick('minute')}`,
  };
}

function getDefaultTimezone(): string {
  const envTz = (process.env.APP_TIMEZONE || '').trim();
  return isValidTimezone(envTz) ? envTz : 'Asia/Kolkata';
}

export function getTelegramSettings(): TelegramSettingsRow {
  const row = db
    .prepare('SELECT * FROM telegram_settings WHERE user_id = ?')
    .get(DEMO_USER_ID) as TelegramSettingsRow | undefined;

  if (row) {
    return {
      ...row,
      timezone: isValidTimezone(row.timezone || '') ? row.timezone : getDefaultTimezone(),
    };
  }

  const envChat = (process.env.TELEGRAM_DEFAULT_CHAT_ID || '').trim();
  const initialChatId = isValidChatId(envChat) ? envChat : null;
  const initialTimezone = getDefaultTimezone();
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO telegram_settings (user_id, chat_id, chat_label, auto_send_enabled, last_update_id, timezone, updated_at)
    VALUES (?, ?, ?, 1, 0, ?, ?)
  `).run(DEMO_USER_ID, initialChatId, initialChatId ? 'Default chat' : '', initialTimezone, nowIso);

  return {
    user_id: DEMO_USER_ID,
    chat_id: initialChatId,
    chat_label: initialChatId ? 'Default chat' : '',
    auto_send_enabled: 1,
    last_update_id: 0,
    timezone: initialTimezone,
    updated_at: nowIso,
  };
}

export function saveTelegramSettings(params: {
  chatId: string | null;
  chatLabel?: string;
  autoSendEnabled?: boolean;
  timezone?: string;
}) {
  const current = getTelegramSettings();
  const nextChat = params.chatId === null ? null : params.chatId.trim();
  if (nextChat !== null && !isValidChatId(nextChat)) {
    throw new Error('Chat ID must be numeric (e.g. 123456789).');
  }
  if (params.timezone !== undefined && !isValidTimezone(params.timezone)) {
    throw new Error('Invalid IANA timezone identifier.');
  }
  const nextLabel =
    params.chatLabel !== undefined ? params.chatLabel.trim().slice(0, 80) : current.chat_label;
  const nextAuto =
    params.autoSendEnabled !== undefined ? (params.autoSendEnabled ? 1 : 0) : current.auto_send_enabled;
  const nextTimezone =
    params.timezone !== undefined ? params.timezone.trim() : current.timezone;

  db.prepare(`
    UPDATE telegram_settings
    SET chat_id = ?, chat_label = ?, auto_send_enabled = ?, timezone = ?, updated_at = ?
    WHERE user_id = ?
  `).run(nextChat, nextChat ? nextLabel : '', nextAuto, nextTimezone, new Date().toISOString(), DEMO_USER_ID);

  return getTelegramSettings();
}

async function telegramPost(method: string, payload: Record<string, unknown>, timeoutMs = 10000) {
  const token = getBotToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${TELEGRAM_API_BASE}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: unknown;
    };
    if (!res.ok || !data.ok) {
      throw new Error(data.description || `Telegram HTTP ${res.status}`);
    }
    return data.result;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchBotUsername(): Promise<string | null> {
  if (!isTelegramConfigured()) return null;
  if (cachedBotUsername && Date.now() - cachedBotFetchAt < 10 * 60 * 1000) {
    return cachedBotUsername;
  }
  try {
    const result = (await telegramPost('getMe', {}, 6000)) as { username?: string };
    cachedBotUsername = result?.username || null;
    cachedBotFetchAt = Date.now();
    return cachedBotUsername;
  } catch {
    return cachedBotUsername;
  }
}

export async function getTelegramConfigSummary() {
  const configured = isTelegramConfigured();
  const settings = getTelegramSettings();
  const botUsername = configured ? await fetchBotUsername() : null;
  return {
    configured,
    mode: configured ? ('live' as const) : ('demo' as const),
    botUsername,
    linked: Boolean(settings.chat_id),
    chatIdMasked: settings.chat_id
      ? `${settings.chat_id.slice(0, 3)}••••${settings.chat_id.slice(-2)}`
      : null,
    chatLabel: settings.chat_label || '',
    autoSendEnabled: Boolean(settings.auto_send_enabled),
    timezone: settings.timezone,
  };
}

function buildReminderCopy(params: {
  medicineName: string;
  strength: string;
  dosage: string;
  mealContext: string;
  timeOfDay: string;
  lang: SupportedLang;
}): { text: string; spoken: string; takenLabel: string; notTakenLabel: string } {
  const doseLine = [params.dosage, params.mealContext].filter(Boolean).join(' · ');

  if (params.lang === 'hi') {
    return {
      text: `DawaCheck रिमाइंडर (${params.timeOfDay})\n\nअब ${params.medicineName} ${params.strength} लेने का समय हो गया है।\n${doseLine}\n\nनीचे बटन दबाकर पुष्टि करें:`,
      spoken: `आपके डॉक्टर के निर्देशानुसार अब ${params.medicineName} ${params.strength} लेने का समय हो गया है। ${doseLine}.`,
      takenLabel: '✓ ले ली (Taken)',
      notTakenLabel: '✗ नहीं ली (Not Taken)',
    };
  }
  if (params.lang === 'te') {
    return {
      text: `DawaCheck రిమైండర్ (${params.timeOfDay})\n\nఇప్పుడు ${params.medicineName} ${params.strength} తీసుకునే సమయం అయింది.\n${doseLine}\n\nదయచేసి కింద నిర్ధారించండి:`,
      spoken: `మీ వైద్యుడు చెప్పిన విధంగా ఇప్పుడు ${params.medicineName} ${params.strength} తీసుకునే సమయం అయింది. ${doseLine}.`,
      takenLabel: '✓ వేసుకున్నాను (Taken)',
      notTakenLabel: '✗ వేసుకోలేదు (Not Taken)',
    };
  }
  return {
    text: `DawaCheck Reminder (${params.timeOfDay})\n\nIt is time to take ${params.medicineName} ${params.strength}.\n${doseLine}\n\nTap below to confirm:`,
    spoken: `It is time to take your ${params.medicineName} ${params.strength}. ${doseLine}.`,
    takenLabel: '✓ Taken',
    notTakenLabel: '✗ Not Taken',
  };
}

export async function sendTelegramReminder(params: {
  chatId?: string | null;
  scheduleId: string;
  medicineName: string;
  strength: string;
  dosage: string;
  mealContext: string;
  timeOfDay: string;
  lang: SupportedLang;
}): Promise<TelegramSendResult> {
  const copy = buildReminderCopy(params);
  const settings = getTelegramSettings();
  const targetChatId = (params.chatId ?? settings.chat_id ?? '').trim();

  if (!isTelegramConfigured()) {
    return {
      deliveryMode: 'demo_mode',
      status: 'simulated',
      providerRef: null,
      voiceSent: false,
      previewText: copy.text,
      detail:
        'DEMO MODE — Simulated Telegram reminder with Taken / Not Taken buttons. Set TELEGRAM_BOT_TOKEN in server environment variables for live phone delivery.',
    };
  }

  if (!targetChatId || !isValidChatId(targetChatId)) {
    return {
      deliveryMode: 'live_telegram',
      status: 'failed',
      providerRef: null,
      voiceSent: false,
      previewText: copy.text,
      detail: 'No Telegram chat linked yet. Message your bot /start or save your Chat ID in Settings.',
    };
  }

  try {
    const sent = (await telegramPost('sendMessage', {
      chat_id: targetChatId,
      text: copy.text,
      reply_markup: {
        inline_keyboard: [
          [
            { text: copy.takenLabel, callback_data: `taken:${params.scheduleId}` },
            { text: copy.notTakenLabel, callback_data: `not_taken:${params.scheduleId}` },
          ],
        ],
      },
    })) as { message_id?: number };

    let voiceSent = false;
    if (isSarvamConfigured()) {
      try {
        const audio = await generateVoiceReminder(copy.spoken, params.lang);
        if (audio.audioBase64) {
          const wavBuffer = Buffer.from(audio.audioBase64, 'base64');
          const form = new FormData();
          form.append('chat_id', targetChatId);
          form.append('title', `${params.medicineName} reminder`);
          form.append('audio', new Blob([new Uint8Array(wavBuffer)], { type: 'audio/wav' }), 'reminder.wav');

          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 15000);
          try {
            const voiceRes = await fetch(`${TELEGRAM_API_BASE}/bot${getBotToken()}/sendAudio`, {
              method: 'POST',
              body: form,
              signal: controller.signal,
            });
            voiceSent = voiceRes.ok;
          } finally {
            clearTimeout(timer);
          }
        }
      } catch {
        voiceSent = false;
      }
    }

    return {
      deliveryMode: 'live_telegram',
      status: 'sent',
      providerRef: sent?.message_id ? String(sent.message_id) : null,
      voiceSent,
      previewText: copy.text,
      detail: voiceSent
        ? 'Sent to Telegram with Taken/Not Taken buttons and Sarvam Bulbul voice audio.'
        : 'Sent to Telegram with interactive Taken/Not Taken buttons.',
    };
  } catch (err) {
    return {
      deliveryMode: 'live_telegram',
      status: 'failed',
      providerRef: null,
      voiceSent: false,
      previewText: copy.text,
      detail: err instanceof Error ? err.message : 'Unable to send Telegram message.',
    };
  }
}

export async function sendTelegramMissedAlert(params: {
  userName: string;
  medicineName: string;
  strength: string;
  timeOfDay: string;
  logDate: string;
}): Promise<TelegramSendResult> {
  const settings = getTelegramSettings();
  const text = `DawaCheck Check-In: ${params.userName} marked ${params.medicineName} ${params.strength} (${params.timeOfDay} on ${params.logDate}) as Not Taken.`;

  if (!isTelegramConfigured() || !settings.chat_id) {
    return {
      deliveryMode: 'demo_mode',
      status: 'simulated',
      providerRef: null,
      voiceSent: false,
      previewText: text,
      detail: 'DEMO MODE — Telegram check-in alert simulated.',
    };
  }

  try {
    const sent = (await telegramPost('sendMessage', {
      chat_id: settings.chat_id,
      text,
    })) as { message_id?: number };
    return {
      deliveryMode: 'live_telegram',
      status: 'sent',
      providerRef: sent?.message_id ? String(sent.message_id) : null,
      voiceSent: false,
      previewText: text,
      detail: 'Missed-dose check-in delivered via Telegram.',
    };
  } catch (err) {
    return {
      deliveryMode: 'live_telegram',
      status: 'failed',
      providerRef: null,
      voiceSent: false,
      previewText: text,
      detail: err instanceof Error ? err.message : 'Telegram alert delivery failed.',
    };
  }
}

export async function sendTelegramCaregiverAlert(params: {
  chatId: string;
  text: string;
}): Promise<TelegramSendResult> {
  const cleanChatId = params.chatId.trim();
  if (!isValidChatId(cleanChatId)) {
    return {
      deliveryMode: 'demo_mode',
      status: 'failed',
      providerRef: null,
      voiceSent: false,
      previewText: params.text,
      detail: 'Invalid Telegram Chat ID (must be numeric, e.g. -5390269701).',
    };
  }

  if (!isTelegramConfigured()) {
    return {
      deliveryMode: 'demo_mode',
      status: 'simulated',
      providerRef: null,
      voiceSent: false,
      previewText: params.text,
      detail: 'DEMO MODE — Add TELEGRAM_BOT_TOKEN in Secrets for live Telegram caregiver alerts.',
    };
  }

  try {
    const sent = (await telegramPost('sendMessage', {
      chat_id: cleanChatId,
      text: params.text,
    })) as { message_id?: number };
    return {
      deliveryMode: 'live_telegram',
      status: 'sent',
      providerRef: sent?.message_id ? String(sent.message_id) : null,
      voiceSent: false,
      previewText: params.text,
      detail: 'Caregiver alert delivered live via Telegram.',
    };
  } catch (err) {
    return {
      deliveryMode: 'live_telegram',
      status: 'failed',
      providerRef: null,
      voiceSent: false,
      previewText: params.text,
      detail: sanitizeTelegramError(err),
    };
  }
}

interface TelegramChat {
  id: number;
  type?: string;
  first_name?: string;
  username?: string;
  title?: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    text?: string;
    chat?: TelegramChat;
  };
  channel_post?: {
    text?: string;
    chat?: TelegramChat;
  };
  my_chat_member?: {
    chat?: TelegramChat;
    new_chat_member?: {
      status?: string;
    };
  };
  callback_query?: {
    id: string;
    data?: string;
    message?: {
      message_id: number;
      text?: string;
      chat?: { id: number };
    };
  };
}

let pollingActive = false;
let lastPollError: string | null = null;
let lastPollAt: string | null = null;
let lastSeenCount = 0;

function sanitizeTelegramError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown Telegram error');
  return raw.replace(/\b\d+:[A-Za-z0-9_-]{20,}\b/g, '[redacted]').slice(0, 200);
}

export function getTelegramPollDiagnostics() {
  return {
    lastPollAt,
    lastPollError,
    lastSeenCount,
  };
}

export async function processTelegramUpdates(
  onDoseAction: (scheduleId: string, status: 'taken' | 'not_taken') => Promise<boolean>,
): Promise<{
  processed: number;
  seenCount: number;
  busy?: boolean;
  error?: string;
  webhookActive?: boolean;
}> {
  if (!isTelegramConfigured()) {
    return { processed: 0, seenCount: 0, error: 'Telegram bot token is not configured.' };
  }
  if (pollingActive) {
    return { processed: 0, seenCount: 0, busy: true };
  }
  pollingActive = true;
  let processed = 0;
  let seenCount = 0;

  try {
    const settings = getTelegramSettings();
    const updates = (await telegramPost(
      'getUpdates',
      {
        offset: settings.last_update_id + 1,
        timeout: 0,
        limit: 20,
        allowed_updates: ['message', 'channel_post', 'my_chat_member', 'callback_query'],
      },
      8000,
    )) as TelegramUpdate[];

    lastPollAt = new Date().toISOString();
    lastPollError = null;

    if (!Array.isArray(updates) || updates.length === 0) {
      lastSeenCount = 0;
      return { processed: 0, seenCount: 0 };
    }

    seenCount = updates.length;
    lastSeenCount = seenCount;
    let maxId = settings.last_update_id;

    for (const upd of updates) {
      if (upd.update_id > maxId) maxId = upd.update_id;

      // 0. Announce group/channel Chat ID when the bot is added or promoted
      const joinedChat = upd.my_chat_member?.chat;
      const memberStatus = upd.my_chat_member?.new_chat_member?.status;
      if (
        joinedChat?.id &&
        joinedChat.id < 0 &&
        (memberStatus === 'member' || memberStatus === 'administrator')
      ) {
        const groupTitle = joinedChat.title || 'this group';
        await telegramPost('sendMessage', {
          chat_id: String(joinedChat.id),
          text: `DawaCheck connected to ${groupTitle}!\n\nCaregiver Group Chat ID: ${joinedChat.id}\nPaste this ID in DawaCheck → Caregivers to receive alerts here.`,
        }).catch(() => {});
        processed++;
      }

      // 1. Auto-pair private /start, or reply with Chat ID for /id in private chats, groups, or channels
      const msg = upd.message || upd.channel_post;
      if (msg?.chat?.id && typeof msg.text === 'string') {
        const txt = msg.text.trim().toLowerCase();
        const chatIdStr = String(msg.chat.id);
        const isPrivate = msg.chat.type === 'private' || msg.chat.id > 0;
        const label =
          msg.chat.first_name ||
          msg.chat.username ||
          msg.chat.title ||
          'Telegram User';

        if ((txt.startsWith('/start') || txt.startsWith('/link')) && isPrivate) {
          saveTelegramSettings({ chatId: chatIdStr, chatLabel: label, autoSendEnabled: true });
          await telegramPost('sendMessage', {
            chat_id: chatIdStr,
            text: `DawaCheck is now linked to ${label}!\n\nYour Chat ID: ${chatIdStr}\nYou will receive verified medication reminders here with Taken / Not Taken buttons.`,
          }).catch(() => {});
          processed++;
        } else if (txt.startsWith('/id') || (!isPrivate && txt.startsWith('/start'))) {
          await telegramPost('sendMessage', {
            chat_id: chatIdStr,
            text: isPrivate
              ? `Your Telegram Chat ID is: ${chatIdStr}`
              : `Group Chat ID for ${label}: ${chatIdStr}\n\nPaste this ID in DawaCheck → Caregivers to receive alerts here.`,
          }).catch(() => {});
          processed++;
        }
      }

      // 2. Interactive Taken / Not Taken callback buttons
      if (upd.callback_query?.id && upd.callback_query.data && upd.callback_query.message?.chat?.id) {
        const cbChatId = String(upd.callback_query.message.chat.id);
        const currentSettings = getTelegramSettings();
        const data = upd.callback_query.data;
        const match = /^(taken|not_taken):([A-Za-z0-9_-]{3,64})$/.exec(data);

        if (!match) {
          await telegramPost('answerCallbackQuery', {
            callback_query_id: upd.callback_query.id,
            text: 'Unrecognized reminder action.',
          }).catch(() => {});
          continue;
        }

        if (currentSettings.chat_id && cbChatId !== currentSettings.chat_id) {
          await telegramPost('answerCallbackQuery', {
            callback_query_id: upd.callback_query.id,
            text: 'This chat is not linked to the active DawaCheck profile.',
          }).catch(() => {});
          continue;
        }

        const status = match[1] as 'taken' | 'not_taken';
        const scheduleId = match[2];
        const ok = await onDoseAction(scheduleId, status);

        if (ok) {
          const confirmText = status === 'taken' ? '✓ Logged as Taken in DawaCheck' : 'Logged as Not Taken in DawaCheck';
          await telegramPost('answerCallbackQuery', {
            callback_query_id: upd.callback_query.id,
            text: confirmText,
          }).catch(() => {});

          const originalText = upd.callback_query.message.text || 'DawaCheck Reminder';
          await telegramPost('editMessageText', {
            chat_id: cbChatId,
            message_id: upd.callback_query.message.message_id,
            text: `${originalText}\n\n— ${confirmText} (${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })})`,
          }).catch(() => {});
          processed++;
        } else {
          await telegramPost('answerCallbackQuery', {
            callback_query_id: upd.callback_query.id,
            text: 'Reminder not found or already removed.',
          }).catch(() => {});
        }
      }
    }

    db.prepare('UPDATE telegram_settings SET last_update_id = ?, updated_at = ? WHERE user_id = ?').run(
      maxId,
      new Date().toISOString(),
      DEMO_USER_ID,
    );

    return { processed, seenCount };
  } catch (err) {
    const safeMsg = sanitizeTelegramError(err);
    lastPollAt = new Date().toISOString();
    lastPollError = safeMsg;
    console.warn(`[telegram] getUpdates failed: ${safeMsg}`);
    let webhookActive = false;
    if (/webhook/i.test(safeMsg)) {
      webhookActive = true;
    }
    return { processed, seenCount, error: safeMsg, webhookActive };
  } finally {
    pollingActive = false;
  }
}

export function startTelegramBackgroundWorkers(params: {
  getPendingDueReminders: (hhmm: string, dateStr: string) => Array<{
    id: string;
    medicineName: string;
    strength: string;
    dosage: string;
    mealContext: string;
    timeOfDay: string;
  }>;
  getUserLang: () => SupportedLang;
  getTodayDate: () => string;
  onDoseAction: (scheduleId: string, status: 'taken' | 'not_taken') => Promise<boolean>;
  onLoggedSend: (entry: {
    scheduleId: string;
    medicineName: string;
    result: TelegramSendResult;
  }) => void;
  onCheckEscalations?: (now: { hhmm: string; dateStr: string; timezone: string }) => Promise<void>;
}) {
  if (!isTelegramConfigured()) {
    return () => {};
  }

  // Poll Telegram updates every 4s for /start pairing and Taken/Not Taken callbacks
  const pollTimer = setInterval(() => {
    processTelegramUpdates(params.onDoseAction).catch(() => {});
  }, 4000);

  // Check due medication schedules and unanswered-dose escalations every 25s
  const schedTimer = setInterval(async () => {
    try {
      const settings = getTelegramSettings();
      const { hhmm, dateStr } = getNowPartsInTimezone(settings.timezone);

      if (settings.chat_id && settings.auto_send_enabled) {
        const due = params.getPendingDueReminders(hhmm, dateStr);

        for (const rem of due) {
          const alreadySent = db
            .prepare('SELECT 1 FROM telegram_dispatch_log WHERE schedule_id = ? AND log_date = ?')
            .get(rem.id, dateStr);
          if (alreadySent) continue;

          const result = await sendTelegramReminder({
            chatId: settings.chat_id,
            scheduleId: rem.id,
            medicineName: rem.medicineName,
            strength: rem.strength,
            dosage: rem.dosage,
            mealContext: rem.mealContext,
            timeOfDay: rem.timeOfDay,
            lang: params.getUserLang(),
          });

          // Only mark this dose as dispatched once Telegram confirms delivery,
          // so transient network failures are retried on the next tick.
          if (result.status === 'sent') {
            db.prepare(
              'INSERT OR IGNORE INTO telegram_dispatch_log (schedule_id, log_date, sent_at) VALUES (?, ?, ?)',
            ).run(rem.id, dateStr, new Date().toISOString());
          }

          params.onLoggedSend({
            scheduleId: rem.id,
            medicineName: rem.medicineName,
            result,
          });
        }
      }

      if (params.onCheckEscalations) {
        await params.onCheckEscalations({ hhmm, dateStr, timezone: settings.timezone });
      }
    } catch {
      // Never crash server loop
    }
  }, 25000);

  return () => {
    clearInterval(pollTimer);
    clearInterval(schedTimer);
  };
}
