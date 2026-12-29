import { useCallback, useEffect, useRef, useState } from 'react';
import { BellRing, CheckCircle2, Square, Volume2, XCircle } from 'lucide-react';
import { api } from './api';
import { AppShell } from './components/AppShell';
import { AskPage } from './components/AskPage';
import { CaregiversPage } from './components/CaregiversPage';
import { DashboardPage } from './components/DashboardPage';
import { HistoryPage } from './components/HistoryPage';
import { LandingPage } from './components/LandingPage';
import { MedicinesPage } from './components/MedicinesPage';
import { RemindersPage } from './components/RemindersPage';
import { SettingsPage, type TextScale } from './components/SettingsPage';
import { UploadPage } from './components/UploadPage';
import { VerifyPage } from './components/VerifyPage';
import { VoiceDock } from './components/VoiceDock';
import { formatTime12Hour, getSpokenReminderText, getStrings } from './i18n';
import { playGentleChime, showBrowserReminderNotification, unlockAlarmAudio } from './lib/alarm';
import { TELEGRAM_UI_ENABLED } from './lib/features';
import { playSpokenReminder, stopAllVoicePlayback } from './lib/voice';
import type {
  AppPage,
  DashboardData,
  LanguageMeta,
  MedicineItem,
  PrescriptionRecord,
  ReminderItem,
  SarvamConfigStatus,
  SupportedLang,
} from './types';

const DEFAULT_LANGUAGES: LanguageMeta[] = [
  { code: 'en', bcp47: 'en-IN', label: 'English', nativeLabel: 'English', speaker: 'priya', availableInDemo: true },
  { code: 'hi', bcp47: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी', speaker: 'priya', availableInDemo: true },
  { code: 'te', bcp47: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు', speaker: 'priya', availableInDemo: true },
  { code: 'ta', bcp47: 'ta-IN', label: 'Tamil', nativeLabel: 'தமிழ்', speaker: 'priya', availableInDemo: true },
  { code: 'kn', bcp47: 'kn-IN', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', speaker: 'priya', availableInDemo: true },
  { code: 'ml', bcp47: 'ml-IN', label: 'Malayalam', nativeLabel: 'മലയാളം', speaker: 'priya', availableInDemo: true },
  { code: 'mr', bcp47: 'mr-IN', label: 'Marathi', nativeLabel: 'मराठी', speaker: 'priya', availableInDemo: true },
  { code: 'bn', bcp47: 'bn-IN', label: 'Bengali', nativeLabel: 'বাংলা', speaker: 'priya', availableInDemo: true },
];

function readInitialTextScale(): TextScale {
  if (typeof window === 'undefined') return 'default';
  const stored = window.localStorage.getItem('dawacheck_text_scale');
  if (stored === 'large' || stored === 'xlarge' || stored === 'default') return stored;
  return window.localStorage.getItem('dawacheck_large_text') === '1' ? 'large' : 'default';
}

export default function App() {
  const [page, setPage] = useState<AppPage>('landing');
  const [configStatus, setConfigStatus] = useState<SarvamConfigStatus | null>(null);
  const [language, setLanguage] = useState<SupportedLang>('en');
  const [textScale, setTextScale] = useState<TextScale>(readInitialTextScale);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([]);
  const [medicines, setMedicines] = useState<MedicineItem[]>([]);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [selectedRxId, setSelectedRxId] = useState<string | null>(null);
  const [askMedicineHint, setAskMedicineHint] = useState<string | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [lastVoiceNote, setLastVoiceNote] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [activeAlarm, setActiveAlarm] = useState<ReminderItem | null>(null);
  const [alarmAutoplayBlocked, setAlarmAutoplayBlocked] = useState(false);
  const [alarmVoiceError, setAlarmVoiceError] = useState<string | null>(null);
  const firedAlarmKeysRef = useRef<Set<string>>(
    (() => {
      if (typeof window === 'undefined') return new Set<string>();
      try {
        const raw = window.sessionStorage.getItem('dawacheck_fired_alarms');
        const arr = raw ? (JSON.parse(raw) as unknown) : [];
        return Array.isArray(arr) ? new Set(arr.map(String)) : new Set<string>();
      } catch {
        return new Set<string>();
      }
    })(),
  );

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-text-scale', textScale);
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('dawacheck_text_scale', textScale);
      window.localStorage.setItem('dawacheck_large_text', textScale === 'default' ? '0' : '1');
    }
  }, [textScale]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 4500);
  }, []);

  const refreshAll = useCallback(async () => {
    setLoadingDashboard(true);
    try {
      const [dash, rxRes, medRes, remRes] = await Promise.all([
        api.getDashboard(),
        api.getPrescriptions(),
        api.getMedicines(),
        api.getReminders(),
      ]);
      setDashboard(dash);
      setPrescriptions(rxRes.prescriptions);
      setMedicines(medRes.medicines);
      setReminders(remRes.reminders);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reach DawaCheck server.');
    } finally {
      setLoadingDashboard(false);
    }
  }, [showToast]);

  const refreshConfigStatus = useCallback(() => {
    api
      .getConfigStatus()
      .then((status) => {
        setConfigStatus(status);
      })
      .catch(() => {
        // Keep current status
      });
  }, []);

  useEffect(() => {
    api
      .getConfigStatus()
      .then((status) => {
        setConfigStatus(status);
        setLanguage(status.user.preferredLanguage);
      })
      .catch(() => {
        // Keep safe defaults
      });
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    return () => stopAllVoicePlayback();
  }, []);

  // Unlock browser audio context on the user's first gesture so scheduled chimes/voice have the best chance to autoplay
  useEffect(() => {
    const onFirstGesture = () => {
      unlockAlarmAudio();
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true });
    window.addEventListener('keydown', onFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, []);

  // Sync browser timezone and poll updates only when the optional Telegram integration is enabled
  useEffect(() => {
    if (!TELEGRAM_UI_ENABLED) return;
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) {
        api.syncTelegramTimezone(tz).catch(() => {});
      }
    } catch {
      // Keep server default timezone
    }
  }, []);

  // Poll quietly when Telegram Bot is live so tapping Taken/Not Taken on phone updates dashboard live
  useEffect(() => {
    if (!TELEGRAM_UI_ENABLED || configStatus?.telegram?.mode !== 'live') return;
    const timer = window.setInterval(() => {
      refreshAll();
      refreshConfigStatus();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [configStatus?.telegram?.mode, refreshAll, refreshConfigStatus]);

  async function handleLanguageChange(nextLang: SupportedLang) {
    setLanguage(nextLang);
    try {
      await api.setUserLanguage(nextLang);
    } catch {
      // Non-blocking preference save
    }
  }

  const handlePlayReminder = useCallback(
    async (reminder: ReminderItem) => {
      setPlayingId(reminder.id);
      const spokenText = getSpokenReminderText(
        language,
        reminder.medicineName,
        reminder.strength,
        reminder.dosage,
        reminder.mealContext || reminder.timing,
      );

      try {
        setAlarmVoiceError(null);
        const res = await playSpokenReminder(spokenText, language, () => {
          setPlayingId((curr) => (curr === reminder.id ? null : curr));
        });
        setLastVoiceNote(res.note);
        if (res.autoplayBlocked) {
          setPlayingId(null);
          setAlarmAutoplayBlocked(true);
        } else {
          setAlarmAutoplayBlocked(false);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to play spoken reminder.';
        setPlayingId(null);
        setAlarmVoiceError(msg);
        showToast(msg);
      }
    },
    [language, showToast],
  );

  const triggerLiveAlarm = useCallback(
    (reminder: ReminderItem, dateTag?: string) => {
      setAlarmVoiceError(null);
      setActiveAlarm(reminder);
      playGentleChime();
      showBrowserReminderNotification(
        `DawaCheck · ${reminder.medicineName} ${reminder.strength}`,
        `${reminder.dosage} — ${reminder.mealContext || reminder.timing}`,
        dateTag ? `dawacheck-reminder-${reminder.id}-${dateTag}` : undefined,
      );
      setTimeout(() => {
        handlePlayReminder(reminder);
      }, 650);
    },
    [handlePlayReminder],
  );

  // Open-tab due-time alarm watcher (fires once per scheduled dose per day, persisted across tab reloads)
  useEffect(() => {
    if (reminders.length === 0) return;
    const checkDue = () => {
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      for (const rem of reminders) {
        if (rem.todayStatus !== 'pending' || rem.timeOfDay !== hhmm) continue;
        const key = `${rem.id}:${dateStr}`;
        if (firedAlarmKeysRef.current.has(key)) continue;
        firedAlarmKeysRef.current.add(key);
        try {
          window.sessionStorage.setItem(
            'dawacheck_fired_alarms',
            JSON.stringify(Array.from(firedAlarmKeysRef.current).slice(-60)),
          );
        } catch {
          // Ignore storage quota issues
        }
        triggerLiveAlarm(rem, dateStr);
        break;
      }
    };
    checkDue();
    const timer = window.setInterval(checkDue, 15000);
    return () => window.clearInterval(timer);
  }, [reminders, triggerLiveAlarm]);

  async function handleSpeakText(id: string, text: string) {
    setPlayingId(id);
    try {
      const res = await playSpokenReminder(text, language, () => {
        setPlayingId((curr) => (curr === id ? null : curr));
      });
      setLastVoiceNote(res.note);
    } catch (err) {
      setPlayingId(null);
      showToast(err instanceof Error ? err.message : 'Unable to play audio.');
    }
  }

  function handleStopAudio() {
    stopAllVoicePlayback();
    setPlayingId(null);
  }

  async function handleConfirmDose(
    scheduleId: string,
    status: 'taken' | 'not_taken',
    via: 'tap' | 'voice' = 'tap',
  ) {
    try {
      const res = await api.confirmDose({
        scheduleId,
        status,
        note: via === 'voice' ? 'Confirmed by voice' : '',
        confirmedVia: via,
      });
      await refreshAll();
      const extra = status === 'not_taken' ? res.alertsTriggered ?? [] : [];
      if (extra.length > 0) {
        showToast(
          `Marked Not Taken. Family alert ${extra[0].status === 'simulated' ? 'simulated (Demo Mode)' : 'sent'} for ${extra[0].caregiverName}.`,
        );
      } else {
        showToast(status === 'taken' ? 'Dose marked as Taken.' : 'Dose marked as Not Taken.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update dose status.');
    }
  }

  const languages = configStatus?.languages ?? DEFAULT_LANGUAGES;
  const strings = getStrings(language);
  const unverifiedCount = prescriptions.filter((p) => p.status !== 'verified').length;
  const verifiedMedicines = medicines.filter((m) => m.prescriptionStatus === 'verified' && m.isVerified);

  const pageTitles: Record<AppPage, string> = {
    landing: 'DawaCheck',
    dashboard: strings.nav.dashboard,
    upload: strings.nav.upload,
    verify: strings.nav.verify,
    medicines: strings.nav.medicines,
    ask: strings.nav.ask,
    reminders: strings.nav.reminders,
    history: strings.nav.history,
    caregivers: strings.nav.caregivers,
    settings: strings.nav.settings,
  };

  if (page === 'landing') {
    return (
      <LandingPage
        onGetStarted={() => setPage('dashboard')}
        onTrySample={() => setPage('upload')}
        languages={languages}
        selectedLang={language}
        onSelectLang={handleLanguageChange}
      />
    );
  }

  return (
    <>
      <AppShell
        activePage={page}
        onNavigate={(next) => {
          stopAllVoicePlayback();
          setPlayingId(null);
          if (next !== 'ask') setAskMedicineHint(null);
          setPage(next);
        }}
        language={language}
        onLanguageChange={handleLanguageChange}
        languages={languages}
        configStatus={configStatus}
        unverifiedCount={unverifiedCount}
        pageTitle={pageTitles[page]}
        textScale={textScale}
        onTextScaleChange={setTextScale}
      >
        {page === 'dashboard' && (
          <DashboardPage
            data={dashboard}
            loading={loadingDashboard}
            language={language}
            playingId={playingId}
            onPlayReminder={handlePlayReminder}
            onStopAudio={handleStopAudio}
            onConfirmDose={(id, status) => handleConfirmDose(id, status, 'tap')}
            onNavigate={setPage}
          />
        )}

        {page === 'upload' && (
          <UploadPage
            language={language}
            isDemoMode={configStatus?.sarvam.mode !== 'live'}
            onExtracted={async (rx) => {
              setSelectedRxId(rx.id);
              await refreshAll();
            }}
            onGoToVerify={(rxId) => {
              setSelectedRxId(rxId);
              setPage('verify');
            }}
          />
        )}

        {page === 'verify' && (
          <VerifyPage
            prescriptions={prescriptions}
            selectedPrescriptionId={selectedRxId}
            onSelectPrescription={setSelectedRxId}
            onRefresh={refreshAll}
            onGoToReminders={() => setPage('reminders')}
            onGoToUpload={() => setPage('upload')}
            onToast={showToast}
          />
        )}

        {page === 'medicines' && (
          <MedicinesPage
            medicines={medicines}
            language={language}
            playingId={playingId}
            onSpeakText={handleSpeakText}
            onStopAudio={handleStopAudio}
            onGoToVerify={(rxId) => {
              setSelectedRxId(rxId);
              setPage('verify');
            }}
            onAskMedicine={(medicineName) => {
              setAskMedicineHint(medicineName);
              setPage('ask');
            }}
          />
        )}

        {page === 'ask' && (
          <AskPage
            medicines={medicines}
            language={language}
            initialMedicineHint={askMedicineHint}
            playingId={playingId}
            onSpeakText={handleSpeakText}
            onStopAudio={handleStopAudio}
            onDataChanged={refreshAll}
            onToast={showToast}
          />
        )}

        {page === 'reminders' && (
          <RemindersPage
            reminders={reminders}
            verifiedMedicines={verifiedMedicines}
            language={language}
            configStatus={configStatus}
            playingId={playingId}
            lastVoiceNote={lastVoiceNote}
            onPlayReminder={handlePlayReminder}
            onStopAudio={handleStopAudio}
            onConfirmDose={handleConfirmDose}
            onTriggerAlarm={triggerLiveAlarm}
            onOpenSettings={() => setPage('settings')}
            onRefresh={refreshAll}
            onToast={showToast}
          />
        )}

        {page === 'history' && <HistoryPage />}

        {page === 'caregivers' && (
          <CaregiversPage configStatus={configStatus} onToast={showToast} />
        )}

        {page === 'settings' && (
          <SettingsPage
            userName={dashboard?.user.name || configStatus?.user.name || 'Lakshmi & Ramesh'}
            language={language}
            languages={languages}
            textScale={textScale}
            configStatus={configStatus}
            onLanguageChange={handleLanguageChange}
            onTextScaleChange={setTextScale}
            onProfileUpdated={refreshAll}
            onConfigUpdated={refreshConfigStatus}
            onToast={showToast}
          />
        )}
      </AppShell>

      {activeAlarm && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="alarm-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#25352C]/55 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#D6DFD2] bg-white p-7 shadow-2xl">
            <div className="flex items-center gap-3 text-[#315C45]">
              <BellRing className="h-7 w-7 shrink-0" aria-hidden="true" />
              <p className="text-[15px] font-semibold tabular-nums">
                Medication reminder · {formatTime12Hour(activeAlarm.timeOfDay)}
              </p>
            </div>
            <h2
              id="alarm-dialog-title"
              className="mt-3 font-display text-3xl font-semibold text-[#25352C]"
            >
              {activeAlarm.medicineName} {activeAlarm.strength}
            </h2>
            <p className="mt-2 text-[18px] text-[#506357]">
              {activeAlarm.dosage} · {activeAlarm.mealContext || activeAlarm.timing}
            </p>

            {alarmAutoplayBlocked && (
              <div className="mt-4 rounded-xl border border-[#D49A2A]/40 bg-[#FDF5E4] px-4 py-3 text-[15px] font-medium text-[#7A530B]">
                Browser paused automatic audio — tap <strong>Play voice reminder</strong> below to hear it aloud.
              </div>
            )}

            {alarmVoiceError && !alarmAutoplayBlocked && (
              <div className="mt-4 rounded-xl border border-[#922C2C]/30 bg-[#FBEAE8] px-4 py-3 text-[15px] font-medium text-[#922C2C]">
                Voice playback could not start ({alarmVoiceError}). Please tap below to retry, or confirm your dose directly.
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={async () => {
                  const id = activeAlarm.id;
                  handleStopAudio();
                  setAlarmAutoplayBlocked(false);
                  setAlarmVoiceError(null);
                  setActiveAlarm(null);
                  await handleConfirmDose(id, 'taken', 'tap');
                }}
                className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#315C45] px-5 py-3 text-[17px] font-semibold text-white hover:bg-[#264836] cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <span>{strings.actions.taken}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = activeAlarm.id;
                  handleStopAudio();
                  setAlarmAutoplayBlocked(false);
                  setAlarmVoiceError(null);
                  setActiveAlarm(null);
                  await handleConfirmDose(id, 'not_taken', 'tap');
                }}
                className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#922C2C]/40 bg-white px-5 py-3 text-[17px] font-semibold text-[#922C2C] hover:bg-[#FBEAE8] cursor-pointer whitespace-nowrap"
              >
                <XCircle className="h-5 w-5" aria-hidden="true" />
                <span>{strings.actions.notTaken}</span>
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  playingId === activeAlarm.id ? handleStopAudio() : handlePlayReminder(activeAlarm)
                }
                className={`inline-flex min-h-[46px] items-center gap-2 rounded-xl px-4 py-2 text-[15px] font-semibold cursor-pointer ${
                  alarmAutoplayBlocked
                    ? 'bg-[#315C45] text-white hover:bg-[#264836]'
                    : 'bg-[#E4EDE5] text-[#25352C] hover:bg-[#CFE0D1]'
                }`}
              >
                {playingId === activeAlarm.id ? (
                  <>
                    <Square className="h-4 w-4" aria-hidden="true" />
                    <span>{strings.actions.stopAudio}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-5 w-5" aria-hidden="true" />
                    <span>{alarmAutoplayBlocked ? 'Play voice reminder' : 'Listen again'}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  handleStopAudio();
                  setAlarmAutoplayBlocked(false);
                  setAlarmVoiceError(null);
                  setActiveAlarm(null);
                }}
                className="text-[15px] font-semibold text-[#506357] hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {page !== 'ask' && (
        <VoiceDock
          medicines={medicines}
          language={language}
          playingId={playingId}
          onSpeakText={handleSpeakText}
          onStopAudio={handleStopAudio}
          onDataChanged={refreshAll}
          onToast={showToast}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#25352C] px-5 py-3 text-[15px] font-medium text-white shadow-lg lg:bottom-6"
        >
          {toast}
        </div>
      )}
    </>
  );
}
