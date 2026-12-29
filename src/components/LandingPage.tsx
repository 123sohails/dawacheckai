import { useState } from 'react';
import { ArrowRight, CheckCircle2, FileText, ShieldCheck, Square, Volume2 } from 'lucide-react';
import { getLandingSampleReminderText, getStrings, LANGUAGE_NATIVE_LABELS } from '../i18n';
import { playSpokenReminder, stopAllVoicePlayback } from '../lib/voice';
import type { LanguageMeta, SupportedLang } from '../types';

interface LandingPageProps {
  onGetStarted: () => void;
  onTrySample: () => void;
  languages: LanguageMeta[];
  selectedLang: SupportedLang;
  onSelectLang: (lang: SupportedLang) => void;
}

const HERO_IMG = '/src/assets/images/hero_elderly_companion_1798209740113.jpg';
const SCAN_IMG = '/src/assets/images/feature_prescription_scan_1798209739688.jpg';
const VOICE_IMG = '/src/assets/images/feature_voice_companion_1798209741622.jpg';

export function LandingPage({
  onGetStarted,
  onTrySample,
  languages,
  selectedLang,
  onSelectLang,
}: LandingPageProps) {
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const t = getStrings(selectedLang);

  async function handleSampleVoice() {
    if (previewPlaying) {
      stopAllVoicePlayback();
      setPreviewPlaying(false);
      return;
    }
    const text = getLandingSampleReminderText(selectedLang);
    setPreviewPlaying(true);
    try {
      await playSpokenReminder(text, selectedLang, () => setPreviewPlaying(false));
    } catch {
      setPreviewPlaying(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F1E3] text-[#25352C]">
      {/* Strict 3-zone top bar */}
      <header className="sticky top-0 z-30 border-b border-[#D6DFD2] bg-[#F7F1E3]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-2xl font-semibold tracking-tight text-[#315C45] whitespace-nowrap shrink-0"
          >
            DawaCheck
          </a>

          <nav className="hidden items-center gap-7 text-[15px] font-medium text-[#506357] md:flex">
            <a href="#how-it-works" className="hover:text-[#25352C] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              How it works
            </a>
            <a href="#features" className="hover:text-[#25352C] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#safety" className="hover:text-[#25352C] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Safety
            </a>
            <a href="#languages" className="hover:text-[#25352C] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Languages
            </a>
          </nav>

          <button
            type="button"
            onClick={onGetStarted}
            className="min-h-[44px] rounded-xl bg-[#315C45] px-5 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#264836] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Get Started
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="mx-auto max-w-[1200px] px-6 py-12 lg:py-20">
          <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-[14px] font-medium text-[#506357]">
                {t.tagline} · English, हिन्दी & తెలుగు
              </p>
              <h1 className="mt-4 font-display text-[clamp(2.35rem,4.4vw,3.75rem)] font-semibold leading-[1.08] tracking-tight text-[#25352C]">
                Understand every medicine. Never miss a dose.
              </h1>
              <p className="mt-5 max-w-[54ch] text-[18px] leading-[1.6] text-[#506357]">
                DawaCheck turns hard-to-read clinic prescriptions into plain explanations, safe
                human-verified schedules, and gentle spoken reminders built for elderly eyes and ears.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="inline-flex min-h-[54px] items-center gap-2.5 rounded-xl bg-[#315C45] px-7 py-3.5 text-[17px] font-semibold text-white transition-colors hover:bg-[#264836] cursor-pointer whitespace-nowrap"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onTrySample}
                  className="inline-flex min-h-[54px] items-center gap-2 rounded-xl border border-[#315C45]/30 bg-white px-6 py-3.5 text-[16px] font-semibold text-[#315C45] transition-colors hover:bg-[#E4EDE5] cursor-pointer whitespace-nowrap"
                >
                  <span>Try Sample Prescription</span>
                </button>
              </div>

              <p className="mt-6 text-[14px] text-[#506357]">
                General reference guidance only · Always verified before reminders are set
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] overflow-hidden rounded-2xl bg-[#E4EDE5]">
                <img
                  src={HERO_IMG}
                  alt="Smiling elderly couple reviewing their morning routine together at a sunlit table"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center lg:h-full"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Quiet value summary row */}
        <section className="border-y border-[#D6DFD2] bg-white">
          <div className="mx-auto grid max-w-[1200px] gap-8 px-6 py-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="font-display text-2xl font-semibold text-[#315C45] tabular-nums">18px+</p>
              <p className="mt-1 text-[15px] text-[#506357]">Large, calm reading sizes and high-contrast buttons</p>
            </div>
            <div>
              <p className="font-display text-2xl font-semibold text-[#315C45]">Verified first</p>
              <p className="mt-1 text-[15px] text-[#506357]">No reminder is ever created from unverified guesses</p>
            </div>
            <div>
              <p className="font-display text-2xl font-semibold text-[#315C45]">Spoken reminders</p>
              <p className="mt-1 text-[15px] text-[#506357]">Clear voice prompts in English, Hindi, and Telugu</p>
            </div>
            <div>
              <p className="font-display text-2xl font-semibold text-[#315C45]">Daily logs</p>
              <p className="mt-1 text-[15px] text-[#506357]">Simple Taken and Not Taken tracking for families</p>
            </div>
          </div>
        </section>

        {/* Features — asymmetric editorial layout */}
        <section id="features" className="mx-auto max-w-[1200px] px-6 py-16 lg:py-24">
          <div className="max-w-2xl">
            <h2 className="font-display text-[clamp(1.9rem,3vw,2.6rem)] font-semibold leading-tight text-[#25352C]">
              Designed around how elders actually take care of their health
            </h2>
            <p className="mt-3 text-[17px] text-[#506357]">
              No confusing menus or medical jargon. Every screen focuses on one clear action at a time.
            </p>
          </div>

          <div className="mt-12 grid gap-8 lg:grid-cols-12">
            <article className="overflow-hidden rounded-2xl border border-[#D6DFD2] bg-white lg:col-span-7">
              <div className="aspect-[16/10] w-full overflow-hidden bg-[#E4EDE5]">
                <img
                  src={SCAN_IMG}
                  alt="Printed prescription paper, eyeglasses, and ceramic weekly pill organizer on a wooden table"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-7">
                <h3 className="font-display text-2xl font-semibold text-[#25352C]">
                  Read prescriptions cleanly, then verify together
                </h3>
                <p className="mt-3 max-w-[58ch] text-[16px] leading-[1.6] text-[#506357]">
                  Upload a photo or PDF of a prescription. DawaCheck extracts each medicine line via
                  Sarvam Document AI, highlights any missing dosage or timing, and asks for human
                  confirmation before setting a single alarm.
                </p>
              </div>
            </article>

            <article className="overflow-hidden rounded-2xl border border-[#D6DFD2] bg-white lg:col-span-5">
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#E4EDE5]">
                <img
                  src={VOICE_IMG}
                  alt="Elderly grandfather smiling while listening to a spoken medication reminder on his phone"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div className="p-7">
                <h3 className="font-display text-2xl font-semibold text-[#25352C]">
                  Gentle spoken reminders in your language
                </h3>
                <p className="mt-3 text-[16px] leading-[1.6] text-[#506357]">
                  Tap Listen to hear what medicine is due and whether to take it with food. Powered
                  by Sarvam Bulbul voice generation with a clear browser voice fallback in demo mode.
                </p>
              </div>
            </article>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="bg-[#E4EDE5]/65 py-16 lg:py-20">
          <div className="mx-auto max-w-[1200px] px-6">
            <h2 className="font-display text-[clamp(1.9rem,3vw,2.5rem)] font-semibold text-[#25352C]">
              How DawaCheck works
            </h2>
            <div className="mt-10 grid gap-8 md:grid-cols-3">
              <div className="rounded-2xl bg-white p-7 border border-[#D6DFD2]">
                <FileText className="h-7 w-7 text-[#315C45]" aria-hidden="true" />
                <h3 className="mt-4 font-display text-xl font-semibold text-[#25352C]">
                  01. Upload & extract
                </h3>
                <p className="mt-2.5 text-[16px] text-[#506357]">
                  Upload a JPG, PNG, or PDF prescription, or open a synthetic clinic sample in one tap.
                </p>
              </div>
              <div className="rounded-2xl bg-white p-7 border border-[#D6DFD2]">
                <CheckCircle2 className="h-7 w-7 text-[#315C45]" aria-hidden="true" />
                <h3 className="mt-4 font-display text-xl font-semibold text-[#25352C]">
                  02. Review & confirm
                </h3>
                <p className="mt-2.5 text-[16px] text-[#506357]">
                  Correct any unclear medicine name, strength, or timing. Missing details are clearly flagged.
                </p>
              </div>
              <div className="rounded-2xl bg-white p-7 border border-[#D6DFD2]">
                <Volume2 className="h-7 w-7 text-[#315C45]" aria-hidden="true" />
                <h3 className="mt-4 font-display text-xl font-semibold text-[#25352C]">
                  03. Listen & log doses
                </h3>
                <p className="mt-2.5 text-[16px] text-[#506357]">
                  Hear spoken reminders, mark each dose Taken or Not Taken, and review weekly progress.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Safety & Languages */}
        <section id="safety" className="mx-auto max-w-[1200px] px-6 py-16 lg:py-24">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="rounded-2xl border border-[#D6DFD2] bg-white p-8 lg:col-span-7">
              <div className="flex items-center gap-3 text-[#315C45]">
                <ShieldCheck className="h-7 w-7" aria-hidden="true" />
                <h2 className="font-display text-2xl font-semibold text-[#25352C]">
                  Built with medication safety rules first
                </h2>
              </div>
              <ul className="mt-5 space-y-3 text-[16px] leading-[1.6] text-[#506357]">
                <li>Clearly separates general medicine uses from a doctor’s personal prescription reason.</li>
                <li>Never invents a diagnosis, dosage, frequency, or duration when information is missing.</li>
                <li>Shows when trusted reference information is unavailable instead of guessing.</li>
                <li>Reminds users to always consult their doctor or pharmacist before changing or stopping any medicine.</li>
              </ul>
            </div>

            <div id="languages" className="rounded-2xl border border-[#D6DFD2] bg-[#E4EDE5] p-8 lg:col-span-5">
              <h2 className="font-display text-2xl font-semibold text-[#25352C]">
                Choose your language
              </h2>
              <p className="mt-2 text-[15px] text-[#506357]">
                Full English, Hindi, and Telugu experience ready today, with structure in place for Tamil, Kannada, Malayalam, Marathi, and Bengali.
              </p>
              <div className="mt-5 flex flex-wrap gap-2.5">
                {languages.map((lang) => {
                  const active = selectedLang === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => onSelectLang(lang.code)}
                      className={`min-h-[44px] rounded-xl px-4 py-2 text-[15px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#315C45] text-white'
                          : 'bg-white text-[#25352C] hover:bg-[#F7F1E3]'
                      }`}
                    >
                      {lang.nativeLabel}
                      {!lang.availableInDemo && (
                        <span className="ml-1.5 text-[12px] font-normal opacity-80">(via Sarvam)</span>
                      )}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={handleSampleVoice}
                className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#315C45]/30 bg-white px-5 py-2.5 text-[15px] font-semibold text-[#315C45] hover:bg-[#F7F1E3] cursor-pointer"
              >
                {previewPlaying ? (
                  <>
                    <Square className="h-4 w-4" aria-hidden="true" />
                    <span>Stop sample voice</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-5 w-5" aria-hidden="true" />
                    <span>
                      Hear sample reminder ({LANGUAGE_NATIVE_LABELS[selectedLang] ?? 'English'})
                    </span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onGetStarted}
                className="mt-3 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#315C45] px-5 py-3 text-[16px] font-semibold text-white hover:bg-[#264836] cursor-pointer"
              >
                <span>Open DawaCheck Companion</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#D6DFD2] bg-white py-8">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-4 px-6 text-[14px] text-[#506357] sm:flex-row sm:items-center">
          <p className="font-display text-lg font-semibold text-[#315C45]">DawaCheck</p>
          <p>
            Prototype for medication understanding and adherence · Not a diagnostic tool · Synthetic sample data only
          </p>
        </div>
      </footer>
    </div>
  );
}
