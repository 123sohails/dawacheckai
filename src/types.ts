export type SupportedLang = 'en' | 'hi' | 'te' | 'ta' | 'kn' | 'ml' | 'mr' | 'bn';

export type AppPage =
  | 'landing'
  | 'dashboard'
  | 'upload'
  | 'verify'
  | 'medicines'
  | 'ask'
  | 'reminders'
  | 'history'
  | 'caregivers'
  | 'settings';

export interface LanguageMeta {
  code: SupportedLang;
  bcp47: string;
  label: string;
  nativeLabel: string;
  speaker: string;
  availableInDemo: boolean;
}

export interface TelegramConfigSummary {
  configured: boolean;
  mode: 'live' | 'demo';
  botUsername: string | null;
  linked: boolean;
  chatIdMasked: string | null;
  chatLabel: string;
  autoSendEnabled: boolean;
  timezone?: string;
}

export interface SarvamConfigStatus {
  sarvam: {
    configured: boolean;
    mode: 'live' | 'demo';
    services: {
      documentAi: { configured: boolean; model: string; endpoint: string };
      llm: { configured: boolean; model: string; endpoint: string };
      bulbulTts: { configured: boolean; model: string; endpoint: string };
      saarasStt: { configured: boolean; model: string; endpoint: string };
    };
  };
  drugLookup?: {
    enabled: boolean;
    providers: string[];
    requiresKey: boolean;
  };
  telegram?: TelegramConfigSummary;
  notifications?: {
    configured: boolean;
    mode: 'live' | 'demo';
    provider: string;
    smsReady: boolean;
    whatsappReady: boolean;
  };
  database?: {
    engine: string;
    file: string;
  };
  languages: LanguageMeta[];
  user: {
    id: string;
    name: string;
    preferredLanguage: SupportedLang;
    isDemo: boolean;
  };
}

export type FieldStatus = 'extracted' | 'uncertain' | 'confirmed';

export type MedicineFieldKey =
  | 'name'
  | 'strength'
  | 'dosage'
  | 'frequency'
  | 'timing'
  | 'duration'
  | 'instructions';

export interface MedicineItem {
  id: string;
  prescriptionId: string;
  name: string;
  strength: string;
  dosage: string;
  frequency: string;
  timing: string;
  duration: string;
  instructions: string;
  needsReview: boolean;
  reviewReason: string;
  suggestedTimes: string[];
  confidence: number;
  isVerified: boolean;
  createdAt: string;
  fieldStatuses?: Record<MedicineFieldKey, FieldStatus>;
  originalExtracted?: Record<MedicineFieldKey, string>;
  prescriptionTitle?: string;
  doctorName?: string;
  prescriptionStatus?: string;
  prescriptionVerifiedAt?: string | null;
  prescriptionIsDemo?: boolean;
}

export interface PrescriptionRecord {
  id: string;
  title: string;
  clinicName: string;
  doctorName: string;
  patientLabel: string;
  fileName: string;
  previewUrl: string;
  mimeType: string;
  isDemo: boolean;
  sampleId: string | null;
  status: 'uploaded' | 'extracted' | 'verified';
  extractionMode: string | null;
  extractionNote: string | null;
  rawText: string;
  verifiedAt: string | null;
  createdAt: string;
  medicines: MedicineItem[];
}

export interface SamplePrescriptionCard {
  id: string;
  title: string;
  subtitle: string;
  clinicName: string;
  doctorName: string;
  dateLabel: string;
  previewUrl: string;
  medicineCount: number;
}

export interface ReminderItem {
  id: string;
  medicineId: string;
  prescriptionId: string;
  prescriptionTitle: string;
  verifiedAt: string | null;
  medicineName: string;
  strength: string;
  dosage: string;
  frequency: string;
  timing: string;
  instructions: string;
  timeOfDay: string;
  mealContext: string;
  dosageLabel: string;
  todayStatus: 'pending' | 'taken' | 'not_taken';
  confirmedAt: string | null;
  doseNote: string;
  confirmedVia: string | null;
}

export interface DashboardData {
  date: string;
  user: {
    name: string;
    preferredLanguage: SupportedLang;
  };
  counts: {
    scheduledToday: number;
    taken: number;
    pending: number;
    missed: number;
    verifiedMedicines: number;
    unverifiedPrescriptions: number;
    weeklyAdherencePercent: number;
    weeklyLogsTotal: number;
  };
  nextReminder: ReminderItem | null;
  todaySchedule: ReminderItem[];
}

export interface MedicineInfoResponse {
  medicine: MedicineItem;
  prescriptionStatus: string;
  verifiedAt: string | null;
  doctorName: string;
  language: SupportedLang;
  info: {
    mode: string;
    available: boolean;
    drugClass: string;
    sourceName: string;
    sourceUrl?: string;
    sourceNote: string;
    generalUse: string;
    simpleExplanation: string;
    importantInfo: string[];
    reminderPhrase: string;
  };
  safetyNotice: string;
}

export interface HistoryResponse {
  range: 'daily' | 'weekly';
  startDate: string;
  summary: {
    taken: number;
    missed: number;
    total: number;
    adherencePercent: number;
  };
  dailySummary: Array<{
    date: string;
    taken: number;
    missed: number;
    total: number;
  }>;
  logs: Array<{
    id: string;
    scheduleId: string;
    logDate: string;
    status: 'taken' | 'not_taken';
    note: string;
    confirmedVia: string;
    confirmedAt: string;
    timeOfDay: string;
    mealContext: string;
    dosageLabel: string;
    medicineName: string;
    strength: string;
  }>;
}

export interface ReferenceLookupResponse {
  query: string;
  language: SupportedLang;
  info: MedicineInfoResponse['info'] & { rxcui?: string | null };
  safetyNotice: string;
}

export interface CaregiverContact {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  channel: 'sms' | 'whatsapp' | 'telegram';
  telegramChatId: string | null;
  notifyMissed: boolean;
  notifyDaily: boolean;
  notifyTaken: boolean;
  notifyUnanswered: boolean;
  consentGranted: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface AlertLogEntry {
  id: string;
  caregiverName: string;
  phone: string;
  channel: string;
  eventType: string;
  message: string;
  deliveryMode: string;
  status: string;
  detail: string;
  createdAt: string;
}

export interface AssistantAnswer {
  mode: 'live_sarvam' | 'demo_mode' | 'safety_refusal' | 'unavailable';
  language: SupportedLang;
  medicineName: string | null;
  answer: string;
  whyPrescribedNote: string;
  sourceName: string;
  sourceUrl: string;
  safetyFlag: boolean;
  reminderPhrase: string;
}

export type AgentToolName =
  | 'get_medicines'
  | 'explain_medicine'
  | 'get_schedule'
  | 'prepare_reminder'
  | 'mark_dose'
  | 'notify_caregiver'
  | 'safety_refusal'
  | 'clarify';

export interface AgentPendingAction {
  id: string;
  toolName: 'prepare_reminder' | 'mark_dose' | 'notify_caregiver';
  summary: string;
  detail: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'expired';
  language: SupportedLang;
  createdAt: string;
  expiresAt: string;
  resolvedAt?: string | null;
}

export interface AgentTurnResponse {
  mode: 'live_sarvam' | 'demo_mode' | 'safety_refusal' | 'unavailable';
  language: SupportedLang;
  toolUsed: AgentToolName;
  toolLabel: string;
  latencyMs: number;
  answer: string;
  whyPrescribedNote: string;
  sourceName: string;
  sourceUrl: string;
  safetyFlag: boolean;
  medicineName: string | null;
  pendingAction: AgentPendingAction | null;
  items?: Array<{ label: string; meta: string }>;
}

export interface AgentConfirmResponse {
  ok: boolean;
  decision: 'confirm' | 'cancel';
  action: AgentPendingAction;
  message: string;
  executed: boolean;
}
