import { type FormEvent, useEffect, useState } from 'react';
import { AlertCircle, ExternalLink, Mic, Search, ShieldCheck, Square, Volume2 } from 'lucide-react';
import { api } from '../api';
import { getStrings } from '../i18n';
import type { MedicineInfoResponse, MedicineItem, ReferenceLookupResponse, SupportedLang } from '../types';

interface MedicinesPageProps {
  medicines: MedicineItem[];
  language: SupportedLang;
  playingId: string | null;
  onSpeakText: (id: string, text: string) => void;
  onStopAudio: () => void;
  onGoToVerify: (rxId: string) => void;
  onAskMedicine?: (medicineName: string) => void;
}

function isSafeHttpsUrl(url: string | undefined): url is string {
  return typeof url === 'string' && url.startsWith('https://');
}

export function MedicinesPage({
  medicines,
  language,
  playingId,
  onSpeakText,
  onStopAudio,
  onGoToVerify,
  onAskMedicine,
}: MedicinesPageProps) {
  const t = getStrings(language);
  const [selectedId, setSelectedId] = useState<string | null>(medicines[0]?.id ?? null);
  const [infoData, setInfoData] = useState<MedicineInfoResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<ReferenceLookupResponse | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  async function runLookup(nameToSearch: string) {
    const cleaned = nameToSearch.trim();
    if (cleaned.length < 2) {
      setLookupError('Please enter at least 2 characters for a medicine name.');
      return;
    }
    setLookupError(null);
    setLookupLoading(true);
    try {
      const res = await api.lookupReference(cleaned, language);
      setLookupResult(res);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Unable to look up that medicine.');
    } finally {
      setLookupLoading(false);
    }
  }

  function handleLookupSubmit(e: FormEvent) {
    e.preventDefault();
    runLookup(lookupQuery);
  }

  useEffect(() => {
    if (!selectedId && medicines[0]) {
      setSelectedId(medicines[0].id);
    }
  }, [medicines, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getMedicineInfo(selectedId, language)
      .then((res) => {
        if (!cancelled) setInfoData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load medicine details.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, language]);

  if (medicines.length === 0) {
    return (
      <div className="rounded-2xl border border-[#D6DFD2] bg-white p-10 text-center">
        <p className="text-[17px] text-[#506357]">
          No medicines loaded yet. Upload a prescription first to read plain-language medicine guides.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-[clamp(1.8rem,3vw,2.3rem)] font-semibold text-[#25352C]">
          Understand your medicines
        </h2>
        <p className="mt-2 max-w-[68ch] text-[17px] text-[#506357]">
          Clear, everyday explanations sourced from trusted medical references (curated library +
          live openFDA & NIH RxNorm lookup), kept strictly separate from your doctor’s written instructions.
        </p>
      </div>

      {/* Live public drug reference search (no API key required) */}
      <section className="rounded-2xl border border-[#D6DFD2] bg-white p-5 sm:p-6">
        <form onSubmit={handleLookupSubmit} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#506357]"
              aria-hidden="true"
            />
            <label htmlFor="drug-lookup-input" className="sr-only">
              Search any medicine in openFDA and NIH RxNorm
            </label>
            <input
              id="drug-lookup-input"
              type="text"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Look up any medicine name (e.g. Omeprazole, Losartan, Acetaminophen)"
              className="min-h-[50px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/45 pl-12 pr-4 text-[16px] text-[#25352C]"
            />
          </div>
          <button
            type="submit"
            disabled={lookupLoading}
            className="min-h-[50px] rounded-xl bg-[#315C45] px-6 py-2.5 text-[16px] font-semibold text-white hover:bg-[#264836] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {lookupLoading ? 'Searching...' : 'Look up'}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[14px] text-[#506357]">
          <span>Try:</span>
          {['Omeprazole', 'Losartan', 'Levothyroxine', 'Acetaminophen'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setLookupQuery(sample);
                runLookup(sample);
              }}
              className="font-semibold text-[#315C45] hover:underline cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>

        {lookupError && (
          <p className="mt-3 rounded-xl bg-[#FBEAE8] px-4 py-2.5 text-[14px] text-[#922C2C]">
            {lookupError}
          </p>
        )}

        {lookupResult && (
          <div className="mt-5 space-y-3 border-t border-[#D6DFD2] pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[13px] text-[#506357]">
                  {lookupResult.info.drugClass} · {lookupResult.info.sourceName}
                </p>
                <h3 className="font-display text-2xl font-semibold text-[#25352C]">
                  {lookupResult.query}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLookupResult(null)}
                className="text-[14px] font-semibold text-[#506357] hover:underline cursor-pointer"
              >
                Close result
              </button>
            </div>
            <p className="text-[16px] leading-[1.6] text-[#25352C]">{lookupResult.info.generalUse}</p>
            <p className="text-[14px] text-[#506357]">{lookupResult.info.sourceNote}</p>
            <ul className="list-disc space-y-1.5 pl-5 text-[15px] text-[#506357]">
              {lookupResult.info.importantInfo.map((n, idx) => (
                <li key={idx}>{n}</li>
              ))}
            </ul>
            {isSafeHttpsUrl(lookupResult.info.sourceUrl) && (
              <a
                href={lookupResult.info.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#315C45] hover:underline"
              >
                <span>Open official reference</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Medicine selector list */}
        <aside className="space-y-2.5 lg:col-span-4">
          {medicines.map((med) => {
            const active = selectedId === med.id;
            return (
              <button
                key={med.id}
                type="button"
                onClick={() => setSelectedId(med.id)}
                className={`w-full rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#315C45] bg-[#315C45] text-white'
                    : 'border-[#D6DFD2] bg-white text-[#25352C] hover:bg-[#E4EDE5]'
                }`}
              >
                <p className="text-[17px] font-semibold">
                  {med.name} <span className={active ? 'text-[#E4EDE5]' : 'text-[#506357]'}>{med.strength}</span>
                </p>
                <p className={`mt-1 text-[14px] ${active ? 'text-[#E4EDE5]' : 'text-[#506357]'}`}>
                  {med.prescriptionStatus === 'verified' ? 'Verified prescription' : 'Needs verification'}
                </p>
              </button>
            );
          })}
        </aside>

        {/* Detailed explanation card */}
        <section className="lg:col-span-8">
          {loading && !infoData && (
            <div className="h-80 animate-pulse rounded-2xl bg-white" />
          )}

          {error && (
            <div className="rounded-2xl bg-[#FBEAE8] px-5 py-4 text-[15px] text-[#922C2C]">
              {error}
            </div>
          )}

          {infoData && (
            <article className="space-y-6 rounded-2xl border border-[#D6DFD2] bg-white p-6 sm:p-8">
              <div className="flex flex-col justify-between gap-4 border-b border-[#D6DFD2] pb-6 sm:flex-row sm:items-start">
                <div>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-[#506357]">
                    <span>{infoData.info.drugClass} · {infoData.info.sourceName}</span>
                    {isSafeHttpsUrl(infoData.info.sourceUrl) && (
                      <a
                        href={infoData.info.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#315C45] hover:underline"
                      >
                        <span>Reference</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </p>
                  <h3 className="mt-1 font-display text-3xl font-semibold text-[#25352C]">
                    {infoData.medicine.name}{' '}
                    <span className="font-normal text-[#506357]">{infoData.medicine.strength}</span>
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {onAskMedicine && (
                    <button
                      type="button"
                      onClick={() => onAskMedicine(infoData.medicine.name)}
                      className="inline-flex min-h-[50px] items-center gap-2 rounded-xl border border-[#D6DFD2] bg-white px-4 py-2.5 text-[15px] font-semibold text-[#315C45] hover:bg-[#E4EDE5] cursor-pointer whitespace-nowrap"
                    >
                      <Mic className="h-4 w-4" aria-hidden="true" />
                      <span>{t.actions.askMedicine}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const speechId = `med-${infoData.medicine.id}`;
                      if (playingId === speechId) {
                        onStopAudio();
                      } else {
                        onSpeakText(
                          speechId,
                          `${infoData.medicine.name} ${infoData.medicine.strength}. ${infoData.info.generalUse} ${infoData.info.simpleExplanation}`,
                        );
                      }
                    }}
                    className="inline-flex min-h-[50px] items-center gap-2 rounded-xl bg-[#E4EDE5] px-5 py-2.5 text-[16px] font-semibold text-[#25352C] hover:bg-[#CFE0D1] cursor-pointer whitespace-nowrap"
                  >
                    {playingId === `med-${infoData.medicine.id}` ? (
                      <>
                        <Square className="h-5 w-5" aria-hidden="true" />
                        <span>{t.actions.stopAudio}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-5 w-5" aria-hidden="true" />
                        <span>{t.actions.listen}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {!infoData.info.available && (
                <div className="flex items-start gap-3 rounded-xl bg-[#FBF0DC] px-5 py-4 text-[#8A520F]">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <p className="text-[15px]">{infoData.info.sourceNote}</p>
                </div>
              )}

              {/* General medical uses */}
              <div>
                <h4 className="text-[15px] font-semibold text-[#315C45]">
                  {t.medicines.generalUseTitle}
                </h4>
                <p className="mt-2 text-[18px] leading-[1.6] text-[#25352C]">
                  {infoData.info.generalUse}
                </p>
              </div>

              {/* Simple elderly-friendly explanation */}
              <div className="rounded-xl bg-[#E4EDE5]/65 p-5">
                <h4 className="text-[15px] font-semibold text-[#25352C]">
                  {t.medicines.simpleTitle}
                </h4>
                <p className="mt-2 text-[17px] leading-[1.65] text-[#25352C]">
                  {infoData.info.simpleExplanation}
                </p>
              </div>

              {/* Important safety reference notes */}
              <div>
                <h4 className="text-[15px] font-semibold text-[#25352C]">
                  {t.medicines.importantTitle}
                </h4>
                <ul className="mt-2.5 list-disc space-y-2 pl-5 text-[16px] leading-[1.6] text-[#506357]">
                  {infoData.info.importantInfo.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>

              {/* Separate prescription-specific instructions */}
              <div className="border-t border-[#D6DFD2] pt-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="font-display text-xl font-semibold text-[#25352C]">
                    {t.medicines.doctorInstructionsTitle}
                  </h4>
                  {infoData.prescriptionStatus !== 'verified' && (
                    <button
                      type="button"
                      onClick={() => onGoToVerify(infoData.medicine.prescriptionId)}
                      className="text-[14px] font-semibold text-[#8A520F] underline cursor-pointer"
                    >
                      Verify prescription to confirm
                    </button>
                  )}
                </div>

                {infoData.prescriptionStatus === 'verified' ? (
                  <div className="mt-3 space-y-1.5 text-[16px] text-[#25352C]">
                    <p>
                      <span className="font-semibold">Dosage:</span> {infoData.medicine.dosage} ·{' '}
                      <span className="font-semibold">Frequency:</span> {infoData.medicine.frequency}
                    </p>
                    <p>
                      <span className="font-semibold">Timing:</span> {infoData.medicine.timing || 'Follow clinic leaflet'} ·{' '}
                      <span className="font-semibold">Duration:</span> {infoData.medicine.duration || 'Confirm with doctor'}
                    </p>
                    {infoData.medicine.instructions && (
                      <p className="text-[#506357]">Written note: {infoData.medicine.instructions}</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-[15px] text-[#506357]">
                    Prescription instructions are waiting for human verification and are not active for reminders yet.
                  </p>
                )}
              </div>

              {/* Explicit separation: why was it prescribed to me? */}
              <div className="rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/65 p-5">
                <h4 className="text-[15px] font-semibold text-[#25352C]">
                  {t.medicines.whyPrescribedTitle}
                </h4>
                <p className="mt-1.5 text-[15px] leading-[1.6] text-[#506357]">
                  {t.medicines.whyPrescribedBody}
                </p>
              </div>

              <div className="flex items-start gap-3 rounded-xl bg-[#F7F1E3] px-5 py-4 text-[14px] text-[#506357]">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#315C45]" aria-hidden="true" />
                <p>{t.medicines.safetyDisclaimer}</p>
              </div>
            </article>
          )}
        </section>
      </div>
    </div>
  );
}
