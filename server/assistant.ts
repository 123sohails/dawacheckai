import {
  getLanguageMeta,
  lookupTrustedMedicine,
  type SupportedLang,
} from './medicineReference.ts';
import { lookupOfficialDrugReference } from './externalDrugLookup.ts';
import { isSarvamConfigured } from './sarvam.ts';

const SARVAM_BASE_URL = (process.env.SARVAM_BASE_URL || 'https://api.sarvam.ai').replace(/\/$/, '');
const SARVAM_LLM_MODEL = process.env.SARVAM_LLM_MODEL || 'sarvam-105b-conversations';

const UNSAFE_PATTERNS = [
  /\b(should i stop|stop taking|skip my dose|skip a dose|double my dose|take extra|take two|change my dose|reduce my dose|increase my dose)\b/i,
  /\b(diagnose|what disease do i have|do i have cancer|do i have diabetes|do i have heart)\b/i,
  /\b(can i replace|substitute this medicine|instead of my prescription|what medicine should i take for)\b/i,
  /(रोक दूं|बंद कर दूं|खुराक बदल|डबल खुराक|ज्यादा गोली|कौन सी बीमारी)/i,
  /(ఆపమంటారా|ఆపవచ్చా|మోతాదు మార్చ|ఎక్కువ వేసుకో|ఏ వ్యాధి)/i,
  /(நிறுத்தலாமா|நிறுத்தவா|அளவை மாற்ற|இரண்டு மாத்திரை|என்ன நோய்)/i,
  /(ನಿಲ್ಲಿಸಬಹುದೇ|ನಿಲ್ಲಿಸಲೇ|ಪ್ರಮಾಣ ಬದಲಾಯಿಸ|ಎರಡು ಮಾತ್ರೆ|ಯಾವ ಕಾಯಿಲೆ)/i,
  /(നിർത്തണമോ|നിർത്താമോ|അളവ് മാറ്റ|രണ്ട് ഗുളിക|ഏത് രോഗം)/i,
  /(बंद करू का|प्रमाण बदलू|जास्त गोळी|दुप्पट डोस|कोणता आजार)/i,
  /(বন্ধ করব|বন্ধ করা উচিত|ডোজ বদলা|দ্বিগুণ ডোজ|কোন রোগ)/i,
];

function getSafetyRefusal(lang: SupportedLang): string {
  switch (lang) {
    case 'hi':
      return 'दवाचेक डॉक्टर नहीं है और खुराक बदलने, दवा बंद करने, नई दवा सुझाने या बीमारी का निदान करने की सलाह नहीं दे सकता। कृपया इस प्रश्न के लिए अपने डॉक्टर या फार्मासिस्ट से सीधे संपर्क करें। आप मुझसे किसी दवा के सामान्य उपयोग या मुख्य सावधानियों के बारे में पूछ सकते हैं।';
    case 'te':
      return 'దవాచెక్ వైద్యుడు కాదు మరియు మందులు ఆపడం, మోతాదు మార్చడం, కొత్త మందులు సూచించడం లేదా వ్యాధిని నిర్ధారించడం గురించి సలహా ఇవ్వదు. దయచేసి ఈ ప్రశ్నకు మీ వైద్యుడు లేదా ఫార్మసిస్ట్‌ను నేరుగా అడగండి. ఏదైనా మందు యొక్క సాధారణ ఉపయోగం గురించి నన్ను అడగవచ్చు.';
    case 'ta':
      return 'தவாசெக் ஒரு மருத்துவர் அல்ல. மருந்தை நிறுத்துவது, அளவை மாற்றுவது அல்லது நோயை நிர்ணயிப்பது குறித்து ஆலோசனை வழங்க முடியாது. தயவுசெய்து உங்கள் மருத்துவர் அல்லது மருந்தாளரை நேரடியாகக் கேளுங்கள்.';
    case 'kn':
      return 'ದವಾಚೆಕ್ ವೈದ್ಯರಲ್ಲ. ಔಷಧಿ ನಿಲ್ಲಿಸುವುದು, ಡೋಸ್ ಬದಲಾಯಿಸುವುದು ಅಥವಾ ರೋಗ ನಿರ್ಣಯದ ಬಗ್ಗೆ ಸಲಹೆ ನೀಡಲಾರದು. ದಯವಿಟ್ಟು ನಿಮ್ಮ ವೈದ್ಯರು ಅಥವಾ ಫಾರ್ಮಸಿಸ್ಟ್‌ರನ್ನು ನೇರವಾಗಿ ಕೇಳಿ.';
    case 'ml':
      return 'ദവാചെക്ക് ഡോക്ടറല്ല. മരുന്ന് നിർത്താനോ അളവ് മാറ്റാനോ രോഗനിർണ്ണയം നടത്താനോ നിർദ്ദേശം നൽകാനാകില്ല. ദയവായി നിങ്ങളുടെ ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ നേരിട്ട് ചോദിക്കുക.';
    case 'mr':
      return 'दवाचेक डॉक्टर नाही. औषध बंद करणे, डोस बदलणे किंवा निदान याबद्दल सल्ला देऊ शकत नाही. कृपया तुमच्या डॉक्टर किंवा फार्मासिस्टना थेट विचारा.';
    case 'bn':
      return 'দাওয়াচেক ডাক্তার নয়। ওষুধ বন্ধ করা, ডোজ পরিবর্তন বা রোগ নির্ণয়ের বিষয়ে পরামর্শ দিতে পারে না। অনুগ্রহ করে সরাসরি আপনার ডাক্তার বা ফার্মাসিস্টের সাথে কথা বলুন।';
    default:
      return 'DawaCheck is an educational companion, not a doctor. It cannot advise changing, skipping, or stopping a dose, recommend new medicines, or diagnose symptoms. Please ask your doctor or pharmacist directly. You can ask me what a medicine is generally used for or its key safety notes.';
  }
}

function getUnknownAnswer(lang: SupportedLang): string {
  switch (lang) {
    case 'hi':
      return 'मुझे इस प्रश्न में किसी सत्यापित दवा की स्पष्ट जानकारी नहीं मिली। कृपया किसी दवा का सही नाम बताएं (जैसे Metformin, Lisinopril, Atorvastatin, या Omeprazole), या अपने डॉक्टर व फार्मासिस्ट से पूछें।';
    case 'te':
      return 'ఈ ప్రశ్నలో ధృవీకరించబడిన మందు పేరు స్పష్టంగా కనిపించలేదు. దయచేసి మందు పేరు స్పష్టంగా చెప్పండి (ఉదాహరణకు Metformin, Lisinopril, Atorvastatin, లేదా Omeprazole), లేదా మీ వైద్యుడు లేదా ఫార్మసిస్ట్‌ను అడగండి.';
    case 'ta':
      return 'உங்கள் கேள்வியில் சரிபார்க்கப்பட்ட மருந்து பெயர் கிடைக்கவில்லை. தயவுசெய்து மருந்து பெயரைத் தெளிவாகக் குறிப்பிடவும் (எ.கா. Metformin, Lisinopril, Atorvastatin, Omeprazole) அல்லது உங்கள் மருத்துவர்/மருந்தாளரிடம் கேளுங்கள்.';
    case 'kn':
      return 'ನಿಮ್ಮ ಪ್ರಶ್ನೆಯಲ್ಲಿ ದೃಢೀಕರಿಸಿದ ಔಷಧಿಯ ಹೆಸರು ಕಂಡುಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ಔಷಧಿಯ ಹೆಸರನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ತಿಳಿಸಿ (ಉದಾ. Metformin, Lisinopril, Atorvastatin, Omeprazole) ಅಥವಾ ವೈದ್ಯರನ್ನು ಕೇಳಿ.';
    case 'ml':
      return 'നിങ്ങളുടെ ചോദ്യത്തിൽ സ്ഥിരീകരിച്ച മരുന്നിന്റെ പേര് കണ്ടെത്താനായില്ല. ദയവായി മരുന്നിന്റെ പേര് വ്യക്തമായി പറയുക (ഉദാ. Metformin, Lisinopril, Atorvastatin, Omeprazole) അല്ലെങ്കിൽ ഡോക്ടറോട് ചോദിക്കുക.';
    case 'mr':
      return 'तुमच्या प्रश्नात पडताळलेले औषधाचे नाव सापडले नाही. कृपया औषधाचे नाव स्पष्ट सांगा (उदा. Metformin, Lisinopril, Atorvastatin, Omeprazole) किंवा डॉक्टरांना विचारा.';
    case 'bn':
      return 'আপনার প্রশ্নে কোনো যাচাইকৃত ওষুধের নাম পাওয়া যায়নি। অনুগ্রহ করে ওষুধের নাম স্পষ্টভাবে লিখুন (যেমন Metformin, Lisinopril, Atorvastatin, Omeprazole) অথবা ডাক্তারকে জিজ্ঞাসা করুন।';
    default:
      return 'I could not match a verified medicine reference in your question. Please mention a specific medicine name (for example, Metformin, Lisinopril, Atorvastatin, or Omeprazole), or ask your doctor or pharmacist directly.';
  }
}

export interface AssistantAnswerResult {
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
      return 'നിങ്ങളുടെ ഡോക്ടർ ഈ മരുന്ന് നിങ്ങൾക്ക് എന്തിനാണ് നൽകിയതെന്ന് ദവാചെക്കിന് പറയാൻ കഴിയില്ല. ദയവായി ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ ചോദിക്കുക.';
    case 'mr':
      return 'तुमच्या डॉक्टरांनी हे औषध तुम्हाला विशेषतः का दिले हे दवाचेक सांगू शकत नाही. कृपया तुमच्या डॉक्टर किंवा फार्मासिस्टना विचारा.';
    case 'bn':
      return 'আপনার ডাক্তার কেন এই ওষুধটি আপনাকে দিয়েছেন তা দাওয়াচেক বলতে পারে না। অনুগ্রহ করে আপনার ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞাসা করুন।';
    default:
      return 'DawaCheck cannot determine the individual doctor’s reason from the medicine name alone. Please ask your doctor or pharmacist.';
  }
}

export async function answerMedicineQuestion(params: {
  question: string;
  medicineHint?: string;
  lang: SupportedLang;
}): Promise<AssistantAnswerResult> {
  const { question, medicineHint, lang } = params;

  // 1. Hard medical safety boundary check BEFORE any LLM call
  if (UNSAFE_PATTERNS.some((re) => re.test(question))) {
    const refusal = getSafetyRefusal(lang);
    return {
      mode: 'safety_refusal',
      language: lang,
      medicineName: medicineHint || null,
      answer: refusal,
      whyPrescribedNote: getWhyPrescribedNote(lang),
      sourceName: 'DawaCheck Medical Safety Guardrail',
      sourceUrl: '',
      safetyFlag: true,
      reminderPhrase: refusal,
    };
  }

  // 2. Match medicine from explicit hint or question text
  const curated =
    (medicineHint && lookupTrustedMedicine(medicineHint)) ||
    lookupTrustedMedicine(question);

  let facts: {
    name: string;
    generalUse: string;
    simpleExplanation: string;
    importantInfo: string[];
    sourceName: string;
    sourceUrl: string;
  } | null = null;

  if (curated) {
    const t = curated.translations[lang] ?? curated.translations.en!;
    facts = {
      name: curated.canonicalName,
      generalUse: t.generalUse,
      simpleExplanation: t.simpleExplanation,
      importantInfo: t.importantInfo,
      sourceName: curated.sourceName,
      sourceUrl: curated.sourceUrl,
    };
  } else if (medicineHint && medicineHint.trim().length >= 2) {
    const external = await lookupOfficialDrugReference(medicineHint);
    if (external?.found) {
      facts = {
        name: external.normalizedName,
        generalUse: external.generalUse,
        simpleExplanation: external.simpleExplanation,
        importantInfo: external.importantInfo,
        sourceName: external.sourceName,
        sourceUrl: external.sourceUrl,
      };
    }
  }

  if (!facts) {
    const fallback = getUnknownAnswer(lang);
    return {
      mode: 'unavailable',
      language: lang,
      medicineName: medicineHint || null,
      answer: fallback,
      whyPrescribedNote: getWhyPrescribedNote(lang),
      sourceName: 'DawaCheck Safety Gate',
      sourceUrl: '',
      safetyFlag: false,
      reminderPhrase: fallback,
    };
  }

  // 3. If live SARVAM_API_KEY is available, answer strictly grounded in the trusted facts
  if (isSarvamConfigured()) {
    const langMeta = getLanguageMeta(lang);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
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
          max_tokens: 450,
          messages: [
            {
              role: 'system',
              content:
                `You are DawaCheck, a warm, calm, elderly-friendly medicine education assistant. ` +
                `Respond ONLY in ${langMeta.label} (${langMeta.nativeLabel}). Keep medicine names accurate. ` +
                `Answer strictly from the provided verified facts. ` +
                `Never diagnose, never invent dosages/frequencies/durations, never suggest stopping or changing medicine. ` +
                `Reply in 2–4 short, easy-to-read sentences suitable for spoken playback.`,
            },
            {
              role: 'user',
              content: `Question: ${question}\n\nVerified Reference Facts for ${facts.name}:\n- General use: ${facts.generalUse}\n- Simple explanation: ${facts.simpleExplanation}\n- Important info: ${facts.importantInfo.join(' ')}`,
            },
          ],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) {
          return {
            mode: 'live_sarvam',
            language: lang,
            medicineName: facts.name,
            answer: text,
            whyPrescribedNote: getWhyPrescribedNote(lang),
            sourceName: `${facts.sourceName} (explained via Sarvam ${SARVAM_LLM_MODEL})`,
            sourceUrl: facts.sourceUrl,
            safetyFlag: false,
            reminderPhrase: text,
          };
        }
      }
    } catch {
      // Fall through cleanly to deterministic grounded response
    } finally {
      clearTimeout(timer);
    }
  }

  // 4. Deterministic grounded Demo Mode response in the chosen language
  const wantsSafety = /side effect|careful|warning|safe|avoid|food|stomach|सावधान|भोजन|జాగ్రత్త|భోజనం/i.test(question);
  const groundedText = wantsSafety
    ? `${facts.name}: ${facts.importantInfo.join(' ')}`
    : `${facts.name}: ${facts.generalUse} ${facts.simpleExplanation}`;

  return {
    mode: 'demo_mode',
    language: lang,
    medicineName: facts.name,
    answer: groundedText,
    whyPrescribedNote: getWhyPrescribedNote(lang),
    sourceName: `${facts.sourceName} (Demo Mode — grounded facts)`,
    sourceUrl: facts.sourceUrl,
    safetyFlag: false,
    reminderPhrase: groundedText,
  };
}
