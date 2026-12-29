import crypto from 'node:crypto';
import fs from 'node:fs';
import { getLanguageMeta, lookupTrustedMedicine, buildUnavailableResponse, type SupportedLang } from './medicineReference.ts';
import { SAMPLE_PRESCRIPTIONS, type SampleMedicineSpec } from './sampleData.ts';
import { lookupOfficialDrugReference } from './externalDrugLookup.ts';

const SARVAM_BASE_URL = (process.env.SARVAM_BASE_URL || 'https://api.sarvam.ai').replace(/\/$/, '');
const SARVAM_DOC_MODEL = process.env.SARVAM_DOC_MODEL || 'sarvam-vision-v1';
const SARVAM_LLM_MODEL = process.env.SARVAM_LLM_MODEL || 'sarvam-105b-conversations';
const SARVAM_TTS_MODEL = process.env.SARVAM_TTS_MODEL || 'bulbul:v3';
const SARVAM_STT_MODEL = process.env.SARVAM_STT_MODEL || 'saaras:v4';

export function isSarvamConfigured(): boolean {
  const key = process.env.SARVAM_API_KEY?.trim();
  return Boolean(key && key.length > 8 && !key.startsWith('MY_'));
}

export function getSarvamConfigSummary() {
  const configured = isSarvamConfigured();
  return {
    configured,
    mode: configured ? 'live' : 'demo',
    services: {
      documentAi: { configured, model: SARVAM_DOC_MODEL, endpoint: '/doc-ai/v1/job/parse' },
      llm: { configured, model: SARVAM_LLM_MODEL, endpoint: '/v2/chat/completions' },
      bulbulTts: { configured, model: SARVAM_TTS_MODEL, endpoint: '/text-to-speech' },
      saarasStt: { configured, model: SARVAM_STT_MODEL, endpoint: '/speech-to-text' },
    },
  };
}

function getHeaders(extra: Record<string, string> = {}) {
  return {
    'api-subscription-key': process.env.SARVAM_API_KEY!.trim(),
    ...extra,
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export interface ExtractionResult {
  mode: 'live_sarvam' | 'demo_mode';
  sourceNote: string;
  rawText: string;
  clinicName: string;
  doctorName: string;
  medicines: SampleMedicineSpec[];
  warning?: string;
}

/**
 * Calls Sarvam Document AI async job flow:
 * 1) POST /doc-ai/v1/job/parse (multipart form)
 * 2) Poll GET /doc-ai/v1/job/{job_id}/status
 * 3) Fetch GET /doc-ai/v1/job/{job_id}/results
 * Falls back cleanly to clearly labelled DEMO MODE if SARVAM_API_KEY is missing or unreachable.
 */
export async function extractPrescriptionDocument(params: {
  filePath?: string;
  originalName: string;
  mimeType: string;
  sampleId?: string | null;
  language?: SupportedLang;
}): Promise<ExtractionResult> {
  const langMeta = getLanguageMeta(params.language || 'en');

  // Matched sample prescription in Demo Mode (or when user explicitly chooses a synthetic sample)
  const matchedSample = params.sampleId
    ? SAMPLE_PRESCRIPTIONS.find((s) => s.id === params.sampleId)
    : undefined;

  if (!isSarvamConfigured()) {
    const sample = matchedSample ?? SAMPLE_PRESCRIPTIONS[0];
    if (matchedSample) {
      return {
        mode: 'demo_mode',
        sourceNote: 'DEMO MODE — Synthetic prescription extraction (SARVAM_API_KEY not configured).',
        rawText: sample.rawText,
        clinicName: sample.clinicName,
        doctorName: sample.doctorName,
        medicines: sample.medicines,
      };
    }

    // For a custom uploaded file without Sarvam credentials, never pretend OCR read it accurately:
    // return an honest flagged demo starter so the user can manually enter/verify every detail.
    return {
      mode: 'demo_mode',
      sourceNote:
        'DEMO MODE — No SARVAM_API_KEY configured. Showing an unverified placeholder entry for manual entry instead of guessing your uploaded image.',
      rawText: `Uploaded file: ${params.originalName}. Real OCR requires SARVAM_API_KEY.`,
      clinicName: 'Manual Entry / Unverified Upload',
      doctorName: 'Confirm from original paper',
      medicines: [
        {
          name: 'Enter Medicine Name',
          strength: '',
          dosage: '',
          frequency: '',
          timing: '',
          duration: '',
          instructions: 'Read directly from your prescription paper and fill in every field.',
          needsReview: true,
          reviewReason: 'Real Document AI extraction is unavailable in Demo Mode for custom uploads. Please verify all fields manually.',
          suggestedTimes: [],
          confidence: 0,
        },
      ],
      warning: 'Connect SARVAM_API_KEY on the backend to extract real uploaded prescriptions with Sarvam Document AI.',
    };
  }

  // LIVE Sarvam Document AI pipeline
  try {
    if (!params.filePath || !fs.existsSync(params.filePath)) {
      throw new Error('Uploaded prescription file could not be read from disk.');
    }

    const fileBuffer = fs.readFileSync(params.filePath);
    const formData = new FormData();
    formData.append('file', new Blob([new Uint8Array(fileBuffer)], { type: params.mimeType }), params.originalName);
    formData.append('language', langMeta.bcp47);
    formData.append('output_format', 'md');
    formData.append('model', SARVAM_DOC_MODEL);

    const startRes = await fetchWithTimeout(
      `${SARVAM_BASE_URL}/doc-ai/v1/job/parse`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: formData,
      },
      25000,
    );

    if (!startRes.ok) {
      const detail = await startRes.text().catch(() => '');
      throw new Error(`Sarvam Document AI returned HTTP ${startRes.status}: ${detail.slice(0, 200)}`);
    }

    const startJson = (await startRes.json()) as { job_id?: string; id?: string };
    const jobId = startJson.job_id || startJson.id;
    if (!jobId) {
      throw new Error('Sarvam Document AI response did not include a job_id.');
    }

    let status = 'queued';
    for (let attempt = 0; attempt < 20; attempt++) {
      await new Promise((r) => setTimeout(r, 1500));
      const statusRes = await fetchWithTimeout(
        `${SARVAM_BASE_URL}/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`,
        { headers: getHeaders() },
        10000,
      );
      if (!statusRes.ok) continue;
      const statusJson = (await statusRes.json()) as { status?: string; state?: string };
      status = (statusJson.status || statusJson.state || '').toLowerCase();
      if (['completed', 'done', 'succeeded', 'failed', 'error'].includes(status)) {
        break;
      }
    }

    if (status === 'failed' || status === 'error') {
      return {
        mode: 'live_sarvam',
        sourceNote: `Sarvam Document AI (${SARVAM_DOC_MODEL}) could not read this image. DawaCheck will not guess medicine names or doses.`,
        rawText: '',
        clinicName: 'Unreadable prescription',
        doctorName: 'Confirm from original paper',
        medicines: [
          {
            name: 'Unreadable — enter manually',
            strength: '',
            dosage: '',
            frequency: '',
            timing: '',
            duration: '',
            instructions: 'The uploaded image could not be read reliably. Please retake a brighter, clearer photo or enter medicines manually.',
            needsReview: true,
            reviewReason: 'Document AI reported parsing failure — please enter directly from the paper prescription.',
            suggestedTimes: [],
            confidence: 0,
          },
        ],
        warning: 'Could not read prescription text from this image. Please upload a clearer photo or enter details manually.',
      };
    }
    if (!['completed', 'done', 'succeeded'].includes(status)) {
      throw new Error('Sarvam Document AI job timed out. Please retry with a clearer photo.');
    }

    const resultsRes = await fetchWithTimeout(
      `${SARVAM_BASE_URL}/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`,
      { headers: getHeaders() },
      15000,
    );
    if (!resultsRes.ok) {
      throw new Error(`Could not fetch Document AI results (HTTP ${resultsRes.status}).`);
    }

    const resultsJson = (await resultsRes.json()) as Record<string, unknown>;
    const rawText = extractTextFromDocAiResults(resultsJson);

    if (!rawText || rawText.trim().length < 5) {
      return {
        mode: 'live_sarvam',
        sourceNote: `Sarvam Document AI (${SARVAM_DOC_MODEL}) found no readable prescription text. DawaCheck will not guess medicine names or doses.`,
        rawText: '',
        clinicName: 'Unreadable prescription',
        doctorName: 'Confirm from original paper',
        medicines: [
          {
            name: 'Unreadable — enter manually',
            strength: '',
            dosage: '',
            frequency: '',
            timing: '',
            duration: '',
            instructions: 'The uploaded image did not contain readable text. Please retake a brighter, clearer photo or enter medicines manually.',
            needsReview: true,
            reviewReason: 'No readable text detected by Document AI — please enter directly from the paper prescription.',
            suggestedTimes: [],
            confidence: 0,
          },
        ],
        warning: 'Could not read prescription text from this image. Please upload a clearer photo.',
      };
    }

    const structured = await structurePrescriptionTextWithLlm(rawText);
    return {
      mode: 'live_sarvam',
      sourceNote: `Extracted via Sarvam Document AI (${SARVAM_DOC_MODEL}) + ${SARVAM_LLM_MODEL}. Please verify every line before creating reminders.`,
      rawText,
      clinicName: structured.clinicName,
      doctorName: structured.doctorName,
      medicines: structured.medicines,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected Document AI error.';
    if (matchedSample) {
      return {
        mode: 'demo_mode',
        sourceNote: 'DEMO MODE fallback — Sarvam API was unreachable; loaded synthetic sample data.',
        rawText: matchedSample.rawText,
        clinicName: matchedSample.clinicName,
        doctorName: matchedSample.doctorName,
        medicines: matchedSample.medicines,
        warning: message,
      };
    }
    if (/HTTP 400|HTTP 422|parsing failed/i.test(message)) {
      return {
        mode: 'live_sarvam',
        sourceNote: `Sarvam Document AI could not process this file (${message.slice(0, 120)}). DawaCheck will not guess medicine names or doses.`,
        rawText: '',
        clinicName: 'Unreadable prescription',
        doctorName: 'Confirm from original paper',
        medicines: [
          {
            name: 'Unreadable — enter manually',
            strength: '',
            dosage: '',
            frequency: '',
            timing: '',
            duration: '',
            instructions: 'The uploaded file could not be read. Please upload a clear JPG, PNG, or PDF photo, or enter details manually.',
            needsReview: true,
            reviewReason: 'Document AI could not read this file — please enter directly from the paper prescription.',
            suggestedTimes: [],
            confidence: 0,
          },
        ],
        warning: 'Could not read this file. Please try a clearer photo or enter medicines manually.',
      };
    }
    throw new Error(message);
  }
}

function extractTextFromDocAiResults(resultsJson: Record<string, unknown>): string {
  if (typeof resultsJson.markdown === 'string' && resultsJson.markdown.trim()) {
    return resultsJson.markdown.trim();
  }
  if (typeof resultsJson.text === 'string' && resultsJson.text.trim()) {
    return resultsJson.text.trim();
  }
  if (typeof resultsJson.content === 'string' && resultsJson.content.trim()) {
    return resultsJson.content.trim();
  }

  const lines: string[] = [];
  const documents = Array.isArray(resultsJson.documents) ? resultsJson.documents : [];
  for (const doc of documents) {
    const pages = Array.isArray((doc as Record<string, unknown>)?.pages)
      ? ((doc as Record<string, unknown>).pages as Array<Record<string, unknown>>)
      : [];
    for (const page of pages) {
      const blocks = Array.isArray(page?.blocks)
        ? (page.blocks as Array<Record<string, unknown>>)
        : [];
      for (const block of blocks) {
        const tag = String(block?.layout_tag || block?.block_type || block?.type || '').toLowerCase();
        // Skip verbose vision descriptions of logos/photos so actual prescription text stays intact
        if (tag === 'image' || tag === 'figure' || tag === 'logo') continue;
        const text = typeof block?.text === 'string' ? block.text.trim() : '';
        if (text) lines.push(text);
      }
    }
  }
  return lines.join('\n').trim();
}

async function structurePrescriptionTextWithLlm(rawText: string): Promise<{
  clinicName: string;
  doctorName: string;
  medicines: SampleMedicineSpec[];
}> {
  const prompt = `You extract prescription lines into strict JSON ONLY.
Safety rules:
- NEVER invent missing strength, dosage, frequency, timing, or duration. Use "" if not explicitly written.
- Set needsReview: true whenever dosage, frequency, timing, or handwriting is missing or ambiguous, with a short reviewReason.
- Output JSON schema:
{"clinicName": string, "doctorName": string, "medicines": [{"name": string, "strength": string, "dosage": string, "frequency": string, "timing": string, "duration": string, "instructions": string, "needsReview": boolean, "reviewReason": string, "suggestedTimes": string[], "confidence": number}]}

Prescription text:
${rawText.slice(0, 4000)}`;

  const res = await fetchWithTimeout(
    `${SARVAM_BASE_URL}/v2/chat/completions`,
    {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        model: SARVAM_LLM_MODEL,
        temperature: 0.1,
        max_tokens: 1400,
        messages: [
          { role: 'system', content: 'You are a careful medical prescription parser. Return only valid JSON without markdown fences.' },
          { role: 'user', content: prompt },
        ],
      }),
    },
    20000,
  );

  if (!res.ok) {
    throw new Error(`Sarvam LLM structuring failed with HTTP ${res.status}.`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim() || '{}';
  const cleaned = content.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
  const parsed = JSON.parse(cleaned) as {
    clinicName?: string;
    doctorName?: string;
    medicines?: Partial<SampleMedicineSpec>[];
  };

  const medicines: SampleMedicineSpec[] = (parsed.medicines || []).map((m) => {
    const dosage = (m.dosage || '').trim();
    const frequency = (m.frequency || '').trim();
    const missing = !dosage || !frequency;
    return {
      name: (m.name || 'Unnamed medicine').trim(),
      strength: (m.strength || '').trim(),
      dosage,
      frequency,
      timing: (m.timing || '').trim(),
      duration: (m.duration || '').trim(),
      instructions: (m.instructions || '').trim(),
      needsReview: Boolean(m.needsReview || missing),
      reviewReason: m.reviewReason || (missing ? 'Missing dosage or frequency — please confirm from the prescription.' : ''),
      suggestedTimes: Array.isArray(m.suggestedTimes) ? m.suggestedTimes.slice(0, 4).map(String) : [],
      confidence: typeof m.confidence === 'number' ? m.confidence : 0.75,
    };
  });

  return {
    clinicName: (parsed.clinicName || 'Clinic name not detected').trim(),
    doctorName: (parsed.doctorName || 'Doctor name not detected').trim(),
    medicines:
      medicines.length > 0
        ? medicines
        : [
            {
              name: 'Manual verification needed',
              strength: '',
              dosage: '',
              frequency: '',
              timing: '',
              duration: '',
              instructions: rawText.slice(0, 240),
              needsReview: true,
              reviewReason: 'Could not cleanly separate medicine lines. Please enter details manually.',
              suggestedTimes: [],
              confidence: 0.2,
            },
          ],
  };
}

export async function generateMedicineExplanation(medicineName: string, lang: SupportedLang) {
  const ref = lookupTrustedMedicine(medicineName);
  if (!ref) {
    // Try live public openFDA + NIH RxNorm drug reference (no API key needed)
    const external = await lookupOfficialDrugReference(medicineName);
    if (external && external.found) {
      if (isSarvamConfigured() && lang !== 'en') {
        try {
          const langMeta = getLanguageMeta(lang);
          const llmRes = await fetchWithTimeout(
            `${SARVAM_BASE_URL}/v2/chat/completions`,
            {
              method: 'POST',
              headers: getHeaders({ 'Content-Type': 'application/json' }),
              body: JSON.stringify({
                model: SARVAM_LLM_MODEL,
                temperature: 0.2,
                max_tokens: 700,
                messages: [
                  {
                    role: 'system',
                    content:
                      'Translate and simplify the provided official openFDA drug label facts for an elderly patient. Never invent medical uses, diagnoses, or change doses. Return strict JSON only.',
                  },
                  {
                    role: 'user',
                    content: `Language: ${langMeta.label} (${langMeta.nativeLabel})
Drug: ${external.normalizedName}
General use: ${external.generalUse}
Warnings: ${external.importantInfo.join(' | ')}
Return JSON: {"generalUse": string, "simpleExplanation": string, "importantInfo": string[], "reminderPhrase": string}`,
                  },
                ],
              }),
            },
            15000,
          );
          if (llmRes.ok) {
            const data = (await llmRes.json()) as { choices?: Array<{ message?: { content?: string } }> };
            const raw = (data.choices?.[0]?.message?.content || '').replace(/^```json\s*/i, '').replace(/```$/, '').trim();
            const parsed = JSON.parse(raw) as {
              generalUse?: string;
              simpleExplanation?: string;
              importantInfo?: string[];
              reminderPhrase?: string;
            };
            return {
              mode: 'live_openfda_sarvam',
              available: true,
              drugClass: external.drugClass,
              sourceName: `${external.sourceName} (simplified via Sarvam ${SARVAM_LLM_MODEL})`,
              sourceUrl: external.sourceUrl,
              sourceNote: 'Official FDA label summary translated for understanding — not a personal diagnosis.',
              rxcui: external.rxcui,
              generalUse: parsed.generalUse || external.generalUse,
              simpleExplanation: parsed.simpleExplanation || external.simpleExplanation,
              importantInfo:
                Array.isArray(parsed.importantInfo) && parsed.importantInfo.length
                  ? parsed.importantInfo
                  : external.importantInfo,
              reminderPhrase:
                parsed.reminderPhrase || `It is time to take ${external.normalizedName} as prescribed by your doctor.`,
            };
          }
        } catch {
          // Fall through cleanly to direct openFDA English summary
        }
      }

      return {
        mode: 'live_openfda',
        available: true,
        drugClass: external.drugClass,
        sourceName: external.sourceName,
        sourceUrl: external.sourceUrl,
        sourceNote:
          lang === 'en'
            ? 'Live public reference fetched from openFDA & NIH RxNorm — not a personal diagnosis.'
            : 'Live openFDA reference shown in English (connect SARVAM_API_KEY to translate into your selected language).',
        rxcui: external.rxcui,
        generalUse: external.generalUse,
        simpleExplanation: external.simpleExplanation,
        importantInfo: external.importantInfo,
        reminderPhrase: `It is time to take ${external.normalizedName}, as prescribed by your doctor.`,
      };
    }

    return {
      mode: isSarvamConfigured() ? 'safety_unavailable' : 'demo_mode',
      ...buildUnavailableResponse(medicineName, lang),
    };
  }

  const baseTranslation = ref.translations[lang] ?? ref.translations.en!;
  if (!isSarvamConfigured() || ref.translations[lang]) {
    // Use curated trusted reference text directly when Demo Mode or exact translation exists
    if (!isSarvamConfigured()) {
      return {
        mode: 'demo_mode',
        available: true,
        drugClass: ref.drugClass,
        sourceName: ref.sourceName,
        sourceUrl: ref.sourceUrl,
        sourceNote: `${ref.sourceNote} (DEMO MODE — verified synthetic reference library)`,
        ...baseTranslation,
      };
    }
  }

  // Live Sarvam LLM rewrite/translation grounded strictly in the trusted reference facts
  try {
    const langMeta = getLanguageMeta(lang);
    const res = await fetchWithTimeout(
      `${SARVAM_BASE_URL}/v2/chat/completions`,
      {
        method: 'POST',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          model: SARVAM_LLM_MODEL,
          temperature: 0.2,
          max_tokens: 700,
          messages: [
            {
              role: 'system',
              content:
                'You explain medicines warmly and simply for elderly patients. Only use the reference facts provided. Never invent uses, diagnose, or suggest stopping/changing medication. Respond in valid JSON only.',
            },
            {
              role: 'user',
              content: `Translate and simplify the following trusted reference facts for ${medicineName} into ${langMeta.label} (${langMeta.nativeLabel}).
Facts:
- General use: ${ref.translations.en!.generalUse}
- Simple explanation: ${ref.translations.en!.simpleExplanation}
- Important info: ${ref.translations.en!.importantInfo.join(' | ')}

Return JSON: {"generalUse": string, "simpleExplanation": string, "importantInfo": string[], "reminderPhrase": string}`,
            },
          ],
        }),
      },
      15000,
    );

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const raw = (data.choices?.[0]?.message?.content || '').replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    const parsed = JSON.parse(raw) as {
      generalUse: string;
      simpleExplanation: string;
      importantInfo: string[];
      reminderPhrase: string;
    };

    return {
      mode: 'live_sarvam',
      available: true,
      drugClass: ref.drugClass,
      sourceName: `${ref.sourceName} (simplified via Sarvam ${SARVAM_LLM_MODEL})`,
      sourceUrl: ref.sourceUrl,
      sourceNote: ref.sourceNote,
      generalUse: parsed.generalUse || baseTranslation.generalUse,
      simpleExplanation: parsed.simpleExplanation || baseTranslation.simpleExplanation,
      importantInfo: Array.isArray(parsed.importantInfo) && parsed.importantInfo.length ? parsed.importantInfo : baseTranslation.importantInfo,
      reminderPhrase: parsed.reminderPhrase || baseTranslation.reminderPhrase,
    };
  } catch {
    return {
      mode: 'demo_mode',
      available: true,
      drugClass: ref.drugClass,
      sourceName: ref.sourceName,
      sourceUrl: ref.sourceUrl,
      sourceNote: `${ref.sourceNote} (Showing trusted reference fallback because live Sarvam LLM was unavailable.)`,
      ...baseTranslation,
    };
  }
}

const TTS_CACHE_MAX = 40;
const TTS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const ttsAudioCache = new Map<
  string,
  { audioBase64: string; mimeType: string; model: string; languageCode: string; createdAt: number }
>();

function getTtsCacheKey(text: string, bcp47: string, speaker: string, model: string): string {
  return crypto.createHash('sha256').update(`${model}|${speaker}|${bcp47}|${text.slice(0, 2400)}`).digest('hex');
}

export async function generateVoiceReminder(text: string, lang: SupportedLang) {
  const langMeta = getLanguageMeta(lang);

  if (!isSarvamConfigured()) {
    return {
      mode: 'demo_browser_tts' as const,
      model: 'browser-speech-synthesis',
      languageCode: langMeta.bcp47,
      text,
      audioBase64: null,
      mimeType: null,
      cached: false,
      note: 'DEMO MODE — Add SARVAM_API_KEY for Sarvam Bulbul neural voice audio. Playing via browser speech preview.',
    };
  }

  const cacheKey = getTtsCacheKey(text, langMeta.bcp47, langMeta.speaker, SARVAM_TTS_MODEL);
  const hit = ttsAudioCache.get(cacheKey);
  if (hit && Date.now() - hit.createdAt < TTS_CACHE_TTL_MS) {
    // Refresh insertion order for simple LRU eviction
    ttsAudioCache.delete(cacheKey);
    ttsAudioCache.set(cacheKey, hit);
    return {
      mode: 'live_sarvam' as const,
      model: hit.model,
      languageCode: hit.languageCode,
      text,
      audioBase64: hit.audioBase64,
      mimeType: hit.mimeType,
      cached: true,
      note: `Played instantly from cache (${hit.model})`,
    };
  }

  try {
    const res = await fetchWithTimeout(
      `${SARVAM_BASE_URL}/text-to-speech`,
      {
        method: 'POST',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          text: text.slice(0, 2400),
          target_language_code: langMeta.bcp47,
          speaker: langMeta.speaker,
          model: SARVAM_TTS_MODEL,
        }),
      },
      20000,
    );

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Sarvam Bulbul TTS HTTP ${res.status}: ${detail.slice(0, 160)}`);
    }

    const data = (await res.json()) as { audios?: string[] };
    const audioBase64 = data.audios?.[0];
    if (!audioBase64) {
      throw new Error('Sarvam Bulbul response did not contain audio data.');
    }

    if (ttsAudioCache.size >= TTS_CACHE_MAX) {
      const oldestKey = ttsAudioCache.keys().next().value;
      if (oldestKey) ttsAudioCache.delete(oldestKey);
    }
    ttsAudioCache.set(cacheKey, {
      audioBase64,
      mimeType: 'audio/wav',
      model: SARVAM_TTS_MODEL,
      languageCode: langMeta.bcp47,
      createdAt: Date.now(),
    });

    return {
      mode: 'live_sarvam' as const,
      model: SARVAM_TTS_MODEL,
      languageCode: langMeta.bcp47,
      text,
      audioBase64,
      mimeType: 'audio/wav',
      cached: false,
      note: `Generated live with Sarvam Bulbul (${SARVAM_TTS_MODEL})`,
    };
  } catch (err) {
    return {
      mode: 'demo_browser_tts' as const,
      model: 'browser-speech-synthesis',
      languageCode: langMeta.bcp47,
      text,
      audioBase64: null,
      mimeType: null,
      cached: false,
      note: `Bulbul TTS unavailable (${err instanceof Error ? err.message : 'network error'}). Using browser speech fallback.`,
    };
  }
}

export async function transcribeAudioCommand(fileBuffer: Buffer, fileName: string, mimeType: string, lang: SupportedLang) {
  const langMeta = getLanguageMeta(lang);

  if (!isSarvamConfigured()) {
    return {
      mode: 'demo_mode' as const,
      transcript: '',
      note: 'DEMO MODE — Connect SARVAM_API_KEY to enable Sarvam Saaras voice transcription. You can still tap Taken or Not Taken below.',
    };
  }

  try {
    const formData = new FormData();
    formData.append('file', new Blob([new Uint8Array(fileBuffer)], { type: mimeType }), fileName);
    formData.append('model', SARVAM_STT_MODEL);
    formData.append('mode', 'transcribe');
    formData.append('language_code', langMeta.bcp47);

    const res = await fetchWithTimeout(
      `${SARVAM_BASE_URL}/speech-to-text`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: formData,
      },
      20000,
    );

    if (!res.ok) {
      throw new Error(`Sarvam Saaras STT returned HTTP ${res.status}.`);
    }

    const data = (await res.json()) as { transcript?: string };
    return {
      mode: 'live_sarvam' as const,
      transcript: (data.transcript || '').trim(),
      note: `Transcribed with Sarvam Saaras (${SARVAM_STT_MODEL}).`,
    };
  } catch (err) {
    return {
      mode: 'demo_mode' as const,
      transcript: '',
      note: `Saaras transcription failed (${err instanceof Error ? err.message : 'error'}). Please use the confirmation buttons.`,
    };
  }
}
