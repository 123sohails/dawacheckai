import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCircle2, Mic, Plus, Send, Square, Trash2, Volume2, XCircle } from 'lucide-react';
import { api } from '../api';
import { formatTime12Hour, getStrings } from '../i18n';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../lib/alarm';
import { TELEGRAM_UI_ENABLED } from '../lib/features';
import type { MedicineItem, ReminderItem, SarvamConfigStatus, SupportedLang } from '../types';

interface RemindersPageProps {
  reminders: ReminderItem[];
  verifiedMedicines: MedicineItem[];
  language: SupportedLang;
  configStatus: SarvamConfigStatus | null;
  playingId: string | null;
  lastVoiceNote: string | null;
  onPlayReminder: (reminder: ReminderItem) => void;
  onStopAudio: () => void;
  onConfirmDose: (scheduleId: string, status: 'taken' | 'not_taken', via?: 'tap' | 'voice') => void;
  onTriggerAlarm: (reminder: ReminderItem) => void;
  onOpenSettings: () => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
}

export function RemindersPage({
  reminders,
  verifiedMedicines,
  language,
  configStatus,
  playingId,
  lastVoiceNote,
  onPlayReminder,
  onStopAudio,
  onConfirmDose,
  onTriggerAlarm,
  onOpenSettings,
  onRefresh,
  onToast,
}: RemindersPageProps) {
  const t = getStrings(language);
  const [selectedMedId, setSelectedMedId] = useState<string>(verifiedMedicines[0]?.id ?? '');
  const [newTime, setNewTime] = useState('09:00');
  const [mealContext, setMealContext] = useState('After breakfast');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission(),
  );
  const [sendingTg, setSendingTg] = useState(false);
  const [tgPreview, setTgPreview] = useState<{ text: string; detail: string; status: string } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const countdownRef = useRef<number | null>(null);

  const upcoming = reminders.filter((r) => r.todayStatus === 'pending');
  const completed = reminders.filter((r) => r.todayStatus !== 'pending');

  useEffect(() => {
    return () => {
      if (countdownRef.current !== null) window.clearInterval(countdownRef.current);
    };
  }, []);

  function startTestAlarmCountdown() {
    const target = upcoming[0] || reminders[0];
    if (!target) {
      onToast('Add a reminder from a verified prescription first.');
      return;
    }
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
      setCountdown(null);
      return;
    }
    setCountdown(5);
    countdownRef.current = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev === null || prev <= 1) {
          if (countdownRef.current !== null) window.clearInterval(countdownRef.current);
          countdownRef.current = null;
          onTriggerAlarm(target);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  }

  async function handleEnableBrowserAlerts() {
    const result = await requestBrowserNotificationPermission();
    setNotifPerm(result);
    if (result === 'granted') {
      onToast('Browser alerts enabled while this tab is open.');
    } else if (result === 'denied') {
      onToast('Browser notifications are blocked. In-app chime alerts will still play.');
    }
  }

  async function handleSendTelegramNow() {
    const target = upcoming[0] || reminders[0];
    setSendingTg(true);
    setError(null);
    try {
      const res = await api.sendTestTelegramReminder({
        scheduleId: target?.id,
        language,
      });
      setTgPreview({
        text: res.result.previewText,
        detail: res.result.detail,
        status: res.result.status,
      });
      onToast(
        res.result.deliveryMode === 'live_telegram' && res.result.status === 'sent'
          ? 'Reminder sent to Telegram!'
          : res.result.status === 'simulated'
            ? 'Telegram preview simulated (Demo Mode).'
            : res.result.detail,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not trigger Telegram reminder.');
    } finally {
      setSendingTg(false);
    }
  }

  async function handleAddReminder() {
    if (!selectedMedId || !newTime) return;
    setError(null);
    setAdding(true);
    try {
      await api.createReminders({
        medicineId: selectedMedId,
        times: [newTime],
        mealContext,
      });
      await onRefresh();
      onToast(`Reminder set for ${formatTime12Hour(newTime)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add reminder.');
    } finally {
      setAdding(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await api.deleteReminder(id);
      await onRefresh();
      onToast('Reminder removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove reminder.');
    }
  }

  async function handleVoiceConfirmToggle(reminder: ReminderItem) {
    if (recordingId === reminder.id) {
      mediaRecorderRef.current?.stop();
      setRecordingId(null);
      return;
    }

    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      mediaRecorderRef.current = recorder;
      setRecordingId(reminder.id);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        try {
          const result = await api.transcribeVoice(blob, language);
          if (result.mode === 'live_sarvam' && result.transcript) {
            const lower = result.transcript.toLowerCase();
            const isNotTaken =
              /(not|skip|didn'?t|no|नहीं|లేదు|இல்லை|ಇಲ್ಲ|ഇല്ല|नाही|না|খাইনি)/i.test(lower);
            if (isNotTaken) {
              onConfirmDose(reminder.id, 'not_taken', 'voice');
              onToast(`Heard "${result.transcript}" — marked Not Taken.`);
            } else {
              onConfirmDose(reminder.id, 'taken', 'voice');
              onToast(`Heard "${result.transcript}" — marked Taken.`);
            }
          } else {
            onToast(result.note);
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not process voice clip.');
        } finally {
          setRecordingId(null);
        }
      };

      recorder.start();
      setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, 4500);
    } catch {
      setError('Microphone permission is required for voice confirmation. You can always use the Taken / Not Taken buttons.');
      setRecordingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-[clamp(1.8rem,3vw,2.3rem)] font-semibold text-[#25352C]">
          Spoken medication reminders
        </h2>
        <p className="mt-2 max-w-[66ch] text-[17px] text-[#506357]">
          Tap Listen to hear each verified dose spoken calmly in your selected language, then mark
          it Taken or Not Taken.
        </p>
      </div>

      {lastVoiceNote && (
        <div className="rounded-xl bg-[#E4EDE5] px-5 py-3 text-[14px] text-[#25352C]">
          {lastVoiceNote}
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-[#FBEAE8] px-5 py-4 text-[15px] text-[#922C2C]">
          {error}
        </div>
      )}

      {/* Primary In-App Alarm & Bulbul Voice Playback Controls (optional Telegram isolated behind feature flag) */}
      <section className={TELEGRAM_UI_ENABLED ? 'grid gap-4 lg:grid-cols-2' : 'grid gap-4'}>
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D6DFD2] bg-white p-6">
          <div>
            <div className="flex items-center gap-2.5 text-[#315C45]">
              <Bell className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-xl font-semibold text-[#25352C]">
                In-app alarm &amp; Bulbul voice reminders
              </h3>
            </div>
            <p className="mt-1.5 text-[15px] text-[#506357]">
              Plays a gentle chime and spoken Bulbul reminder automatically in your selected language (8 supported languages) when a scheduled dose is due while this tab is open.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={startTestAlarmCountdown}
              disabled={reminders.length === 0}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#315C45] px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-[#264836] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span>{countdown !== null ? `Alarm in ${countdown}s (Cancel)` : 'Test alarm in 5s'}</span>
            </button>
            {notifPerm === 'default' && (
              <button
                type="button"
                onClick={handleEnableBrowserAlerts}
                className="min-h-[46px] rounded-xl border border-[#D6DFD2] bg-white px-4 py-2.5 text-[15px] font-semibold text-[#25352C] hover:bg-[#E4EDE5] cursor-pointer whitespace-nowrap"
              >
                Enable browser alerts
              </button>
            )}
            {notifPerm === 'granted' && (
              <span className="text-[14px] font-medium text-[#315C45]">Browser alerts active</span>
            )}
          </div>
        </div>

        {TELEGRAM_UI_ENABLED && (
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D6DFD2] bg-[#E4EDE5]/60 p-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 text-[#315C45]">
                  <Send className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-xl font-semibold text-[#25352C]">Telegram phone reminders</h3>
                </div>
                <span className="text-[13px] font-medium text-[#506357]">
                  {configStatus?.telegram?.mode === 'live'
                    ? configStatus.telegram.linked
                      ? `Live · ${configStatus.telegram.chatLabel || configStatus.telegram.chatIdMasked}`
                      : 'Live bot (link chat)'
                    : 'Demo Mode preview'}
                </span>
              </div>
              <p className="mt-1.5 text-[15px] text-[#506357]">
                Delivers real reminders to a phone even when this tab is closed, with interactive Taken and Not Taken buttons.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSendTelegramNow}
                disabled={sendingTg}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-[15px] font-semibold text-[#315C45] hover:bg-[#F7F1E3] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{sendingTg ? 'Sending...' : 'Send Telegram reminder now'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="text-[15px] font-semibold text-[#315C45] underline-offset-4 hover:underline cursor-pointer whitespace-nowrap"
              >
                Configure in Settings
              </button>
            </div>
            {tgPreview && (
              <div className="rounded-xl bg-white p-4 text-[14px] text-[#25352C]">
                <p className="font-semibold text-[#506357]">{tgPreview.detail}</p>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-[14px] leading-relaxed text-[#25352C]">
                  {tgPreview.text}
                </pre>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Upcoming reminders grouped by Morning / Afternoon / Evening / Night */}
      <section>
        <h3 className="font-display text-2xl font-semibold text-[#25352C]">
          {t.reminders.upcoming}
        </h3>
        {upcoming.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-[#D6DFD2] bg-white p-8 text-center text-[16px] text-[#506357]">
            All scheduled doses for today have been logged.
          </div>
        ) : (
          <div className="mt-4 space-y-6">
            {([
              { key: 'morning', label: 'Morning', hint: 'Before 12:00 PM', match: (t: string) => t < '12:00' },
              { key: 'afternoon', label: 'Afternoon', hint: '12:00 PM – 4:59 PM', match: (t: string) => t >= '12:00' && t < '17:00' },
              { key: 'evening', label: 'Evening', hint: '5:00 PM – 7:59 PM', match: (t: string) => t >= '17:00' && t < '20:00' },
              { key: 'night', label: 'Night', hint: '8:00 PM onwards', match: (t: string) => t >= '20:00' },
            ] as const).map((slot) => {
              const slotItems = upcoming.filter((r) => slot.match(r.timeOfDay));
              if (slotItems.length === 0) return null;
              return (
                <div key={slot.key} className="space-y-3">
                  <div className="flex items-baseline gap-2.5 border-b border-[#D6DFD2] pb-2">
                    <h4 className="font-display text-lg font-semibold text-[#315C45]">{slot.label}</h4>
                    <span className="text-[14px] text-[#506357]">{slot.hint}</span>
                  </div>
                  {slotItems.map((rem) => {
                    const isPlaying = playingId === rem.id;
                    const isRecording = recordingId === rem.id;
                    return (
                      <article
                        key={rem.id}
                        className="rounded-2xl border border-[#D6DFD2] bg-white p-6"
                      >
                        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
                          <div>
                            <p className="text-[16px] font-semibold text-[#315C45] tabular-nums">
                              {formatTime12Hour(rem.timeOfDay)} · {rem.mealContext || rem.timing}
                            </p>
                            <h5 className="mt-1 font-display text-2xl font-semibold text-[#25352C]">
                              {rem.medicineName} {rem.strength}
                            </h5>
                            <p className="mt-1 text-[16px] text-[#506357]">
                              {rem.dosage} · {rem.instructions || rem.frequency}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => (isPlaying ? onStopAudio() : onPlayReminder(rem))}
                              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#E4EDE5] px-4 py-2.5 text-[15px] font-semibold text-[#25352C] hover:bg-[#CFE0D1] cursor-pointer whitespace-nowrap"
                            >
                              {isPlaying ? <Square className="h-4 w-4" /> : <Volume2 className="h-5 w-5" />}
                              <span>{isPlaying ? t.actions.stopAudio : t.actions.listen}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleVoiceConfirmToggle(rem)}
                              className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl border px-4 py-2.5 text-[15px] font-semibold cursor-pointer whitespace-nowrap ${
                                isRecording
                                  ? 'border-[#922C2C] bg-[#FBEAE8] text-[#922C2C]'
                                  : 'border-[#D6DFD2] bg-white text-[#25352C] hover:bg-[#F7F1E3]'
                              }`}
                              title={t.reminders.voiceConfirm}
                            >
                              <Mic className="h-4 w-4" aria-hidden="true" />
                              <span>{isRecording ? 'Listening...' : 'Voice'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onConfirmDose(rem.id, 'taken', 'tap')}
                              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-[#315C45] px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-[#264836] cursor-pointer whitespace-nowrap"
                            >
                              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                              <span>{t.actions.taken}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onConfirmDose(rem.id, 'not_taken', 'tap')}
                              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#922C2C]/35 bg-white px-4 py-2.5 text-[15px] font-semibold text-[#922C2C] hover:bg-[#FBEAE8] cursor-pointer whitespace-nowrap"
                            >
                              <XCircle className="h-5 w-5" aria-hidden="true" />
                              <span>{t.actions.notTaken}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDelete(rem.id)}
                              aria-label={`Remove ${rem.medicineName} reminder`}
                              className="rounded-xl p-2.5 text-[#506357] hover:bg-[#FBEAE8] hover:text-[#922C2C] cursor-pointer"
                            >
                              <Trash2 className="h-5 w-5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Completed / logged today */}
      {completed.length > 0 && (
        <section>
          <h3 className="font-display text-2xl font-semibold text-[#25352C]">
            {t.reminders.completed}
          </h3>
          <div className="mt-4 divide-y divide-[#D6DFD2] overflow-hidden rounded-2xl border border-[#D6DFD2] bg-white">
            {completed.map((rem) => (
              <div
                key={rem.id}
                className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-baseline gap-4">
                  <span className="min-w-[82px] text-[15px] font-semibold text-[#506357] tabular-nums">
                    {formatTime12Hour(rem.timeOfDay)}
                  </span>
                  <div>
                    <p className="text-[17px] font-semibold text-[#25352C]">
                      {rem.medicineName} {rem.strength}
                    </p>
                    <p className="text-[14px] text-[#506357]">{rem.dosage}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span
                    className={`text-[15px] font-semibold ${
                      rem.todayStatus === 'taken' ? 'text-[#315C45]' : 'text-[#922C2C]'
                    }`}
                  >
                    {rem.todayStatus === 'taken' ? 'Taken' : 'Not taken'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onConfirmDose(rem.id, rem.todayStatus === 'taken' ? 'not_taken' : 'taken')
                    }
                    className="text-[14px] font-semibold text-[#315C45] hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Add reminder strictly from verified medicines */}
      <section className="rounded-2xl border border-[#D6DFD2] bg-white p-6 sm:p-8">
        <h3 className="font-display text-xl font-semibold text-[#25352C]">
          {t.reminders.addReminder}
        </h3>
        {verifiedMedicines.length === 0 ? (
          <p className="mt-2 text-[15px] text-[#506357]">
            Verify a prescription first to unlock reminder scheduling.
          </p>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-12 md:items-end">
            <label className="block md:col-span-5">
              <span className="text-[14px] font-semibold text-[#25352C]">Verified medicine</span>
              <select
                value={selectedMedId || verifiedMedicines[0]?.id}
                onChange={(e) => setSelectedMedId(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px] text-[#25352C]"
              >
                {verifiedMedicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.strength} ({m.dosage})
                  </option>
                ))}
              </select>
            </label>

            <label className="block md:col-span-2">
              <span className="text-[14px] font-semibold text-[#25352C]">Time</span>
              <input
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3 text-[16px] text-[#25352C] tabular-nums"
              />
            </label>

            <label className="block md:col-span-3">
              <span className="text-[14px] font-semibold text-[#25352C]">Meal note</span>
              <input
                type="text"
                value={mealContext}
                onChange={(e) => setMealContext(e.target.value)}
                placeholder="e.g. With dinner"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px] text-[#25352C]"
              />
            </label>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={handleAddReminder}
                disabled={adding}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#315C45] px-4 py-2.5 text-[15px] font-semibold text-white hover:bg-[#264836] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
                <span>{adding ? 'Adding...' : 'Add'}</span>
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
