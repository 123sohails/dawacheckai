import type {
  AgentConfirmResponse,
  AgentPendingAction,
  AgentTurnResponse,
  AlertLogEntry,
  AssistantAnswer,
  CaregiverContact,
  DashboardData,
  HistoryResponse,
  MedicineInfoResponse,
  MedicineItem,
  PrescriptionRecord,
  ReferenceLookupResponse,
  ReminderItem,
  SamplePrescriptionCard,
  SarvamConfigStatus,
  SupportedLang,
} from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof body?.error === 'string' ? body.error : `Request failed (HTTP ${res.status})`);
  }
  return body as T;
}

export const api = {
  getConfigStatus: () => requestJson<SarvamConfigStatus>('/api/config/status'),

  setUserLanguage: (language: SupportedLang) =>
    requestJson<{ ok: boolean; preferredLanguage: SupportedLang }>('/api/user/language', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language }),
    }),

  updateProfile: (payload: { name: string; preferredLanguage?: SupportedLang }) =>
    requestJson<{
      ok: boolean;
      user: { id: string; name: string; preferredLanguage: SupportedLang; isDemo: boolean };
    }>('/api/user/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  askAssistant: (payload: { question: string; medicineHint?: string; language: SupportedLang }) =>
    requestJson<AssistantAnswer>('/api/assistant/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  sendAgentMessage: (payload: {
    message: string;
    language: SupportedLang;
    medicineHint?: string;
    recentContext?: { lastMedicineName?: string; lastTool?: string };
  }) =>
    requestJson<AgentTurnResponse>('/api/agent/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getPendingAgentActions: () =>
    requestJson<{ actions: AgentPendingAction[] }>('/api/agent/actions'),

  confirmAgentAction: (payload: { actionId: string; decision: 'confirm' | 'cancel' }) =>
    requestJson<AgentConfirmResponse>('/api/agent/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getDashboard: () => requestJson<DashboardData>('/api/dashboard'),

  getSamplePrescriptions: () =>
    requestJson<{ samples: SamplePrescriptionCard[] }>('/api/sample-prescriptions'),

  getPrescriptions: () =>
    requestJson<{ prescriptions: PrescriptionRecord[] }>('/api/prescriptions'),

  uploadSamplePrescription: (sampleId: string) =>
    requestJson<{ prescription: PrescriptionRecord }>('/api/prescriptions/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sampleId }),
    }),

  uploadPrescriptionFile: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return requestJson<{ prescription: PrescriptionRecord }>('/api/prescriptions/upload', {
      method: 'POST',
      body: formData,
    });
  },

  extractPrescription: (id: string, language: SupportedLang) =>
    requestJson<{ prescription: PrescriptionRecord; warning: string | null }>(
      `/api/prescriptions/${encodeURIComponent(id)}/extract`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language }),
      },
    ),

  updateMedicine: (
    prescriptionId: string,
    medId: string,
    payload: {
      name: string;
      strength: string;
      dosage: string;
      frequency: string;
      timing: string;
      duration: string;
      instructions: string;
      suggestedTimes: string[];
    },
  ) =>
    requestJson<{ medicine: MedicineItem }>(
      `/api/prescriptions/${encodeURIComponent(prescriptionId)}/medicines/${encodeURIComponent(medId)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    ),

  verifyPrescription: (id: string) =>
    requestJson<{ prescription: PrescriptionRecord }>(
      `/api/prescriptions/${encodeURIComponent(id)}/verify`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmedByUser: true }),
      },
    ),

  deletePrescription: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/prescriptions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getMedicines: () => requestJson<{ medicines: MedicineItem[] }>('/api/medicines'),

  getMedicineInfo: (id: string, lang: SupportedLang) =>
    requestJson<MedicineInfoResponse>(`/api/medicines/${encodeURIComponent(id)}/info?lang=${encodeURIComponent(lang)}`),

  getReminders: () => requestJson<{ date: string; reminders: ReminderItem[] }>('/api/reminders'),

  createReminders: (payload: { medicineId: string; times: string[]; mealContext?: string }) =>
    requestJson<{ createdIds: string[]; reminders: ReminderItem[] }>('/api/reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteReminder: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/reminders/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  confirmDose: (payload: {
    scheduleId: string;
    status: 'taken' | 'not_taken';
    note?: string;
    confirmedVia?: 'tap' | 'voice';
  }) =>
    requestJson<{
      ok: boolean;
      logDate: string;
      status: string;
      reminders: ReminderItem[];
      alertsTriggered?: Array<{
        caregiverName: string;
        status: string;
        deliveryMode: string;
        detail: string;
      }>;
    }>('/api/doses/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getHistory: (range: 'daily' | 'weekly') =>
    requestJson<HistoryResponse>(`/api/history?range=${encodeURIComponent(range)}`),

  generateVoice: (text: string, language: SupportedLang) =>
    requestJson<{
      mode: 'live_sarvam' | 'demo_browser_tts';
      model: string;
      languageCode: string;
      text: string;
      audioBase64: string | null;
      mimeType: string | null;
      cached?: boolean;
      note: string;
    }>('/api/voice/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language }),
    }),

  transcribeVoice: (blob: Blob, language: SupportedLang) => {
    const formData = new FormData();
    formData.append('file', blob, 'confirmation.webm');
    formData.append('language', language);
    return requestJson<{
      mode: 'live_sarvam' | 'demo_mode';
      transcript: string;
      note: string;
    }>('/api/voice/transcribe', {
      method: 'POST',
      body: formData,
    });
  },

  lookupReference: (name: string, lang: SupportedLang) =>
    requestJson<ReferenceLookupResponse>(
      `/api/reference/lookup?name=${encodeURIComponent(name)}&lang=${encodeURIComponent(lang)}`,
    ),

  getCaregivers: () => requestJson<{ caregivers: CaregiverContact[] }>('/api/caregivers'),

  addCaregiver: (payload: {
    name: string;
    relationship: string;
    phone: string;
    channel: 'sms' | 'whatsapp' | 'telegram';
    telegramChatId?: string;
    notifyMissed: boolean;
    notifyDaily: boolean;
    notifyTaken?: boolean;
    notifyUnanswered?: boolean;
    consentGranted: boolean;
  }) =>
    requestJson<{ caregiver: CaregiverContact }>('/api/caregivers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateCaregiverConsent: (
    id: string,
    payload: {
      consentGranted: boolean;
      notifyMissed?: boolean;
      notifyTaken?: boolean;
      notifyUnanswered?: boolean;
    },
  ) =>
    requestJson<{ caregiver: CaregiverContact }>(`/api/caregivers/${encodeURIComponent(id)}/consent`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteCaregiver: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/caregivers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getAlertLogs: () => requestJson<{ logs: AlertLogEntry[] }>('/api/alerts/logs'),

  sendTestAlert: (caregiverId: string, mode: 'checkin' | 'unanswered_escalation' = 'checkin') =>
    requestJson<{
      ok: boolean;
      result: { deliveryMode: string; status: string; detail: string };
    }>('/api/alerts/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caregiverId, mode }),
    }),

  getTelegramStatus: () =>
    requestJson<{
      configured: boolean;
      mode: 'live' | 'demo';
      botUsername: string | null;
      linked: boolean;
      chatIdMasked: string | null;
      chatLabel: string;
      autoSendEnabled: boolean;
      timezone?: string;
    }>('/api/telegram/status'),

  linkTelegram: (payload: {
    chatId: string | null;
    chatLabel?: string;
    autoSendEnabled?: boolean;
    timezone?: string;
  }) =>
    requestJson<{
      ok: boolean;
      telegram: {
        configured: boolean;
        mode: 'live' | 'demo';
        botUsername: string | null;
        linked: boolean;
        chatIdMasked: string | null;
        chatLabel: string;
        autoSendEnabled: boolean;
        timezone?: string;
      };
    }>('/api/telegram/link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  syncTelegramTimezone: (timezone: string) =>
    requestJson<{ ok: boolean; timezone: string }>('/api/telegram/timezone', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ timezone }),
    }),

  syncTelegram: () =>
    requestJson<{ ok: boolean; processed: number }>('/api/telegram/sync', {
      method: 'POST',
    }),

  sendTestTelegramReminder: (payload: { scheduleId?: string; language?: SupportedLang }) =>
    requestJson<{
      ok: boolean;
      result: {
        deliveryMode: 'live_telegram' | 'demo_mode';
        status: 'sent' | 'simulated' | 'failed';
        voiceSent: boolean;
        previewText: string;
        detail: string;
      };
    }>('/api/telegram/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
};
