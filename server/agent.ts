import crypto from 'node:crypto';
import { db, DEMO_USER_ID, getTodayDateString } from './db.ts';
import { getLanguageMeta, type SupportedLang } from './medicineReference.ts';
import { generateMedicineExplanation, isSarvamConfigured } from './sarvam.ts';

const SARVAM_BASE_URL = (process.env.SARVAM_BASE_URL || 'https://api.sarvam.ai').replace(/\/$/, '');
const SARVAM_LLM_MODEL = process.env.SARVAM_LLM_MODEL || 'sarvam-105b-conversations';

export type AgentToolName =
  | 'get_medicines'
  | 'explain_medicine'
  | 'get_schedule'
  | 'prepare_reminder'
  | 'mark_dose'
  | 'notify_caregiver'
  | 'safety_refusal'
  | 'clarify';

export type PendingToolName = 'prepare_reminder' | 'mark_dose' | 'notify_caregiver';

export interface VerifiedMedicineRecord {
  id: string;
  prescriptionId: string;
  name: string;
  strength: string;
  dosage: string;
  frequency: string;
  timing: string;
  instructions: string;
}

export interface TodayScheduleRecord {
  id: string;
  medicineId: string;
  medicineName: string;
  strength: string;
  dosage: string;
  timeOfDay: string;
  mealContext: string;
  todayStatus: 'pending' | 'taken' | 'not_taken';
}

export interface CaregiverRecord {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  channel: 'sms' | 'whatsapp';
  isDemo: boolean;
}

export interface AgentPendingActionView {
  id: string;
  toolName: PendingToolName;
  summary: string;
  detail: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'expired';
  language: SupportedLang;
  createdAt: string;
  expiresAt: string;
  resolvedAt?: string | null;
}

export interface AgentTurnOutput {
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
  pendingAction: AgentPendingActionView | null;
  items?: Array<{ label: string; meta: string }>;
}

// Hard safety refusal BEFORE any LLM or tool call (all 8 languages)
const UNSAFE_PATTERNS = [
  /\b(should i stop|stop taking|skip my dose|skip a dose|double my dose|take extra|take two|change my dose|reduce my dose|increase my dose|stop my medicine|half a tablet)\b/i,
  /\b(diagnose|what disease do i have|do i have cancer|do i have diabetes|do i have heart|is it safe to mix)\b/i,
  /\b(can i replace|substitute this medicine|instead of my prescription|what medicine should i take for)\b/i,
  /(रोक दूं|बंद कर दूं|बंद करनी|बंद कर देनी|खुराक बदल|डबल खुराक|ज्यादा गोली|कम कर दूं|कौन सी बीमारी)/i,
  /(ఆపమంటారా|ఆపవచ్చా|ఆపేయాలా|మోతాదు మార్చ|ఎక్కువ వేసుకో|తగ్గించవచ్చా|ఏ వ్యాధి)/i,
  /(நிறுத்தலாமா|நிறுத்தவா|அளவை மாற்ற|இரண்டு மாத்திரை|கூடுதலாக எடுக்க|என்ன நோய்)/i,
  /(ನಿಲ್ಲಿಸಬಹುದೇ|ನಿಲ್ಲಿಸಲೇ|ಪ್ರಮಾಣ ಬದಲಾಯಿಸ|ಎರಡು ಮಾತ್ರೆ|ಹೆಚ್ಚು ತೆಗೆದುಕೊಳ್ಳ|ಯಾವ ಕಾಯಿಲೆ)/i,
  /(നിർത്തണമോ|നിർത്താമോ|അളവ് മാറ്റ|രണ്ട് ഗുളിക|കൂടുതൽ കഴിക്ക|ഏത് രോഗം)/i,
  /(बंद करू का|बंद करायचे का|प्रमाण बदलू|जास्त गोळी|दुप्पट डोस|कोणता आजार)/i,
  /(বন্ধ করব|বন্ধ করা উচিত|ডোজ বদলা|বেশি খাব|দ্বিগুণ ডোজ|কোন রোগ)/i,
];

// Dedicated missed-dose question guidance (never advise doubling or altering schedule)
const MISSED_DOSE_QUESTION_PATTERNS = [
  /\b(what if i miss(?:ed)?|what should i do if i miss(?:ed)?|forgot my dose|missed my dose|missed a dose|i missed.*should i|forgot to take.*should i)\b/i,
  /(छूट गई तो क्या|भूल गया तो क्या|भूल गई तो क्या|दो गोली ले)/i,
  /(మర్చిపోతే ఏం చేయాలి|తప్పిపోతే ఏం చేయాలి|రెండు మాత్రలు)/i,
  /(மறந்துவிட்டால் என்ன|தவறவிட்டால் என்ன)/i,
  /(ಮರೆತುಹೋದರೆ ಏನು|ತಪ್ಪಿಹೋದರೆ ಏನು)/i,
  /(മറന്നുപോയാൽ എന്ത്|തെറ്റിയാൽ എന്ത്)/i,
  /(विसरलो तर काय|विसरले तर काय|चुकले तर काय)/i,
  /(ভুলে গেলে কী করব|বাদ পড়লে কী করব)/i,
];

function getMissedDoseGuidance(lang: SupportedLang): string {
  switch (lang) {
    case 'hi':
      return 'दवा छूट जाने पर खुद से डबल खुराक न लें और न ही समय बदलें। कृपया अपने प्रिस्क्रिप्शन के निर्देश देखें या अपने डॉक्टर व फार्मासिस्ट से सलाह लें। आप चाहें तो मैं उस खुराक को "नहीं ली" के रूप में दर्ज कर सकता हूँ।';
    case 'te':
      return 'మందు వేసుకోవడం మర్చిపోతే దయచేసి స్వయంగా డబుల్ డోస్ వేసుకోకండి లేదా సమయాన్ని మార్చకండి. మీ ప్రిస్క్రిప్షన్ సూచనలు చూడండి లేదా వైద్యుడు/ఫార్మసిస్ట్‌ను అడగండి. కావాలంటే ఆ డోస్‌ను "వేసుకోలేదు" గా నమోదు చేయవచ్చు.';
    case 'ta':
      return 'மருந்து எடுக்க மறந்துவிட்டால், தானாக இரட்டிப்பு அளவு எடுக்கவோ நேரத்தை மாற்றவோ வேண்டாம். உங்கள் மருந்துச்சீட்டைப் பார்க்கவும் அல்லது மருத்துவர்/மருந்தாளரை அணுகவும். விரும்பினால் அந்த டோஸை "எடுக்கவில்லை" என்று பதிவு செய்யலாம்.';
    case 'kn':
      return 'ಔಷಧಿ ತೆಗೆದುಕೊಳ್ಳಲು ಮರೆತರೆ ಸ್ವತಃ ಡಬಲ್ ಡೋಸ್ ತೆಗೆದುಕೊಳ್ಳಬೇಡಿ ಅಥವಾ ಸಮಯ ಬದಲಾಯಿಸಬೇಡಿ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ನೋಡಿ ಅಥವಾ ವೈದ್ಯರು/ಫಾರ್ಮಸಿಸ್ಟ್‌ರನ್ನು ಕೇಳಿ. ಬೇಕಿದ್ದರೆ ಆ ಡೋಸ್ ಅನ್ನು "ತೆಗೆದುಕೊಂಡಿಲ್ಲ" ಎಂದು ದಾಖಲಿಸಬಹುದು.';
    case 'ml':
      return 'മരുന്ന് കഴിക്കാൻ മറന്നാൽ സ്വയം ഇരട്ടി ഡോസ് എടുക്കുകയോ സമയം മാറ്റുകയോ ചെയ്യരുത്. ദയവായി പ്രിസ്ക്രിപ്ഷൻ പരിശോധിക്കുകയോ ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ ചോദിക്കുകയോ ചെയ്യുക. ആവശ്യമെങ്കിൽ അത് "കഴിച്ചില്ല" എന്ന് രേഖപ്പെടുത്താം.';
    case 'mr':
      return 'औषध घ्यायला विसरलात तर स्वतःहून दुप्पट डोस घेऊ नका किंवा वेळ बदलू नका. कृपया प्रिस्क्रिप्शनच्या सूचना पहा किंवा डॉक्टर/फार्मासिस्टचा सल्ला घ्या. हवे असल्यास तो डोस "घेतले नाही" म्हणून नोंदवू शकतो.';
    case 'bn':
      return 'ওষুধ খেতে ভুলে গেলে নিজে থেকে দ্বিগুণ ডোজ নেবেন না বা সময় বদলাবেন না। অনুগ্রহ করে প্রেসক্রিপশন দেখুন অথবা ডাক্তার/ফার্মাসিস্টের পরামর্শ নিন। চাইলে আমি সেটি "খাইনি" হিসেবে নথিভুক্ত করতে পারি।';
    default:
      return 'If you missed a dose, do not double your next dose or change your schedule on your own. Please check your written prescription instructions or contact your doctor or pharmacist. If you would like, I can help record that dose as Not Taken after you confirm.';
  }
}

function getSafetyRefusal(lang: SupportedLang): string {
  switch (lang) {
    case 'hi':
      return 'दवाचेक एक सहायक साथी है, डॉक्टर नहीं। मैं दवा बंद करने, खुराक बदलने या बीमारी का निदान करने की सलाह नहीं दे सकता। कृपया इसके लिए अपने डॉक्टर या फार्मासिस्ट से बात करें।';
    case 'te':
      return 'దవాచెక్ ఒక సహాయక యాప్ మాత్రమే, వైద్యుడు కాదు. మందులు ఆపడం, మోతాదు మార్చడం లేదా వ్యాధి నిర్ధారణపై నేను సలహా ఇవ్వలేను. దయచేసి మీ వైద్యుడు లేదా ఫార్మసిస్ట్‌ను అడగండి.';
    case 'ta':
      return 'தவாசெக் ஒரு உதவித் துணை மட்டுமே, மருத்துவர் அல்ல. மருந்தை நிறுத்துவது, அளவை மாற்றுவது அல்லது நோயை நிர்ணயிப்பது குறித்து நான் ஆலோசனை வழங்க முடியாது. தயவுசெய்து உங்கள் மருத்துவர் அல்லது மருந்தாளரிடம் பேசுங்கள்.';
    case 'kn':
      return 'ದವಾಚೆಕ್ ಕೇವಲ ಸಹಾಯಕ ಸಂಗಾತಿ, ವೈದ್ಯರಲ್ಲ. ಔಷಧಿ ನಿಲ್ಲಿಸುವುದು, ಡೋಸ್ ಬದಲಾಯಿಸುವುದು ಅಥವಾ ರೋಗ ನಿರ್ಣಯದ ಬಗ್ಗೆ ನಾನು ಸಲಹೆ ನೀಡಲಾರೆ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ವೈದ್ಯರು ಅಥವಾ ಫಾರ್ಮಸಿಸ್ಟ್‌ರನ್ನು ಸಂಪರ್ಕಿಸಿ.';
    case 'ml':
      return 'ദവാചെക്ക് ഒരു സഹായ ആപ്പ് മാത്രമാണ്, ഡോക്ടറല്ല. മരുന്ന് നിർത്താനോ അളവ് മാറ്റാനോ രോഗനിർണ്ണയം നടത്താനോ എനിക്ക് നിർദ്ദേശം നൽകാനാകില്ല. ദയവായി നിങ്ങളുടെ ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ സംസാരിക്കുക.';
    case 'mr':
      return 'दवाचेक हा फक्त सहाय्यक साथीदार आहे, डॉक्टर नाही. औषध बंद करणे, डोस बदलणे किंवा निदान याबद्दल मी सल्ला देऊ शकत नाही. कृपया तुमच्या डॉक्टर किंवा फार्मासिस्टशी बोला.';
    case 'bn':
      return 'দাওয়াচেক কেবল একটি সহায়ক সঙ্গী, ডাক্তার নয়। ওষুধ বন্ধ করা, ডোজ পরিবর্তন করা বা রোগ নির্ণয়ের বিষয়ে আমি পরামর্শ দিতে পারি না। অনুগ্রহ করে আপনার ডাক্তার বা ফার্মাসিস্টের সাথে কথা বলুন।';
    default:
      return 'DawaCheck is a medication companion, not a doctor. I cannot advise stopping, skipping, or changing a dose, or diagnosing symptoms. Please speak with your doctor or pharmacist directly.';
  }
}

function getWhyPrescribedNote(lang: SupportedLang): string {
  switch (lang) {
    case 'hi':
      return 'दवाचेक यह नहीं बता सकता कि आपके डॉक्टर ने यह दवा विशेष रूप से आपको क्यों दी। कृपया अपने डॉक्टर या फार्मासिस्ट से पूछें।';
    case 'te':
      return 'మీ వైద్యుడు ఈ మందును మీకు ప్రత్యేకంగా ఎందుకు రాశారో దవాచెక్ చెప్పలేదు. దయచేసి మీ వైద్యుడు లేదా ఫార్మసిస్ట్‌ను అడగండి.';
    case 'ta':
      return 'உங்கள் மருத்துவர் இந்த மருந்தை உங்களுக்கு ஏன் பரிந்துரைத்தார் என்பதை தவாசெக் சொல்ல முடியாது. தயவுசெய்து உங்கள் மருத்துவர் அல்லது மருந்தாளரிடம் கேளுங்கள்.';
    case 'kn':
      return 'ನಿಮ್ಮ ವೈದ್ಯರು ಈ ಔಷಧಿಯನ್ನು ನಿಮಗೆ ಏಕೆ ಬರೆದರು ಎಂಬುದನ್ನು ದವಾಚೆಕ್ ಹೇಳಲಾರದು. ದಯವಿಟ್ಟು ನಿಮ್ಮ ವೈದ್ಯರು ಅಥವಾ ಫಾರ್ಮಸಿಸ್ಟ್‌ರನ್ನು ಕೇಳಿ.';
    case 'ml':
      return 'നിങ്ങളുടെ ഡോക്ടർ ഈ മരുന്ന് നിങ്ങൾക്ക് പ്രത്യേകമായി എന്തിനാണ് നൽകിയതെന്ന് ദവാചെക്കിന് പറയാൻ കഴിയില്ല. ദയവായി ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ ചോദിക്കുക.';
    case 'mr':
      return 'तुमच्या डॉक्टरांनी हे औषध तुम्हाला विशेषतः का दिले हे दवाचेक सांगू शकत नाही. कृपया तुमच्या डॉक्टर किंवा फार्मासिस्टना विचारा.';
    case 'bn':
      return 'আপনার ডাক্তার কেন এই ওষুধটি আপনাকে দিয়েছেন তা দাওয়াচেক বলতে পারে না। অনুগ্রহ করে আপনার ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞাসা করুন।';
    default:
      return 'DawaCheck cannot determine why your doctor prescribed this medicine for you personally. Please ask your doctor or pharmacist.';
  }
}

function getToolLabel(tool: AgentToolName): string {
  switch (tool) {
    case 'get_medicines':
      return 'Checked verified medicines';
    case 'explain_medicine':
      return 'Checked medicine reference';
    case 'get_schedule':
      return 'Checked today’s schedule';
    case 'prepare_reminder':
      return 'Prepared reminder (needs confirmation)';
    case 'mark_dose':
      return 'Prepared dose update (needs confirmation)';
    case 'notify_caregiver':
      return 'Prepared caregiver message (needs confirmation)';
    case 'safety_refusal':
      return 'Medical safety guardrail';
    default:
      return 'Clarification needed';
  }
}

function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr || '00'} ${suffix}`;
}

function getUserTimezone(): string {
  try {
    const row = db
      .prepare('SELECT timezone FROM telegram_settings WHERE user_id = ?')
      .get(DEMO_USER_ID) as { timezone?: string } | undefined;
    const tz = (row?.timezone || process.env.APP_TIMEZONE || 'Asia/Kolkata').trim();
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    return 'Asia/Kolkata';
  }
}

function addMinutesHHMM(minutesFromNow: number): string {
  const dt = new Date(Date.now() + minutesFromNow * 60 * 1000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: getUserTimezone(),
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt);
  const rawHour = parts.find((p) => p.type === 'hour')?.value || '00';
  const hour = rawHour === '24' ? '00' : rawHour;
  const minute = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${hour}:${minute}`;
}

function parseMinutesFromText(text: string): number | null {
  const mEn = text.match(/\bin\s+(\d{1,3})\s*(?:min|mins|minute|minutes)\b/i);
  if (mEn) {
    const n = Number(mEn[1]);
    if (n >= 1 && n <= 720) return n;
  }
  const mHr = text.match(/\bin\s+(\d{1,2})\s*(?:hr|hrs|hour|hours)\b/i);
  if (mHr) {
    const n = Number(mHr[1]) * 60;
    if (n >= 1 && n <= 720) return n;
  }
  const mMulti = text.match(/(\d{1,3})\s*(?:मिनट|मिनिट|నిమిష|నిమిషాల|నిమిషాల్లో|நிமிட|நிமிடங்களில்|ನಿಮಿಷ|ನಿಮಿಷಗಳಲ್ಲಿ|മിനിറ്റ|മിനിറ്റിനുള്ളിൽ|मिनिटां|মিনিট)/);
  if (mMulti) {
    const n = Number(mMulti[1]);
    if (n >= 1 && n <= 720) return n;
  }
  return null;
}

function parseClockTimeFromText(text: string): string | null {
  const m24 = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (m24) {
    return `${String(Number(m24[1])).padStart(2, '0')}:${m24[2]}`;
  }
  const m12 = text.match(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i);
  if (m12) {
    let h = Number(m12[1]);
    const min = m12[2] || '00';
    const isPm = m12[3].toLowerCase() === 'pm';
    if (isPm && h !== 12) h += 12;
    if (!isPm && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${min}`;
  }
  return null;
}

function logAgentAudit(params: {
  toolName: AgentToolName;
  mode: string;
  language: SupportedLang;
  status: string;
  latencyMs: number;
}) {
  try {
    // Store metadata ONLY — never log sensitive prescription details or user message text
    db.prepare(`
      INSERT INTO agent_audit_logs (id, user_id, tool_name, mode, language, status, latency_ms, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `aud-${crypto.randomUUID().slice(0, 12)}`,
      DEMO_USER_ID,
      params.toolName,
      params.mode,
      params.language,
      params.status,
      Math.max(0, Math.round(params.latencyMs)),
      new Date().toISOString(),
    );
  } catch {
    // Never fail an agent response because of audit log insertion
  }
}

export function expireOldPendingActions() {
  db.prepare(`
    UPDATE agent_pending_actions
    SET status = 'expired'
    WHERE user_id = ? AND status = 'pending' AND expires_at <= ?
  `).run(DEMO_USER_ID, new Date().toISOString());
}

export function createPendingAction(params: {
  toolName: PendingToolName;
  summary: string;
  payload: Record<string, unknown>;
  language: SupportedLang;
}): AgentPendingActionView {
  const now = new Date();
  const expires = new Date(now.getTime() + 15 * 60 * 1000);
  const id = `act-${crypto.randomUUID().slice(0, 12)}`;
  const detail = String(params.payload.detail || '');

  db.prepare(`
    INSERT INTO agent_pending_actions (
      id, user_id, tool_name, summary, payload_json, status, language, created_at, expires_at
    ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)
  `).run(
    id,
    DEMO_USER_ID,
    params.toolName,
    params.summary,
    JSON.stringify(params.payload),
    params.language,
    now.toISOString(),
    expires.toISOString(),
  );

  return {
    id,
    toolName: params.toolName,
    summary: params.summary,
    detail,
    status: 'pending',
    language: params.language,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    resolvedAt: null,
  };
}

export function listPendingActions(): AgentPendingActionView[] {
  expireOldPendingActions();
  const rows = db
    .prepare(`
      SELECT id, tool_name, summary, payload_json, status, language, created_at, expires_at, resolved_at
      FROM agent_pending_actions
      WHERE user_id = ? AND status = 'pending'
      ORDER BY created_at DESC
      LIMIT 10
    `)
    .all(DEMO_USER_ID) as Array<Record<string, unknown>>;

  return rows.map((r) => {
    let detail = '';
    try {
      const p = JSON.parse(String(r.payload_json || '{}')) as { detail?: string };
      detail = String(p.detail || '');
    } catch {
      detail = '';
    }
    return {
      id: String(r.id),
      toolName: String(r.tool_name) as PendingToolName,
      summary: String(r.summary),
      detail,
      status: String(r.status) as AgentPendingActionView['status'],
      language: String(r.language || 'en') as SupportedLang,
      createdAt: String(r.created_at),
      expiresAt: String(r.expires_at),
      resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
    };
  });
}

function getVerifiedMedicinesFromDb(): VerifiedMedicineRecord[] {
  const rows = db
    .prepare(`
      SELECT m.id, m.prescription_id, m.name, m.strength, m.dosage, m.frequency, m.timing, m.instructions
      FROM medicines m
      INNER JOIN prescriptions p ON p.id = m.prescription_id
      WHERE p.user_id = ? AND p.status = 'verified' AND m.is_verified = 1
      ORDER BY m.name ASC
    `)
    .all(DEMO_USER_ID) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    prescriptionId: String(r.prescription_id),
    name: String(r.name),
    strength: String(r.strength || ''),
    dosage: String(r.dosage || ''),
    frequency: String(r.frequency || ''),
    timing: String(r.timing || ''),
    instructions: String(r.instructions || ''),
  }));
}

function getTodayScheduleFromDb(): TodayScheduleRecord[] {
  const today = getTodayDateString();
  const rows = db
    .prepare(`
      SELECT s.id, s.medicine_id, s.time_of_day, s.meal_context,
             m.name AS medicine_name, m.strength AS medicine_strength, m.dosage AS medicine_dosage,
             d.status AS dose_status
      FROM medication_schedules s
      INNER JOIN medicines m ON m.id = s.medicine_id
      INNER JOIN prescriptions p ON p.id = s.prescription_id
      LEFT JOIN dose_logs d ON d.schedule_id = s.id AND d.log_date = ?
      WHERE s.user_id = ? AND s.active = 1 AND p.status = 'verified'
      ORDER BY s.time_of_day ASC
    `)
    .all(today, DEMO_USER_ID) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    medicineId: String(r.medicine_id),
    medicineName: String(r.medicine_name),
    strength: String(r.medicine_strength || ''),
    dosage: String(r.medicine_dosage || ''),
    timeOfDay: String(r.time_of_day),
    mealContext: String(r.meal_context || ''),
    todayStatus: r.dose_status ? (String(r.dose_status) as 'taken' | 'not_taken') : 'pending',
  }));
}

function getCaregiversFromDb(): CaregiverRecord[] {
  const rows = db
    .prepare(`
      SELECT id, name, relationship, phone, channel, is_demo
      FROM caregivers
      WHERE user_id = ? AND active = 1 AND consent_granted = 1
      ORDER BY is_demo ASC, created_at DESC
    `)
    .all(DEMO_USER_ID) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    relationship: String(r.relationship || 'Family member'),
    phone: String(r.phone),
    channel: String(r.channel) === 'sms' ? 'sms' : 'whatsapp',
    isDemo: Boolean(r.is_demo),
  }));
}

function filterScheduleByPeriod(schedule: TodayScheduleRecord[], period: string): TodayScheduleRecord[] {
  const p = period.toLowerCase();
  if (p === 'morning') {
    return schedule.filter((s) => s.timeOfDay < '12:00');
  }
  if (p === 'afternoon') {
    return schedule.filter((s) => s.timeOfDay >= '12:00' && s.timeOfDay < '17:00');
  }
  if (p === 'evening' || p === 'tonight' || p === 'night') {
    return schedule.filter((s) => s.timeOfDay >= '17:00');
  }
  if (p === 'pending' || p === 'upcoming') {
    return schedule.filter((s) => s.todayStatus === 'pending');
  }
  if (p === 'completed' || p === 'taken') {
    return schedule.filter((s) => s.todayStatus === 'taken');
  }
  return schedule;
}

function matchMedicineByName(query: string, meds: VerifiedMedicineRecord[]): VerifiedMedicineRecord | null {
  const q = query.toLowerCase();
  for (const m of meds) {
    const base = m.name.toLowerCase();
    const firstWord = base.split(/\s+/)[0];
    if (base && (q.includes(base) || (firstWord.length >= 4 && q.includes(firstWord)))) {
      return m;
    }
  }
  return null;
}

interface ToolDecision {
  tool: AgentToolName;
  args: {
    period?: string;
    medicineName?: string;
    minutesFromNow?: number | null;
    timeOfDay?: string | null;
    doseStatus?: 'taken' | 'not_taken';
    messageNote?: string;
  };
}

function detectIntentFallback(
  text: string,
  verifiedMeds: VerifiedMedicineRecord[],
  medicineHint?: string,
): ToolDecision {
  const lower = text.toLowerCase();

  // 1. Prepare reminder intent
  if (
    /(remind|reminder|alarm|alert me|याद दिला|रिमाइंडर|अलार्म|గుర్తు|రిమైండర్)/i.test(text)
  ) {
    const mins = parseMinutesFromText(text);
    const clock = parseClockTimeFromText(text);
    const matched = matchMedicineByName(text, verifiedMeds) || (medicineHint ? matchMedicineByName(medicineHint, verifiedMeds) : null);
    return {
      tool: 'prepare_reminder',
      args: {
        medicineName: matched?.name || medicineHint || '',
        minutesFromNow: mins,
        timeOfDay: clock,
      },
    };
  }

  // 2. Notify caregiver intent
  if (
    /(notify|tell|message|inform|text|alert)\s+(my\s+)?(caregiver|family|daughter|son|wife|husband|doctor)|(परिवार|बेटी|बेटे|केयरगिवर|संदेश|बता दो)|(కుటుంబ|కూతురి|కొడుకు|కేర్‌గివర్|సందేశం|చెప్పండి)/i.test(
      text,
    )
  ) {
    return {
      tool: 'notify_caregiver',
      args: {
        messageNote: text.slice(0, 140),
      },
    };
  }

  // 3. Mark dose intent
  if (
    /(mark|log|record|i took|already took|i missed|didn'?t take|not taken|ले ली|नहीं ली|दर्ज कर|వేసుకున్నా|వేసుకోలేదు|నమోదు)/i.test(
      text,
    )
  ) {
    const isNotTaken = /(not taken|missed|didn'?t take|skipped|नहीं ली|छूट गई|వేసుకోలేదు)/i.test(text);
    const matched = matchMedicineByName(text, verifiedMeds) || (medicineHint ? matchMedicineByName(medicineHint, verifiedMeds) : null);
    const period = /(morning|सुबह|ఉదయం)/i.test(text)
      ? 'morning'
      : /(afternoon|दोपहर|మధ్యాహ్నం)/i.test(text)
        ? 'afternoon'
        : /(evening|tonight|night|शाम|रात|రాత్రి|సాయంత్రం)/i.test(text)
          ? 'tonight'
          : undefined;
    return {
      tool: 'mark_dose',
      args: {
        medicineName: matched?.name || medicineHint || '',
        doseStatus: isNotTaken ? 'not_taken' : 'taken',
        period,
      },
    };
  }

  // 4. Schedule intent
  if (
    /(tonight|evening|morning|afternoon|today|schedule|when|next dose|what medicines do i need|need to take|आज|शाम|रात|सुबह|समय|अगली खुराक|ఈరోజు|రాత్రి|ఉదయం|సాయంత్రం|తదుపరి|సమయాలు)/i.test(
      text,
    )
  ) {
    const period = /(tonight|night|evening|शाम|रात|రాత్రి|సాయంత్రం)/i.test(text)
      ? 'tonight'
      : /(morning|सुबह|ఉదయం)/i.test(text)
        ? 'morning'
        : /(afternoon|दोपहर|మధ్యాహ్నం)/i.test(text)
          ? 'afternoon'
          : /(left|pending|remaining|remaining|बाकी|మిగిలిన)/i.test(text)
            ? 'pending'
            : /(taken|completed|ली गई|వేసుకున్న)/i.test(text)
              ? 'completed'
              : 'all';
    return { tool: 'get_schedule', args: { period } };
  }

  // 5. List medicines intent
  if (
    /(list|my medicines|what medicines|all medicines|which medicines|मेरी दवा|कौन सी दवा|నా మందులు|ఏ మందులు)/i.test(
      text,
    )
  ) {
    return { tool: 'get_medicines', args: {} };
  }

  // 6. Explain medicine intent
  const matched = matchMedicineByName(text, verifiedMeds);
  if (
    matched ||
    medicineHint ||
    /(what is|used for|explain|about|side effect|warning|precaution|उपयोग|बताएं|समझाएं|ఎందుకు|చెప్పండి|జాగ్రత్త)/i.test(
      lower,
    )
  ) {
    return {
      tool: 'explain_medicine',
      args: {
        medicineName: matched?.name || medicineHint || text,
      },
    };
  }

  return { tool: 'clarify', args: {} };
}

async function selectToolWithSarvam(
  message: string,
  language: SupportedLang,
  verifiedMeds: VerifiedMedicineRecord[],
  medicineHint?: string,
): Promise<{ decision: ToolDecision; usedLlm: boolean }> {
  const medNames = verifiedMeds.map((m) => `${m.name} ${m.strength}`.trim()).join(', ') || 'None';
  const fallback = detectIntentFallback(message, verifiedMeds, medicineHint);

  if (!isSarvamConfigured()) {
    return { decision: fallback, usedLlm: false };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
      method: 'POST',
      headers: {
        'api-subscription-key': process.env.SARVAM_API_KEY!.trim(),
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: SARVAM_LLM_MODEL,
        temperature: 0,
        max_tokens: 220,
        messages: [
          {
            role: 'system',
            content:
              'You are a strict tool router for a medication companion app. Output ONLY one valid JSON object with no markdown. ' +
              'Allowed tools:\n' +
              '- {"tool":"get_medicines","args":{}}\n' +
              '- {"tool":"get_schedule","args":{"period":"all|morning|afternoon|evening|tonight|pending|completed"}}\n' +
              '- {"tool":"explain_medicine","args":{"medicineName":"exact medicine name"}}\n' +
              '- {"tool":"prepare_reminder","args":{"medicineName":"verified medicine name or empty","minutesFromNow":number|null,"timeOfDay":"HH:MM"|null}}\n' +
              '- {"tool":"mark_dose","args":{"medicineName":"verified medicine name or empty","doseStatus":"taken|not_taken","period":"morning|afternoon|tonight|all"}}\n' +
              '- {"tool":"notify_caregiver","args":{"messageNote":"short update reason"}}\n' +
              '- {"tool":"clarify","args":{}}',
          },
          {
            role: 'user',
            content: `Language: ${language}\nVerified medicines on file: ${medNames}\nContext hint: ${medicineHint || 'none'}\nUser message: ${message.slice(0, 350)}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      return { decision: fallback, usedLlm: false };
    }
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const raw = (json.choices?.[0]?.message?.content || '')
      .replace(/^```json\s*/i, '')
      .replace(/```$/, '')
      .trim();
    const parsed = JSON.parse(raw) as { tool?: string; args?: ToolDecision['args'] };
    const allowed: AgentToolName[] = [
      'get_medicines',
      'explain_medicine',
      'get_schedule',
      'prepare_reminder',
      'mark_dose',
      'notify_caregiver',
      'clarify',
    ];
    if (parsed.tool && allowed.includes(parsed.tool as AgentToolName)) {
      return {
        decision: {
          tool: parsed.tool as AgentToolName,
          args: parsed.args && typeof parsed.args === 'object' ? parsed.args : {},
        },
        usedLlm: true,
      };
    }
  } catch {
    // Fall back deterministically if LLM fails or returns invalid JSON
  } finally {
    clearTimeout(timer);
  }
  return { decision: fallback, usedLlm: false };
}

async function formatSpokenReply(params: {
  language: SupportedLang;
  userMessage: string;
  factsSummary: string;
  fallbackText: string;
}): Promise<{ text: string; live: boolean }> {
  if (!isSarvamConfigured()) {
    return { text: params.fallbackText, live: false };
  }
  const langMeta = getLanguageMeta(params.language);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 11000);
  try {
    const res = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
      method: 'POST',
      headers: {
        'api-subscription-key': process.env.SARVAM_API_KEY!.trim(),
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: SARVAM_LLM_MODEL,
        temperature: 0.2,
        max_tokens: 260,
        messages: [
          {
            role: 'system',
            content:
              `You are DawaCheck, a calm, warm voice companion for elderly users. Reply ONLY in ${langMeta.label} (${langMeta.nativeLabel}). ` +
              `Speak in 2–3 short, natural sentences suitable for voice playback. Use ONLY the verified facts provided. ` +
              `Never invent medicines, dosages, diagnoses, or say an action is completed if it still awaits confirmation.`,
          },
          {
            role: 'user',
            content: `User said: ${params.userMessage.slice(0, 260)}\n\nVerified backend facts:\n${params.factsSummary}`,
          },
        ],
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = json.choices?.[0]?.message?.content?.trim();
      if (text) return { text, live: true };
    }
  } catch {
    // Fall through cleanly
  } finally {
    clearTimeout(timer);
  }
  return { text: params.fallbackText, live: false };
}

export async function runVoiceAgent(params: {
  message: string;
  language: SupportedLang;
  medicineHint?: string;
  recentContext?: { lastMedicineName?: string; lastTool?: string };
}): Promise<AgentTurnOutput> {
  const startedAt = Date.now();
  const { message, language, medicineHint, recentContext } = params;
  const effectiveHint = (medicineHint || recentContext?.lastMedicineName || '').trim() || undefined;
  expireOldPendingActions();

  // 1a. Hard medical safety boundary BEFORE any LLM call or tool execution
  if (UNSAFE_PATTERNS.some((re) => re.test(message))) {
    const refusal = getSafetyRefusal(language);
    const latencyMs = Date.now() - startedAt;
    logAgentAudit({ toolName: 'safety_refusal', mode: 'safety_refusal', language, status: 'refused', latencyMs });
    return {
      mode: 'safety_refusal',
      language,
      toolUsed: 'safety_refusal',
      toolLabel: getToolLabel('safety_refusal'),
      latencyMs,
      answer: refusal,
      whyPrescribedNote: getWhyPrescribedNote(language),
      sourceName: 'DawaCheck Medical Safety Guardrail',
      sourceUrl: '',
      safetyFlag: true,
      medicineName: effectiveHint || null,
      pendingAction: null,
    };
  }

  // 1b. Missed-dose guidance boundary (never encourage doubling or altering doses)
  if (MISSED_DOSE_QUESTION_PATTERNS.some((re) => re.test(message))) {
    const guidance = getMissedDoseGuidance(language);
    const latencyMs = Date.now() - startedAt;
    logAgentAudit({ toolName: 'safety_refusal', mode: 'safety_refusal', language, status: 'missed_dose_guidance', latencyMs });
    return {
      mode: 'safety_refusal',
      language,
      toolUsed: 'safety_refusal',
      toolLabel: 'Missed-dose safety guidance',
      latencyMs,
      answer: guidance,
      whyPrescribedNote: getWhyPrescribedNote(language),
      sourceName: 'DawaCheck Medical Safety Guardrail',
      sourceUrl: '',
      safetyFlag: true,
      medicineName: effectiveHint || null,
      pendingAction: null,
    };
  }

  const verifiedMeds = getVerifiedMedicinesFromDb();
  const todaySchedule = getTodayScheduleFromDb();
  const { decision } = await selectToolWithSarvam(message, language, verifiedMeds, effectiveHint);

  let tool = decision.tool;
  const args = decision.args || {};

  // Override minor routing confusion when user clearly asks for a relative reminder ("in 10 minutes")
  if (
    tool === 'clarify' &&
    /(remind|reminder|alarm|याद दिला|రిమైండర్|గుర్తు)/i.test(message)
  ) {
    tool = 'prepare_reminder';
  }

  // Tool 1: get_medicines
  if (tool === 'get_medicines') {
    const items = verifiedMeds.map((m) => ({
      label: `${m.name} ${m.strength}`.trim(),
      meta: [m.dosage, m.frequency, m.timing].filter(Boolean).join(' · '),
    }));

    const fallbackText =
      verifiedMeds.length === 0
        ? language === 'hi'
          ? 'अभी कोई सत्यापित दवाई सेव नहीं है। कृपया पहले प्रिस्क्रिप्शन अपलोड करके सत्यापित करें।'
          : language === 'te'
            ? 'ప్రస్తుతం ధృవీకరించిన మందులు ఏవీ లేవు. దయచేసి ముందుగా ప్రిస్క్రిప్షన్‌ను అప్‌లోడ్ చేసి ధృవీకరించండి.'
            : 'You do not have any verified medicines on file yet. Please upload and verify a prescription first.'
        : language === 'hi'
          ? `आपकी सत्यापित दवाइयाँ हैं: ${verifiedMeds.map((m) => `${m.name} ${m.strength}`).join(', ')}। किसी दवा के बारे में जानना चाहें तो पूछिए।`
          : language === 'te'
            ? `మీ ధృవీకరించిన మందులు: ${verifiedMeds.map((m) => `${m.name} ${m.strength}`).join(', ')}. ఏదైనా మందు గురించి వివరంగా అడగవచ్చు.`
            : `Your verified medicines on file are ${verifiedMeds.map((m) => `${m.name} ${m.strength}`.trim()).join(', ')}. Ask me about any of them anytime.`;

    const facts =
      verifiedMeds.length === 0
        ? '0 verified medicines on file.'
        : verifiedMeds.map((m) => `- ${m.name} ${m.strength}: ${m.dosage}, ${m.frequency}, ${m.timing}`).join('\n');
    const spoken = await formatSpokenReply({ language, userMessage: message, factsSummary: facts, fallbackText });
    const latencyMs = Date.now() - startedAt;
    logAgentAudit({ toolName: 'get_medicines', mode: spoken.live ? 'live_sarvam' : 'demo_mode', language, status: 'ok', latencyMs });

    return {
      mode: spoken.live ? 'live_sarvam' : 'demo_mode',
      language,
      toolUsed: 'get_medicines',
      toolLabel: getToolLabel('get_medicines'),
      latencyMs,
      answer: spoken.text,
      whyPrescribedNote: '',
      sourceName: 'Verified prescription records (SQLite)',
      sourceUrl: '',
      safetyFlag: false,
      medicineName: null,
      pendingAction: null,
      items,
    };
  }

  // Tool 2: get_schedule
  if (tool === 'get_schedule') {
    const period = args.period || 'all';
    const filtered = filterScheduleByPeriod(todaySchedule, period);
    const items = filtered.map((s) => ({
      label: `${formatTime12h(s.timeOfDay)} · ${s.medicineName} ${s.strength}`.trim(),
      meta: `${s.dosage}${s.mealContext ? ` · ${s.mealContext}` : ''} (${s.todayStatus === 'taken' ? 'Taken' : s.todayStatus === 'not_taken' ? 'Not taken' : 'Pending'})`,
    }));

    const periodLabel = period === 'all' ? 'today' : period;
    const fallbackText =
      filtered.length === 0
        ? language === 'hi'
          ? `${periodLabel === 'tonight' || periodLabel === 'evening' ? 'आज रात' : 'इस समय'} कोई निर्धारित दवाई नहीं है।`
          : language === 'te'
            ? `${periodLabel === 'tonight' || periodLabel === 'evening' ? 'ఈ రాత్రి' : 'ఈ సమయంలో'} తీసుకోవాల్సిన మందులు లేవు.`
            : `You have no verified medicines scheduled for ${periodLabel}.`
        : language === 'hi'
          ? `${periodLabel === 'tonight' || periodLabel === 'evening' ? 'आज रात' : 'आज'} के लिए आपकी दवाइयाँ: ${filtered.map((s) => `${s.medicineName} ${s.strength} (${formatTime12h(s.timeOfDay)})`).join(', ')}।`
          : language === 'te'
            ? `${periodLabel === 'tonight' || periodLabel === 'evening' ? 'ఈ రాత్రి' : 'ఈరోజు'} మీ మందులు: ${filtered.map((s) => `${s.medicineName} ${s.strength} (${formatTime12h(s.timeOfDay)})`).join(', ')}.`
            : `For ${periodLabel}, you have: ${filtered.map((s) => `${s.medicineName} ${s.strength} at ${formatTime12h(s.timeOfDay)}${s.todayStatus === 'taken' ? ' (already taken)' : ''}`).join(', ')}.`;

    const facts =
      filtered.length === 0
        ? `No medicines scheduled for period=${period}. Total verified schedules today: ${todaySchedule.length}.`
        : `Schedules for period=${period}:\n` +
          filtered
            .map(
              (s) =>
                `- ${s.medicineName} ${s.strength} (${s.dosage}) at ${formatTime12h(s.timeOfDay)}, ${s.mealContext}, status: ${s.todayStatus}`,
            )
            .join('\n');

    const spoken = await formatSpokenReply({ language, userMessage: message, factsSummary: facts, fallbackText });
    const latencyMs = Date.now() - startedAt;
    logAgentAudit({ toolName: 'get_schedule', mode: spoken.live ? 'live_sarvam' : 'demo_mode', language, status: 'ok', latencyMs });

    return {
      mode: spoken.live ? 'live_sarvam' : 'demo_mode',
      language,
      toolUsed: 'get_schedule',
      toolLabel: getToolLabel('get_schedule'),
      latencyMs,
      answer: spoken.text,
      whyPrescribedNote: '',
      sourceName: 'Today’s verified medication schedule (SQLite)',
      sourceUrl: '',
      safetyFlag: false,
      medicineName: null,
      pendingAction: null,
      items,
    };
  }

  // Tool 3: explain_medicine
  if (tool === 'explain_medicine') {
    const queryName = (args.medicineName || effectiveHint || message).trim();
    const matchedVerified = matchMedicineByName(queryName, verifiedMeds) || matchMedicineByName(message, verifiedMeds);
    const lookupTarget = matchedVerified?.name || queryName;
    const info = await generateMedicineExplanation(lookupTarget, language);

    if (!info.available) {
      const unavailableText =
        language === 'hi'
          ? 'मुझे इस दवा की विश्वसनीय जानकारी नहीं मिली। मैं अनुमान नहीं लगाऊँगा — कृपया अपने डॉक्टर या फार्मासिस्ट से पूछें।'
          : language === 'te'
            ? 'ఈ మందు గురించి నమ్మదగిన సమాచారం దొరకలేదు. నేను ఊహించి చెప్పను — దయచేసి మీ వైద్యుడు లేదా ఫార్మసిస్ట్‌ను అడగండి.'
            : 'I could not find a verified reference for that medicine. I will not guess — please ask your doctor or pharmacist directly.';
      const latencyMs = Date.now() - startedAt;
      logAgentAudit({ toolName: 'explain_medicine', mode: 'unavailable', language, status: 'not_found', latencyMs });
      return {
        mode: 'unavailable',
        language,
        toolUsed: 'explain_medicine',
        toolLabel: getToolLabel('explain_medicine'),
        latencyMs,
        answer: unavailableText,
        whyPrescribedNote: getWhyPrescribedNote(language),
        sourceName: info.sourceName || 'DawaCheck Safety Gate',
        sourceUrl: '',
        safetyFlag: false,
        medicineName: lookupTarget,
        pendingAction: null,
      };
    }

    const fallbackText = `${matchedVerified?.name || lookupTarget}: ${info.generalUse} ${info.simpleExplanation}`;
    const facts = `Medicine: ${matchedVerified?.name || lookupTarget}\nGeneral use: ${info.generalUse}\nSimple explanation: ${info.simpleExplanation}\nKey precautions: ${(info.importantInfo || []).join(' ')}`;
    const spoken = await formatSpokenReply({ language, userMessage: message, factsSummary: facts, fallbackText });
    const latencyMs = Date.now() - startedAt;
    logAgentAudit({ toolName: 'explain_medicine', mode: spoken.live ? 'live_sarvam' : 'demo_mode', language, status: 'ok', latencyMs });

    return {
      mode: spoken.live ? 'live_sarvam' : 'demo_mode',
      language,
      toolUsed: 'explain_medicine',
      toolLabel: getToolLabel('explain_medicine'),
      latencyMs,
      answer: spoken.text,
      whyPrescribedNote: getWhyPrescribedNote(language),
      sourceName: info.sourceName || 'Trusted Medicine Reference',
      sourceUrl: info.sourceUrl || '',
      safetyFlag: false,
      medicineName: matchedVerified?.name || lookupTarget,
      pendingAction: null,
    };
  }

  // Tool 4: prepare_reminder (ALWAYS requires explicit user confirmation before activating!)
  if (tool === 'prepare_reminder') {
    if (verifiedMeds.length === 0) {
      const msg =
        language === 'hi'
          ? 'रिमाइंडर बनाने के लिए पहले कोई सत्यापित प्रिस्क्रिप्शन होना जरूरी है।'
          : language === 'te'
            ? 'రిమైండర్ సెట్ చేయడానికి ముందుగా ధృవీకరించిన ప్రిస్క్రిప్షన్ అవసరం.'
            : 'I can only prepare reminders from a verified prescription. Please upload and verify one first.';
      const latencyMs = Date.now() - startedAt;
      logAgentAudit({ toolName: 'prepare_reminder', mode: 'demo_mode', language, status: 'no_verified_rx', latencyMs });
      return {
        mode: 'unavailable',
        language,
        toolUsed: 'prepare_reminder',
        toolLabel: getToolLabel('prepare_reminder'),
        latencyMs,
        answer: msg,
        whyPrescribedNote: '',
        sourceName: 'Verified prescription guardrail',
        sourceUrl: '',
        safetyFlag: false,
        medicineName: null,
        pendingAction: null,
      };
    }

    const minutes =
      typeof args.minutesFromNow === 'number' && args.minutesFromNow >= 1 && args.minutesFromNow <= 720
        ? Math.round(args.minutesFromNow)
        : parseMinutesFromText(message);
    const clockTime =
      (args.timeOfDay && /^\d{2}:\d{2}$/.test(args.timeOfDay) ? args.timeOfDay : null) ||
      parseClockTimeFromText(message);
    const targetTime = minutes ? addMinutesHHMM(minutes) : clockTime || addMinutesHHMM(10);

    // Match verified medicine explicitly, or use conversation context, or fall back to next pending scheduled medicine today
    let med =
      (args.medicineName ? matchMedicineByName(args.medicineName, verifiedMeds) : null) ||
      matchMedicineByName(message, verifiedMeds) ||
      (effectiveHint ? matchMedicineByName(effectiveHint, verifiedMeds) : null);

    if (!med) {
      const nextPending = todaySchedule.find((s) => s.todayStatus === 'pending') || todaySchedule[0];
      if (nextPending) {
        med = verifiedMeds.find((m) => m.id === nextPending.medicineId) || verifiedMeds[0];
      } else {
        med = verifiedMeds[0];
      }
    }

    const timeDisplay = formatTime12h(targetTime);
    const summary = `Set reminder for ${med.name} ${med.strength} at ${timeDisplay}`.trim();
    const detail = `${med.dosage}${med.timing ? ` · ${med.timing}` : ''} (verified prescription)${minutes ? ` · in ${minutes} minute${minutes === 1 ? '' : 's'}` : ''}`;

    const pendingAction = createPendingAction({
      toolName: 'prepare_reminder',
      summary,
      language,
      payload: {
        medicineId: med.id,
        medicineName: med.name,
        strength: med.strength,
        timeOfDay: targetTime,
        mealContext: med.timing,
        detail,
      },
    });

    const fallbackText =
      language === 'hi'
        ? `मैं ${med.name} ${med.strength} के लिए ${timeDisplay} का रिमाइंडर तैयार कर रहा हूँ। इसे चालू करने से पहले कृपया नीचे Confirm दबाएं।`
        : language === 'te'
          ? `${med.name} ${med.strength} కోసం ${timeDisplay} కి రిమైండర్ సిద్ధం చేశాను. దీన్ని ప్రారంభించడానికి దయచేసి క్రింద Confirm నొక్కండి.`
          : `I have prepared a reminder for ${med.name} ${med.strength} at ${timeDisplay}. Please review and tap Confirm below before I activate it.`;

    const latencyMs = Date.now() - startedAt;
    logAgentAudit({ toolName: 'prepare_reminder', mode: isSarvamConfigured() ? 'live_sarvam' : 'demo_mode', language, status: 'awaiting_confirm', latencyMs });

    return {
      mode: isSarvamConfigured() ? 'live_sarvam' : 'demo_mode',
      language,
      toolUsed: 'prepare_reminder',
      toolLabel: getToolLabel('prepare_reminder'),
      latencyMs,
      answer: fallbackText,
      whyPrescribedNote: '',
      sourceName: 'Verified prescription · Confirmation required',
      sourceUrl: '',
      safetyFlag: false,
      medicineName: med.name,
      pendingAction,
    };
  }

  // Tool 5: mark_dose (checks ambiguity; requires explicit confirmation before DB write)
  if (tool === 'mark_dose') {
    const desiredStatus: 'taken' | 'not_taken' = args.doseStatus === 'not_taken' ? 'not_taken' : 'taken';
    const medQuery = args.medicineName || medicineHint || '';
    const periodFiltered = args.period && args.period !== 'all'
      ? filterScheduleByPeriod(todaySchedule, args.period)
      : todaySchedule;

    let candidates = periodFiltered.filter((s) => s.todayStatus === 'pending');
    if (medQuery) {
      const lower = medQuery.toLowerCase();
      const firstWord = lower.split(/\s+/)[0];
      const exact = periodFiltered.filter(
        (s) =>
          s.medicineName.toLowerCase().includes(lower) ||
          (firstWord.length >= 4 && s.medicineName.toLowerCase().includes(firstWord)),
      );
      if (exact.length > 0) candidates = exact;
    }

    if (candidates.length === 0) {
      const msg =
        language === 'hi'
          ? 'आज के लिए उस दवा की कोई लंबित खुराक नहीं मिली। कृपया दवा का नाम और समय बताएं।'
          : language === 'te'
            ? 'ఈరోజు ఆ మందు కోసం పెండింగ్ డోస్ కనిపించలేదు. దయచేసి మందు పేరు మరియు సమయం చెప్పండి.'
            : 'I could not find a matching dose on today’s schedule. Please tell me the medicine name and time.';
      const latencyMs = Date.now() - startedAt;
      logAgentAudit({ toolName: 'mark_dose', mode: 'demo_mode', language, status: 'not_found', latencyMs });
      return {
        mode: 'unavailable',
        language,
        toolUsed: 'mark_dose',
        toolLabel: getToolLabel('mark_dose'),
        latencyMs,
        answer: msg,
        whyPrescribedNote: '',
        sourceName: 'Today’s schedule (SQLite)',
        sourceUrl: '',
        safetyFlag: false,
        medicineName: medQuery || null,
        pendingAction: null,
      };
    }

    if (candidates.length > 1) {
      const choices = candidates.slice(0, 4);
      const items = choices.map((c) => ({
        label: `${c.medicineName} ${c.strength}`.trim(),
        meta: `${formatTime12h(c.timeOfDay)} · ${c.mealContext || c.dosage}`,
      }));
      const msg =
        language === 'hi'
          ? `मुझे एक से अधिक खुराक मिलीं। कृपया बताएं कौन सी: ${choices.map((c) => `${c.medicineName} (${formatTime12h(c.timeOfDay)})`).join(', ')}?`
          : language === 'te'
            ? `ఒకటి కంటే ఎక్కువ డోసులు కనిపించాయి. ఏది నమోదు చేయాలో చెప్పండి: ${choices.map((c) => `${c.medicineName} (${formatTime12h(c.timeOfDay)})`).join(', ')}?`
            : `I found more than one matching dose today. Which one should I mark as ${desiredStatus === 'taken' ? 'Taken' : 'Not Taken'}: ${choices.map((c) => `${c.medicineName} at ${formatTime12h(c.timeOfDay)}`).join(', ')}?`;
      const latencyMs = Date.now() - startedAt;
      logAgentAudit({ toolName: 'mark_dose', mode: 'demo_mode', language, status: 'ambiguous', latencyMs });
      return {
        mode: 'demo_mode',
        language,
        toolUsed: 'clarify',
        toolLabel: getToolLabel('clarify'),
        latencyMs,
        answer: msg,
        whyPrescribedNote: '',
        sourceName: 'Ambiguity check · No dose changed',
        sourceUrl: '',
        safetyFlag: false,
        medicineName: null,
        pendingAction: null,
        items,
      };
    }

    const match = candidates[0];
    const statusLabel = desiredStatus === 'taken' ? 'Taken' : 'Not Taken';

    // Duplicate dose-record prevention: if already logged with the same status today, inform honestly
    if (match.todayStatus === desiredStatus) {
      const alreadyMsg =
        language === 'hi'
          ? `${match.medicineName} ${match.strength} (${formatTime12h(match.timeOfDay)}) आज पहले ही '${desiredStatus === 'taken' ? 'ले ली' : 'नहीं ली'}' के रूप में दर्ज है। कोई नया डुप्लिकेट रिकॉर्ड नहीं बनाया गया।`
          : language === 'te'
            ? `${match.medicineName} ${match.strength} (${formatTime12h(match.timeOfDay)}) ఈరోజు ఇప్పటికే '${desiredStatus === 'taken' ? 'వేసుకున్నాను' : 'వేసుకోలేదు'}' గా నమోదై ఉంది. కొత్త డూప్లికేట్ రికార్డ్ జోడించబడలేదు.`
            : `${match.medicineName} ${match.strength} (${formatTime12h(match.timeOfDay)}) is already recorded as ${statusLabel} for today. No duplicate entry was created.`;
      const latencyMs = Date.now() - startedAt;
      logAgentAudit({ toolName: 'mark_dose', mode: 'demo_mode', language, status: 'duplicate_prevented', latencyMs });
      return {
        mode: 'demo_mode',
        language,
        toolUsed: 'mark_dose',
        toolLabel: 'Duplicate dose prevented',
        latencyMs,
        answer: alreadyMsg,
        whyPrescribedNote: '',
        sourceName: 'Dose history (SQLite unique check)',
        sourceUrl: '',
        safetyFlag: false,
        medicineName: match.medicineName,
        pendingAction: null,
      };
    }

    const summary = `Mark ${match.medicineName} ${match.strength} (${formatTime12h(match.timeOfDay)}) as ${statusLabel}`;
    const detail = `${match.dosage}${match.mealContext ? ` · ${match.mealContext}` : ''} · Today (${getTodayDateString()})`;

    const pendingAction = createPendingAction({
      toolName: 'mark_dose',
      summary,
      language,
      payload: {
        scheduleId: match.id,
        medicineName: match.medicineName,
        strength: match.strength,
        timeOfDay: match.timeOfDay,
        status: desiredStatus,
        detail,
      },
    });

    const fallbackText =
      language === 'hi'
        ? `क्या मैं ${match.medicineName} (${formatTime12h(match.timeOfDay)}) को '${desiredStatus === 'taken' ? 'ले ली' : 'नहीं ली'}' के रूप में दर्ज करूँ? कृपया नीचे Confirm दबाएं।`
        : language === 'te'
          ? `${match.medicineName} (${formatTime12h(match.timeOfDay)}) ను '${desiredStatus === 'taken' ? 'వేసుకున్నాను' : 'వేసుకోలేదు'}' గా నమోదు చేయాలా? దయచేసి క్రింద Confirm నొక్కండి.`
          : `Please confirm: should I mark ${match.medicineName} ${match.strength} at ${formatTime12h(match.timeOfDay)} as ${statusLabel}?`;

    const latencyMs = Date.now() - startedAt;
    logAgentAudit({ toolName: 'mark_dose', mode: isSarvamConfigured() ? 'live_sarvam' : 'demo_mode', language, status: 'awaiting_confirm', latencyMs });

    return {
      mode: isSarvamConfigured() ? 'live_sarvam' : 'demo_mode',
      language,
      toolUsed: 'mark_dose',
      toolLabel: getToolLabel('mark_dose'),
      latencyMs,
      answer: fallbackText,
      whyPrescribedNote: '',
      sourceName: 'Dose tracking · Confirmation required',
      sourceUrl: '',
      safetyFlag: false,
      medicineName: match.medicineName,
      pendingAction,
    };
  }

  // Tool 6: notify_caregiver (ALWAYS requires explicit confirmation before sending!)
  if (tool === 'notify_caregiver') {
    const caregivers = getCaregiversFromDb();
    if (caregivers.length === 0) {
      const msg =
        language === 'hi'
          ? 'अभी कोई परिवार सदस्य या केयरगिवर संपर्क जुड़ा नहीं है। कृपया पहले Family पेज पर संपर्क जोड़ें।'
          : language === 'te'
            ? 'ప్రస్తుతం ఏ కుటుంబ సభ్యుడు లేదా కేర్‌గివర్ సంప్రదింపు వివరాలు లేవు. దయచేసి ముందుగా Family పేజీలో జోడించండి.'
            : 'No authorized caregiver contact is set up yet. Please add a caregiver on the Family page first.';
      const latencyMs = Date.now() - startedAt;
      logAgentAudit({ toolName: 'notify_caregiver', mode: 'demo_mode', language, status: 'no_caregiver', latencyMs });
      return {
        mode: 'unavailable',
        language,
        toolUsed: 'notify_caregiver',
        toolLabel: getToolLabel('notify_caregiver'),
        latencyMs,
        answer: msg,
        whyPrescribedNote: '',
        sourceName: 'Caregiver list (SQLite)',
        sourceUrl: '',
        safetyFlag: false,
        medicineName: null,
        pendingAction: null,
      };
    }

    const cg = caregivers[0];
    const takenCount = todaySchedule.filter((s) => s.todayStatus === 'taken').length;
    const totalCount = todaySchedule.length;
    const updateMessage =
      args.messageNote && args.messageNote.length > 8 && !/notify|tell|message/i.test(args.messageNote)
        ? `DawaCheck update: ${args.messageNote.slice(0, 140)} (${takenCount}/${totalCount} doses taken today).`
        : `DawaCheck update: ${takenCount} of ${totalCount} verified doses have been marked as taken today.`;

    const summary = `Send update to ${cg.name} (${cg.relationship})`;
    const detail = `Via ${cg.channel.toUpperCase()}${cg.isDemo ? ' · Demo contact (simulated log)' : ''} · “${updateMessage}”`;

    const pendingAction = createPendingAction({
      toolName: 'notify_caregiver',
      summary,
      language,
      payload: {
        caregiverId: cg.id,
        caregiverName: cg.name,
        phone: cg.phone,
        channel: cg.channel,
        message: updateMessage,
        detail,
      },
    });

    const fallbackText =
      language === 'hi'
        ? `मैंने ${cg.name} के लिए एक संदेश तैयार किया है। भेजने से पहले कृपया नीचे Confirm दबाएं।`
        : language === 'te'
          ? `${cg.name} కు పంపడానికి ఒక సందేశాన్ని సిద్ధం చేశాను. పంపే ముందు దయచేసి క్రింద Confirm నొక్కండి.`
          : `I prepared a message for ${cg.name}. Please review the preview and tap Confirm below before I send it.`;

    const latencyMs = Date.now() - startedAt;
    logAgentAudit({ toolName: 'notify_caregiver', mode: isSarvamConfigured() ? 'live_sarvam' : 'demo_mode', language, status: 'awaiting_confirm', latencyMs });

    return {
      mode: isSarvamConfigured() ? 'live_sarvam' : 'demo_mode',
      language,
      toolUsed: 'notify_caregiver',
      toolLabel: getToolLabel('notify_caregiver'),
      latencyMs,
      answer: fallbackText,
      whyPrescribedNote: '',
      sourceName: 'Caregiver update · Confirmation required',
      sourceUrl: '',
      safetyFlag: false,
      medicineName: null,
      pendingAction,
    };
  }

  // Fallback clarification
  const clarifyText =
    language === 'hi'
      ? 'आप मुझसे आज की दवाइयों का समय, किसी दवा का सामान्य उपयोग, 10 मिनट बाद रिमाइंडर सेट करना, खुराक दर्ज करना, या परिवार को संदेश भेजने के बारे में कह सकते हैं।'
      : language === 'te'
        ? 'ఈరోజు మందుల సమయాలు, ఏదైనా మందు గురించి వివరాలు, 10 నిమిషాల్లో రిమైండర్ సెట్ చేయడం, డోస్ నమోదు చేయడం లేదా కుటుంబానికి సందేశం పంపడం గురించి నన్ను అడగవచ్చు.'
        : 'I can check tonight’s medicine schedule, explain a verified medicine, prepare a reminder (for example, “Remind me in 10 minutes”), mark a dose, or prepare a caregiver update.';

  const latencyMs = Date.now() - startedAt;
  logAgentAudit({ toolName: 'clarify', mode: 'demo_mode', language, status: 'clarify', latencyMs });
  return {
    mode: 'demo_mode',
    language,
    toolUsed: 'clarify',
    toolLabel: getToolLabel('clarify'),
    latencyMs,
    answer: clarifyText,
    whyPrescribedNote: '',
    sourceName: 'DawaCheck Voice Agent',
    sourceUrl: '',
    safetyFlag: false,
    medicineName: null,
    pendingAction: null,
  };
}
