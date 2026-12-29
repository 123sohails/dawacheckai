import { type ChangeEvent, useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, FileUp, Loader2 } from 'lucide-react';
import { api } from '../api';
import type { PrescriptionRecord, SamplePrescriptionCard, SupportedLang } from '../types';

interface UploadPageProps {
  language: SupportedLang;
  onExtracted: (prescription: PrescriptionRecord) => void;
  onGoToVerify: (prescriptionId: string) => void;
  isDemoMode: boolean;
}

export function UploadPage({ language, onExtracted, onGoToVerify, isDemoMode }: UploadPageProps) {
  const [samples, setSamples] = useState<SamplePrescriptionCard[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [activePrescription, setActivePrescription] = useState<PrescriptionRecord | null>(null);
  const [stage, setStage] = useState<'idle' | 'uploading' | 'extracting' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSamplePrescriptions()
      .then((res) => setSamples(res.samples))
      .catch(() => setSamples([]));
  }, []);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setError(null);
    setWarning(null);
    setActivePrescription(null);
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'application/pdf'].includes(file.type)) {
      setError('Please choose a JPG, PNG, or PDF prescription file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('This file is larger than 10 MB. Please choose a smaller photo or PDF.');
      return;
    }
    if (localPreview) URL.revokeObjectURL(localPreview);
    setSelectedFile(file);
    setLocalPreview(file.type.startsWith('image/') ? URL.createObjectURL(file) : null);
    setStage('idle');
  }

  async function handleUploadAndExtract() {
    if (!selectedFile) return;
    setError(null);
    setWarning(null);
    try {
      setStage('uploading');
      const { prescription } = await api.uploadPrescriptionFile(selectedFile);
      setActivePrescription(prescription);

      setStage('extracting');
      const extracted = await api.extractPrescription(prescription.id, language);
      setActivePrescription(extracted.prescription);
      setWarning(extracted.warning);
      setStage('done');
      onExtracted(extracted.prescription);
    } catch (err) {
      setStage('idle');
      setError(err instanceof Error ? err.message : 'Unable to process this prescription.');
    }
  }

  async function handleSampleSelect(sample: SamplePrescriptionCard) {
    setError(null);
    setWarning(null);
    setSelectedFile(null);
    if (localPreview) {
      URL.revokeObjectURL(localPreview);
      setLocalPreview(null);
    }
    try {
      setStage('uploading');
      const { prescription } = await api.uploadSamplePrescription(sample.id);
      setActivePrescription(prescription);

      setStage('extracting');
      const extracted = await api.extractPrescription(prescription.id, language);
      setActivePrescription(extracted.prescription);
      setWarning(extracted.warning);
      setStage('done');
      onExtracted(extracted.prescription);
    } catch (err) {
      setStage('idle');
      setError(err instanceof Error ? err.message : 'Could not load the sample prescription.');
    }
  }

  const busy = stage === 'uploading' || stage === 'extracting';

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-[clamp(1.8rem,3vw,2.3rem)] font-semibold text-[#25352C]">
          Upload a prescription
        </h2>
        <p className="mt-2 max-w-[65ch] text-[17px] text-[#506357]">
          Take a clear photo (JPG or PNG) or upload a PDF. Every medicine line is extracted for your
          review before any reminder is created.
        </p>
      </div>

      {isDemoMode && (
        <div className="rounded-2xl bg-[#FBF0DC] px-5 py-4 text-[15px] text-[#8A520F]">
          <span className="font-semibold">Demo Mode active:</span> Add <code>SARVAM_API_KEY</code> on
          the server for live Sarvam Document AI OCR. You can test the complete workflow now with
          either synthetic sample prescription below.
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-2xl bg-[#FBEAE8] px-5 py-4 text-[15px] text-[#922C2C]">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Upload drop area */}
        <section className="rounded-2xl border border-[#D6DFD2] bg-white p-6 sm:p-8 lg:col-span-6">
          <h3 className="font-display text-xl font-semibold text-[#25352C]">
            Upload your own file
          </h3>
          <p className="mt-1 text-[15px] text-[#506357]">JPG, PNG, or PDF · Maximum 10 MB</p>

          <label
            htmlFor="rx-file-input"
            className="mt-5 flex min-h-[200px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#315C45]/35 bg-[#F7F1E3]/60 px-6 py-8 text-center transition-colors hover:bg-[#E4EDE5]/60"
          >
            <FileUp className="h-9 w-9 text-[#315C45]" aria-hidden="true" />
            <span className="mt-3 text-[17px] font-semibold text-[#25352C]">
              {selectedFile ? selectedFile.name : 'Choose a prescription photo or PDF'}
            </span>
            <span className="mt-1 text-[14px] text-[#506357]">
              Tap to browse files from your device
            </span>
            <input
              id="rx-file-input"
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              onChange={handleFileChange}
              className="sr-only"
              disabled={busy}
            />
          </label>

          {localPreview && (
            <div className="mt-5 overflow-hidden rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]">
              <img
                src={localPreview}
                alt="Preview of your selected prescription"
                className="max-h-[280px] w-full object-contain"
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleUploadAndExtract}
            disabled={!selectedFile || busy}
            className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#315C45] px-6 py-3 text-[16px] font-semibold text-white transition-colors hover:bg-[#264836] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {busy ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>{stage === 'uploading' ? 'Uploading prescription...' : 'Extracting medicines...'}</span>
              </>
            ) : (
              <span>Upload & Extract Details</span>
            )}
          </button>
        </section>

        {/* Preview / Extracted Results or Sample Gallery */}
        <section className="space-y-5 lg:col-span-6">
          {activePrescription && stage === 'done' ? (
            <div className="rounded-2xl border border-[#D6DFD2] bg-white p-6 sm:p-8">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#315C45]" aria-hidden="true" />
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#25352C]">
                    Extraction complete — ready for verification
                  </h3>
                  <p className="mt-1 text-[14px] text-[#506357]">
                    {activePrescription.extractionNote}
                  </p>
                </div>
              </div>

              {warning && (
                <div className="mt-4 rounded-xl bg-[#FBF0DC] px-4 py-3 text-[14px] text-[#8A520F]">
                  {warning}
                </div>
              )}

              {activePrescription.mimeType.startsWith('image/') ? (
                <div className="mt-5 overflow-hidden rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]">
                  <img
                    src={activePrescription.previewUrl}
                    alt={activePrescription.title}
                    referrerPolicy="no-referrer"
                    className="max-h-[220px] w-full object-contain"
                  />
                </div>
              ) : (
                <div className="mt-5 rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/70 px-4 py-3 text-[14px] text-[#25352C]">
                  PDF uploaded: <span className="font-semibold">{activePrescription.fileName}</span>
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-4 text-[14px] text-[#506357] tabular-nums">
                <span>
                  {activePrescription.medicines.length} medicine{activePrescription.medicines.length === 1 ? '' : 's'} detected
                </span>
                <span>
                  {activePrescription.medicines.filter((m) => m.needsReview || !m.dosage.trim() || !m.frequency.trim()).length} need review
                </span>
              </div>

              <div className="mt-3 divide-y divide-[#D6DFD2] border-y border-[#D6DFD2]">
                {activePrescription.medicines.map((med) => {
                  const uncertainCount = med.fieldStatuses
                    ? Object.values(med.fieldStatuses).filter((s) => s === 'uncertain').length
                    : med.needsReview
                      ? 1
                      : 0;
                  return (
                    <div key={med.id} className="py-3.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-[17px] font-semibold text-[#25352C]">
                          {med.name} {med.strength}
                        </p>
                        {med.needsReview || uncertainCount > 0 ? (
                          <span className="text-[13px] font-semibold text-[#8A520F] whitespace-nowrap tabular-nums">
                            {uncertainCount > 0 ? `${uncertainCount} uncertain` : 'Needs review'}
                          </span>
                        ) : (
                          <span className="text-[13px] font-medium text-[#315C45] whitespace-nowrap">
                            Extracted
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[15px] text-[#506357]">
                        {med.dosage || 'Dosage missing'} · {med.frequency || 'Frequency missing'} ·{' '}
                        {med.timing || 'Timing not specified'}
                      </p>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => onGoToVerify(activePrescription.id)}
                className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#315C45] px-6 py-3 text-[16px] font-semibold text-white hover:bg-[#264836] cursor-pointer"
              >
                <span>Review & Verify Medicines</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#D6DFD2] bg-white p-6 sm:p-8">
              <h3 className="font-display text-xl font-semibold text-[#25352C]">
                Or try a synthetic sample prescription
              </h3>
              <p className="mt-1 text-[15px] text-[#506357]">
                De-identified demo sheets so you can test extraction, flagging, and verification in one click.
              </p>

              <div className="mt-5 space-y-4">
                {samples.map((sample) => (
                  <div
                    key={sample.id}
                    className="flex flex-col gap-4 rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/55 p-4 sm:flex-row sm:items-center"
                  >
                    <img
                      src={sample.previewUrl}
                      alt={sample.title}
                      referrerPolicy="no-referrer"
                      className="h-28 w-22 shrink-0 rounded-lg border border-[#D6DFD2] object-cover bg-white"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[17px] font-semibold text-[#25352C]">{sample.title}</p>
                      <p className="mt-0.5 text-[14px] text-[#506357]">{sample.subtitle}</p>
                      <p className="mt-1 text-[13px] text-[#506357] tabular-nums">
                        {sample.medicineCount} medicines · {sample.dateLabel}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleSampleSelect(sample)}
                        disabled={busy}
                        className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#315C45] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#264836] disabled:opacity-50 cursor-pointer"
                      >
                        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                        <span>Load & Extract Sample</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
