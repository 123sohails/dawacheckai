import { useEffect, useState } from 'react';
import { AlertTriangle, BellPlus, CheckCircle2, Save, Trash2 } from 'lucide-react';
import { api } from '../api';
import type { MedicineItem, PrescriptionRecord } from '../types';

interface VerifyPageProps {
  prescriptions: PrescriptionRecord[];
  selectedPrescriptionId: string | null;
  onSelectPrescription: (id: string) => void;
  onRefresh: () => Promise<void>;
  onGoToReminders: () => void;
  onGoToUpload: () => void;
  onToast: (message: string) => void;
}

interface EditableDraft {
  name: string;
  strength: string;
  dosage: string;
  frequency: string;
  timing: string;
  duration: string;
  instructions: string;
  suggestedTimesText: string;
}

function toDraft(med: MedicineItem): EditableDraft {
  return {
    name: med.name,
    strength: med.strength,
    dosage: med.dosage,
    frequency: med.frequency,
    timing: med.timing,
    duration: med.duration,
    instructions: med.instructions,
    suggestedTimesText: med.suggestedTimes.join(', '),
  };
}

export function VerifyPage({
  prescriptions,
  selectedPrescriptionId,
  onSelectPrescription,
  onRefresh,
  onGoToReminders,
  onGoToUpload,
  onToast,
}: VerifyPageProps) {
  const activeRx =
    prescriptions.find((p) => p.id === selectedPrescriptionId) ??
    prescriptions.find((p) => p.status !== 'verified') ??
    prescriptions[0] ??
    null;

  const [drafts, setDrafts] = useState<Record<string, EditableDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [creatingReminders, setCreatingReminders] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeRx) return;
    const next: Record<string, EditableDraft> = {};
    activeRx.medicines.forEach((m) => {
      next[m.id] = toDraft(m);
    });
    setDrafts(next);
    setConfirmed(false);
    setError(null);
  }, [activeRx?.id, activeRx?.medicines.length]);

  function updateDraftField(medId: string, field: keyof EditableDraft, value: string) {
    setDrafts((prev) => ({
      ...prev,
      [medId]: { ...prev[medId], [field]: value },
    }));
  }

  async function handleSaveMedicine(med: MedicineItem) {
    if (!activeRx) return;
    const d = drafts[med.id];
    if (!d) return;
    setError(null);
    setSavingId(med.id);
    try {
      const times = d.suggestedTimesText
        .split(',')
        .map((t) => t.trim())
        .filter((t) => /^\d{2}:\d{2}$/.test(t));

      await api.updateMedicine(activeRx.id, med.id, {
        name: d.name,
        strength: d.strength,
        dosage: d.dosage,
        frequency: d.frequency,
        timing: d.timing,
        duration: d.duration,
        instructions: d.instructions,
        suggestedTimes: times,
      });
      await onRefresh();
      onToast(`Saved changes for ${d.name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save medicine details.');
    } finally {
      setSavingId(null);
    }
  }

  async function handleVerify() {
    if (!activeRx) return;
    setError(null);
    setVerifying(true);
    try {
      // Save any pending edits first
      for (const med of activeRx.medicines) {
        const d = drafts[med.id];
        if (!d) continue;
        const times = d.suggestedTimesText
          .split(',')
          .map((t) => t.trim())
          .filter((t) => /^\d{2}:\d{2}$/.test(t));
        await api.updateMedicine(activeRx.id, med.id, {
          name: d.name,
          strength: d.strength,
          dosage: d.dosage,
          frequency: d.frequency,
          timing: d.timing,
          duration: d.duration,
          instructions: d.instructions,
          suggestedTimes: times,
        });
      }

      await api.verifyPrescription(activeRx.id);
      await onRefresh();
      setConfirmed(false);
      onToast('Prescription verified! You can now create daily reminders.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  }

  async function handleCreateRemindersFromVerified() {
    if (!activeRx || activeRx.status !== 'verified') return;
    setError(null);
    setCreatingReminders(true);
    try {
      let count = 0;
      for (const med of activeRx.medicines) {
        if (med.suggestedTimes.length === 0) continue;
        await api.createReminders({
          medicineId: med.id,
          times: med.suggestedTimes,
          mealContext: med.timing,
        });
        count += med.suggestedTimes.length;
      }
      await onRefresh();
      onToast(
        count > 0
          ? `Added ${count} reminder time${count === 1 ? '' : 's'} from verified instructions.`
          : 'No suggested times yet — add custom reminder times on the Reminders page.',
      );
      onGoToReminders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create reminders.');
    } finally {
      setCreatingReminders(false);
    }
  }

  async function handleDeletePrescription(id: string) {
    setError(null);
    try {
      await api.deletePrescription(id);
      await onRefresh();
      onToast('Prescription removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete prescription.');
    }
  }

  if (prescriptions.length === 0) {
    return (
      <div className="rounded-2xl border border-[#D6DFD2] bg-white p-10 text-center">
        <h2 className="font-display text-2xl font-semibold text-[#25352C]">No prescriptions uploaded yet</h2>
        <p className="mt-2 text-[16px] text-[#506357]">
          Upload a prescription photo or load a synthetic clinic sample to start verification.
        </p>
        <button
          type="button"
          onClick={onGoToUpload}
          className="mt-6 min-h-[50px] rounded-xl bg-[#315C45] px-6 py-3 text-[16px] font-semibold text-white hover:bg-[#264836] cursor-pointer"
        >
          Go to Upload
        </button>
      </div>
    );
  }

  const flaggedCount = activeRx
    ? activeRx.medicines.filter((m) => m.needsReview || !m.dosage.trim() || !m.frequency.trim()).length
    : 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-[clamp(1.8rem,3vw,2.3rem)] font-semibold text-[#25352C]">
          Verify prescription details
        </h2>
        <p className="mt-2 max-w-[68ch] text-[17px] text-[#506357]">
          Check every medicine name, strength, dosage, and frequency against the original paper.
          DawaCheck never guesses missing values.
        </p>
      </div>

      {/* Prescription switcher */}
      <div className="flex flex-wrap gap-2.5">
        {prescriptions.map((rx) => {
          const active = activeRx?.id === rx.id;
          return (
            <button
              key={rx.id}
              type="button"
              onClick={() => onSelectPrescription(rx.id)}
              className={`min-h-[46px] rounded-xl border px-4 py-2 text-[15px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'border-[#315C45] bg-[#315C45] text-white'
                  : 'border-[#D6DFD2] bg-white text-[#25352C] hover:bg-[#E4EDE5]'
              }`}
            >
              <span>{rx.title}</span>
              <span className={`ml-2 text-[13px] font-normal ${active ? 'text-[#E4EDE5]' : 'text-[#506357]'}`}>
                · {rx.status === 'verified' ? 'Verified' : 'Needs check'}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-2xl bg-[#FBEAE8] px-5 py-4 text-[15px] text-[#922C2C]">
          {error}
        </div>
      )}

      {activeRx && (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Original scan preview */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="overflow-hidden rounded-2xl border border-[#D6DFD2] bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#25352C]">
                    {activeRx.clinicName || activeRx.title}
                  </h3>
                  <p className="text-[14px] text-[#506357]">
                    {activeRx.doctorName || 'Doctor not detected'} · {activeRx.isDemo ? 'Synthetic demo' : 'Uploaded file'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePrescription(activeRx.id)}
                  aria-label="Delete prescription"
                  className="rounded-lg p-2 text-[#506357] hover:bg-[#FBEAE8] hover:text-[#922C2C] cursor-pointer"
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              </div>

              {activeRx.mimeType.startsWith('image/') && (
                <div className="mt-4 overflow-hidden rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]">
                  <img
                    src={activeRx.previewUrl}
                    alt={activeRx.title}
                    referrerPolicy="no-referrer"
                    className="max-h-[420px] w-full object-contain"
                  />
                </div>
              )}

              {activeRx.extractionNote && (
                <p className="mt-4 text-[13px] leading-relaxed text-[#506357]">
                  {activeRx.extractionNote}
                </p>
              )}
            </div>
          </aside>

          {/* Editable medicine rows */}
          <section className="space-y-5 lg:col-span-8">
            {activeRx.status === 'verified' ? (
              <div className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-[#E4EDE5] p-6 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#315C45]" aria-hidden="true" />
                  <div>
                    <p className="text-[17px] font-semibold text-[#25352C]">Prescription verified</p>
                    <p className="text-[14px] text-[#506357]">
                      Safe to create spoken reminders from these confirmed instructions.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCreateRemindersFromVerified}
                  disabled={creatingReminders}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#315C45] px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-[#264836] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <BellPlus className="h-5 w-5" aria-hidden="true" />
                  <span>{creatingReminders ? 'Adding...' : 'Create Reminders'}</span>
                </button>
              </div>
            ) : (
              flaggedCount > 0 && (
                <div className="flex items-start gap-3 rounded-2xl bg-[#FBF0DC] px-5 py-4 text-[#8A520F]">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <p className="text-[15px]">
                    <span className="font-semibold">{flaggedCount} medicine item(s) need attention.</span>{' '}
                    Please fill in any missing dosage or frequency before verifying.
                  </p>
                </div>
              )
            )}

            <div className="space-y-5">
              {activeRx.medicines.map((med) => {
                const draft = drafts[med.id] ?? toDraft(med);
                const hasIssue = med.needsReview || !draft.dosage.trim() || !draft.frequency.trim();
                const orig = med.originalExtracted;
                const statuses = med.fieldStatuses;

                const renderStatusBadge = (
                  field: 'name' | 'strength' | 'dosage' | 'frequency' | 'timing' | 'duration',
                  currentVal: string,
                ) => {
                  if (activeRx.status === 'verified') {
                    return <span className="text-[12px] font-semibold text-[#315C45]">User confirmed</span>;
                  }
                  const trimmed = currentVal.trim();
                  const origVal = orig?.[field] ?? '';
                  const isMissingRequired =
                    !trimmed && (field === 'name' || field === 'dosage' || field === 'frequency');
                  const status = isMissingRequired
                    ? 'uncertain'
                    : orig && trimmed !== origVal
                      ? 'confirmed'
                      : statuses?.[field] ?? (trimmed ? 'extracted' : 'uncertain');

                  if (status === 'uncertain') {
                    return <span className="text-[12px] font-semibold text-[#8A520F]">Uncertain</span>;
                  }
                  if (status === 'confirmed') {
                    return <span className="text-[12px] font-semibold text-[#315C45]">User confirmed</span>;
                  }
                  return <span className="text-[12px] font-medium text-[#506357]">Extracted</span>;
                };

                const renderOriginalHint = (
                  field: 'name' | 'strength' | 'dosage' | 'frequency' | 'timing' | 'duration',
                  currentVal: string,
                ) => {
                  if (!orig) return null;
                  const origVal = orig[field] ?? '';
                  if (origVal === currentVal.trim()) return null;
                  return (
                    <span className="mt-1 block text-[12px] text-[#506357]">
                      Original OCR: {origVal ? `“${origVal}”` : '(blank)'}
                    </span>
                  );
                };

                return (
                  <div
                    key={med.id}
                    className={`rounded-2xl border bg-white p-6 ${
                      hasIssue && activeRx.status !== 'verified'
                        ? 'border-[#C9913B]'
                        : 'border-[#D6DFD2]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <h4 className="font-display text-xl font-semibold text-[#25352C]">
                        {draft.name || 'Unnamed medicine'}
                      </h4>
                      {hasIssue && activeRx.status !== 'verified' ? (
                        <span className="text-[14px] font-semibold text-[#8A520F]">
                          Needs review
                        </span>
                      ) : (
                        <span className="text-[14px] font-medium text-[#315C45]">
                          {activeRx.status === 'verified' ? 'Verified' : 'Fields complete'}
                        </span>
                      )}
                    </div>

                    {med.reviewReason && activeRx.status !== 'verified' && (
                      <p className="mt-2 rounded-xl bg-[#FBF0DC] px-4 py-2.5 text-[14px] text-[#8A520F]">
                        {med.reviewReason}
                      </p>
                    )}

                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <label className="block">
                        <span className="flex items-center justify-between gap-2 text-[14px] font-semibold text-[#25352C]">
                          <span>Medicine name</span>
                          {renderStatusBadge('name', draft.name)}
                        </span>
                        <input
                          type="text"
                          value={draft.name}
                          onChange={(e) => updateDraftField(med.id, 'name', e.target.value)}
                          className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px] text-[#25352C]"
                        />
                        {renderOriginalHint('name', draft.name)}
                      </label>
                      <label className="block">
                        <span className="flex items-center justify-between gap-2 text-[14px] font-semibold text-[#25352C]">
                          <span>Strength</span>
                          {renderStatusBadge('strength', draft.strength)}
                        </span>
                        <input
                          type="text"
                          placeholder="e.g. 500 mg"
                          value={draft.strength}
                          onChange={(e) => updateDraftField(med.id, 'strength', e.target.value)}
                          className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px] text-[#25352C]"
                        />
                        {renderOriginalHint('strength', draft.strength)}
                      </label>
                      <label className="block">
                        <span className="flex items-center justify-between gap-2 text-[14px] font-semibold text-[#25352C]">
                          <span>Dosage (required)</span>
                          {renderStatusBadge('dosage', draft.dosage)}
                        </span>
                        <input
                          type="text"
                          placeholder="e.g. 1 tablet"
                          value={draft.dosage}
                          onChange={(e) => updateDraftField(med.id, 'dosage', e.target.value)}
                          className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px] text-[#25352C]"
                        />
                        {renderOriginalHint('dosage', draft.dosage)}
                      </label>
                      <label className="block">
                        <span className="flex items-center justify-between gap-2 text-[14px] font-semibold text-[#25352C]">
                          <span>Frequency (required)</span>
                          {renderStatusBadge('frequency', draft.frequency)}
                        </span>
                        <input
                          type="text"
                          placeholder="e.g. Once daily"
                          value={draft.frequency}
                          onChange={(e) => updateDraftField(med.id, 'frequency', e.target.value)}
                          className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px] text-[#25352C]"
                        />
                        {renderOriginalHint('frequency', draft.frequency)}
                      </label>
                      <label className="block">
                        <span className="flex items-center justify-between gap-2 text-[14px] font-semibold text-[#25352C]">
                          <span>Timing / meal guidance</span>
                          {renderStatusBadge('timing', draft.timing)}
                        </span>
                        <input
                          type="text"
                          placeholder="e.g. After breakfast"
                          value={draft.timing}
                          onChange={(e) => updateDraftField(med.id, 'timing', e.target.value)}
                          className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px] text-[#25352C]"
                        />
                        {renderOriginalHint('timing', draft.timing)}
                      </label>
                      <label className="block">
                        <span className="text-[14px] font-semibold text-[#25352C]">
                          Reminder times (24h HH:MM, comma separated)
                        </span>
                        <input
                          type="text"
                          placeholder="e.g. 08:30, 20:00"
                          value={draft.suggestedTimesText}
                          onChange={(e) => updateDraftField(med.id, 'suggestedTimesText', e.target.value)}
                          className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px] text-[#25352C] tabular-nums"
                        />
                      </label>
                      <label className="block sm:col-span-2">
                        <span className="flex items-center justify-between gap-2 text-[14px] font-semibold text-[#25352C]">
                          <span>Duration</span>
                          {renderStatusBadge('duration', draft.duration)}
                        </span>
                        <input
                          type="text"
                          placeholder="e.g. 30 days (or confirm with doctor)"
                          value={draft.duration}
                          onChange={(e) => updateDraftField(med.id, 'duration', e.target.value)}
                          className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px] text-[#25352C]"
                        />
                        {renderOriginalHint('duration', draft.duration)}
                      </label>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-[13px] text-[#506357]">
                        Original extracted values are preserved whenever you make edits.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleSaveMedicine(med)}
                        disabled={savingId === med.id}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#E4EDE5] px-4 py-2 text-[14px] font-semibold text-[#25352C] hover:bg-[#CFE0D1] cursor-pointer"
                      >
                        <Save className="h-4 w-4" aria-hidden="true" />
                        <span>{savingId === med.id ? 'Saving...' : 'Save changes'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {activeRx.status !== 'verified' && (
              <div className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
                <label className="flex cursor-pointer items-start gap-3.5">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-1 h-5 w-5 rounded border-[#315C45] accent-[#315C45]"
                  />
                  <span className="text-[16px] leading-snug text-[#25352C]">
                    I have checked every medicine name, strength, dosage, and frequency above against
                    the original prescription (or confirmed them with a pharmacist or doctor).
                  </span>
                </label>

                <button
                  type="button"
                  onClick={handleVerify}
                  disabled={!confirmed || verifying}
                  className="mt-5 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[#315C45] px-6 py-3.5 text-[17px] font-semibold text-white transition-colors hover:bg-[#264836] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  <span>{verifying ? 'Verifying...' : 'Confirm & Verify Prescription'}</span>
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
