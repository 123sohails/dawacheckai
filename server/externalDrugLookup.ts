/**
 * Official public trusted medicine lookup using:
 * - NIH RxNorm (https://rxnav.nlm.nih.gov/REST/rxcui.json)
 * - openFDA Drug Label API (https://api.fda.gov/drug/label.json)
 *
 * Strictly uses hardcoded HTTPS hosts (no user-supplied URLs) and strict timeouts.
 * Never invents medical uses or personal diagnoses.
 */

export interface ExternalDrugLabelResult {
  found: boolean;
  queryName: string;
  normalizedName: string;
  rxcui: string | null;
  sourceName: string;
  sourceUrl: string;
  drugClass: string;
  generalUse: string;
  simpleExplanation: string;
  importantInfo: string[];
  fetchedAt: string;
}

const CACHE_TTL_MS = 1000 * 60 * 30;
const lookupCache = new Map<string, { expiresAt: number; data: ExternalDrugLabelResult }>();

function sanitizeDrugName(input: string): string {
  return input
    .replace(/\b(\d+\s*(mg|mcg|g|ml|iu|er|xr|sr|dr|tablet|tablets|capsule|capsules))\b/gi, '')
    .replace(/[^a-zA-Z0-9\s\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

function cleanLabelText(raw: string | undefined, maxLen = 420): string {
  if (!raw) return '';
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLen) return collapsed;
  const cut = collapsed.slice(0, maxLen);
  const lastPeriod = cut.lastIndexOf('.');
  return lastPeriod > 140 ? cut.slice(0, lastPeriod + 1) : `${cut.trim()}…`;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 8000): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupOfficialDrugReference(rawMedicineName: string): Promise<ExternalDrugLabelResult | null> {
  if (process.env.OPENFDA_ENABLED === 'false') return null;

  const cleaned = sanitizeDrugName(rawMedicineName);
  if (cleaned.length < 2) return null;

  const cacheKey = cleaned.toLowerCase();
  const cached = lookupCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  // 1. Optional NIH RxNorm lookup to normalize generic drug name & RxCUI
  let rxcui: string | null = null;
  let normalizedName = cleaned;
  const rxUrl = `https://rxnav.nlm.nih.gov/REST/rxcui.json?name=${encodeURIComponent(cleaned)}&search=1`;
  const rxData = (await fetchJsonWithTimeout(rxUrl, 6000)) as {
    idGroup?: { rxnormId?: string[]; name?: string };
  } | null;
  if (rxData?.idGroup?.rxnormId?.[0]) {
    rxcui = String(rxData.idGroup.rxnormId[0]);
  }
  if (rxData?.idGroup?.name) {
    normalizedName = String(rxData.idGroup.name);
  }

  // 2. openFDA Drug Label API lookup (tries generic_name, then brand_name, then substance_name)
  const searchVariants = [
    `openfda.generic_name:"${cleaned.replace(/"/g, '')}"`,
    `openfda.brand_name:"${cleaned.replace(/"/g, '')}"`,
    `openfda.substance_name:"${cleaned.replace(/"/g, '')}"`,
  ];

  let labelRecord: Record<string, unknown> | null = null;
  let matchedUrl = '';
  for (const expr of searchVariants) {
    const fdaUrl = `https://api.fda.gov/drug/label.json?search=${encodeURIComponent(expr)}&limit=1`;
    const fdaData = (await fetchJsonWithTimeout(fdaUrl, 8000)) as {
      results?: Array<Record<string, unknown>>;
    } | null;
    if (fdaData?.results?.[0]) {
      labelRecord = fdaData.results[0];
      matchedUrl = fdaUrl;
      break;
    }
  }

  if (!labelRecord) {
    return null;
  }

  const pickFirst = (field: string): string => {
    const val = labelRecord?.[field];
    if (Array.isArray(val) && typeof val[0] === 'string') return val[0];
    return '';
  };

  const openfda = (labelRecord.openfda as Record<string, string[] | undefined>) || {};
  const pharmClass =
    openfda.pharm_class_epc?.[0] ||
    openfda.pharm_class_moa?.[0] ||
    'FDA-listed prescription or OTC medicine';

  const genericDisplay = openfda.generic_name?.[0] || normalizedName || cleaned;
  const purposeRaw = pickFirst('purpose');
  const indicationsRaw = pickFirst('indications_and_usage');
  const warningsRaw = pickFirst('warnings') || pickFirst('warnings_and_cautions') || pickFirst('boxed_warning');
  const doNotUseRaw = pickFirst('do_not_use') || pickFirst('contraindications');
  const askDoctorRaw = pickFirst('ask_doctor') || pickFirst('ask_doctor_or_pharmacist');

  const generalUse =
    cleanLabelText(purposeRaw || indicationsRaw, 380) ||
    'Listed in openFDA drug labeling. Please ask your doctor or pharmacist for a summary of how it applies to you.';

  const importantInfo: string[] = [];
  if (doNotUseRaw) importantInfo.push(cleanLabelText(doNotUseRaw, 220));
  if (warningsRaw) importantInfo.push(cleanLabelText(warningsRaw, 240));
  if (askDoctorRaw) importantInfo.push(cleanLabelText(askDoctorRaw, 200));
  importantInfo.push('Always follow your doctor’s written instructions and never stop or adjust doses on your own.');

  const result: ExternalDrugLabelResult = {
    found: true,
    queryName: rawMedicineName,
    normalizedName: genericDisplay,
    rxcui,
    sourceName: rxcui ? `openFDA Drug Label & NIH RxNorm (RxCUI ${rxcui})` : 'openFDA Official Drug Label',
    sourceUrl: matchedUrl,
    drugClass: pharmClass,
    generalUse,
    simpleExplanation: `Official openFDA label summary for ${genericDisplay}. Read alongside your doctor’s prescription — only your doctor knows why it was prescribed for you.`,
    importantInfo: importantInfo.filter(Boolean).slice(0, 4),
    fetchedAt: new Date().toISOString(),
  };

  lookupCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: result });
  return result;
}
