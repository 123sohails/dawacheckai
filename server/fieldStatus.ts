export type FieldStatus = 'extracted' | 'uncertain' | 'confirmed';

export type MedicineFieldKey =
  | 'name'
  | 'strength'
  | 'dosage'
  | 'frequency'
  | 'timing'
  | 'duration'
  | 'instructions';

export const MEDICINE_FIELD_KEYS: MedicineFieldKey[] = [
  'name',
  'strength',
  'dosage',
  'frequency',
  'timing',
  'duration',
  'instructions',
];

export type MedicineFieldStatuses = Record<MedicineFieldKey, FieldStatus>;

export type MedicineOriginalSnapshot = Record<MedicineFieldKey, string>;

export function buildOriginalSnapshot(input: {
  name?: string;
  strength?: string;
  dosage?: string;
  frequency?: string;
  timing?: string;
  duration?: string;
  instructions?: string;
}): MedicineOriginalSnapshot {
  return {
    name: String(input.name ?? '').trim(),
    strength: String(input.strength ?? '').trim(),
    dosage: String(input.dosage ?? '').trim(),
    frequency: String(input.frequency ?? '').trim(),
    timing: String(input.timing ?? '').trim(),
    duration: String(input.duration ?? '').trim(),
    instructions: String(input.instructions ?? '').trim(),
  };
}

export function computeInitialFieldStatuses(
  snapshot: MedicineOriginalSnapshot,
  needsReview: boolean,
  isVerified: boolean,
): MedicineFieldStatuses {
  if (isVerified) {
    return {
      name: 'confirmed',
      strength: 'confirmed',
      dosage: 'confirmed',
      frequency: 'confirmed',
      timing: 'confirmed',
      duration: 'confirmed',
      instructions: 'confirmed',
    };
  }

  const uncertainName =
    !snapshot.name || /unreadable|manual|enter medicine|unnamed/i.test(snapshot.name);

  return {
    name: uncertainName ? 'uncertain' : 'extracted',
    strength: !snapshot.strength || needsReview && !snapshot.strength ? 'uncertain' : 'extracted',
    dosage: !snapshot.dosage ? 'uncertain' : needsReview ? 'uncertain' : 'extracted',
    frequency: !snapshot.frequency ? 'uncertain' : needsReview ? 'uncertain' : 'extracted',
    timing: !snapshot.timing ? 'uncertain' : 'extracted',
    duration: !snapshot.duration ? 'uncertain' : 'extracted',
    instructions: !snapshot.instructions ? 'uncertain' : 'extracted',
  };
}

export function computeUpdatedFieldStatuses(params: {
  previous: MedicineFieldStatuses;
  original: MedicineOriginalSnapshot;
  updated: MedicineOriginalSnapshot;
}): MedicineFieldStatuses {
  const next: Partial<MedicineFieldStatuses> = {};
  for (const key of MEDICINE_FIELD_KEYS) {
    const val = params.updated[key];
    const orig = params.original[key];
    const prevStatus = params.previous[key] || 'extracted';
    if (!val && (key === 'name' || key === 'dosage' || key === 'frequency' || key === 'strength')) {
      next[key] = 'uncertain';
    } else if (val !== orig) {
      next[key] = 'confirmed';
    } else if (prevStatus === 'confirmed') {
      next[key] = 'confirmed';
    } else if (!val) {
      next[key] = 'uncertain';
    } else {
      next[key] = prevStatus;
    }
  }
  return next as MedicineFieldStatuses;
}

export function safeParseJsonObject<T extends Record<string, unknown>>(
  raw: unknown,
  fallback: T,
): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as T;
    }
  } catch {
    // Fall back safely
  }
  return fallback;
}
