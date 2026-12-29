import { type FormEvent, useEffect, useState } from 'react';
import { Check, ExternalLink, Send, ShieldCheck, Square, Volume2 } from 'lucide-react';
import { api } from '../api';
import { getVoicePreviewText } from '../i18n';
import { getVoiceSpeed, playSpokenReminder, setVoiceSpeed, stopAllVoicePlayback } from '../lib/voice';
import { TELEGRAM_UI_ENABLED } from '../lib/features';
import type { LanguageMeta, SarvamConfigStatus, SupportedLang } from '../types';

export type TextScale = 'default' | 'large' | 'xlarge';

interface SettingsPageProps {
  userName: string;
  language: SupportedLang;
  languages: LanguageMeta[];
  textScale: TextScale;
  configStatus: SarvamConfigStatus | null;
  onLanguageChange: (lang: SupportedLang) => void;
  onTextScaleChange: (scale: TextScale) => void;
  onProfileUpdated: () => void;
  onConfigUpdated?: () => void;
  onToast: (msg: string) => void;
}

const SPEED_OPTIONS: Array<{ value: number; label: string; hint: string }> = [
  { value: 0.8, label: '0.8× Slower', hint: 'Easier to follow word by word' },
  { value: 0.9, label: '0.9× Calm', hint: 'Recommended for daily listening' },
  { value: 1.0, label: '1.0× Normal', hint: 'Standard speaking speed' },
];

const TEXT_SCALE_OPTIONS: Array<{ value: TextScale; label: string; sample: string }> = [
  { value: 'default', label: 'Standard', sample: 'Clear everyday size' },
  { value: 'large', label: 'Larger', sample: 'Comfortable reading size' },
  { value: 'xlarge', label: 'Extra Large', sample: 'Maximum legibility' },
];

export function SettingsPage({
  userName,
  language,
  languages,
  textScale,
  configStatus,
  onLanguageChange,
  onTextScaleChange,
  onProfileUpdated,
  onConfigUpdated,
  onToast,
}: SettingsPageProps) {
  const [nameInput, setNameInput] = useState(userName);
  const [savingProfile, setSavingProfile] = useState(false);
  const [speed, setSpeed] = useState<number>(() => getVoiceSpeed());
  const [testingVoice, setTestingVoice] = useState(false);
  const [tgChatId, setTgChatId] = useState('');
  const [tgLabel, setTgLabel] = useState(configStatus?.telegram?.chatLabel || '');
  const [tgAuto, setTgAuto] = useState<boolean>(configStatus?.telegram?.autoSendEnabled ?? true);
  const [savingTg, setSavingTg] = useState(false);

  useEffect(() => {
    setNameInput(userName);
  }, [userName]);

  useEffect(() => {
    setTgLabel(configStatus?.telegram?.chatLabel || '');
    setTgAuto(configStatus?.telegram?.autoSendEnabled ?? true);
  }, [configStatus?.telegram]);

  useEffect(() => {
    return () => stopAllVoicePlayback();
  }, []);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (!cleaned) {
      onToast('Please enter a display name.');
      return;
    }
    setSavingProfile(true);
    try {
      await api.updateProfile({ name: cleaned, preferredLanguage: language });
      onProfileUpdated();
      onToast('Profile saved to SQLite.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  function handleSpeedChange(next: number) {
    setVoiceSpeed(next);
    setSpeed(getVoiceSpeed());
    onToast(`Voice speed set to ${next.toFixed(1)}×.`);
  }

  async function handleTestVoice() {
    if (testingVoice) {
      stopAllVoicePlayback();
      setTestingVoice(false);
      return;
    }
    const sample = getVoicePreviewText(language);
    setTestingVoice(true);
    try {
      await playSpokenReminder(sample, language, () => setTestingVoice(false));
    } catch {
      setTestingVoice(false);
    }
  }

  async function handleSaveTelegram(e: FormEvent) {
    e.preventDefault();
    setSavingTg(true);
    try {
      await api.linkTelegram({
        chatId: tgChatId.trim() || null,
        chatLabel: tgLabel.trim() || undefined,
        autoSendEnabled: tgAuto,
      });
      setTgChatId('');
      onConfigUpdated?.();
      onToast(tgChatId.trim() ? 'Telegram chat linked.' : 'Telegram preferences updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update Telegram settings.');
    } finally {
      setSavingTg(false);
    }
  }

  async function handleDisconnectTelegram() {
    setSavingTg(true);
    try {
      await api.linkTelegram({ chatId: null, autoSendEnabled: false });
      onConfigUpdated?.();
      onToast('Telegram chat unlinked.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not unlink Telegram.');
    } finally {
      setSavingTg(false);
    }
  }

  const sarvamLive = configStatus?.sarvam.mode === 'live';
  const telegramLive = configStatus?.telegram?.mode === 'live';
  const twilioLive = configStatus?.notifications?.mode === 'live';
  const botUrl =
    configStatus?.telegram?.botUsername && /^[A-Za-z0-9_]{3,64}$/.test(configStatus.telegram.botUsername)
      ? `https://t.me/${configStatus.telegram.botUsername}`
      : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h2 className="font-display text-[clamp(1.8rem,3vw,2.3rem)] font-semibold text-[#25352C]">
          Settings & accessibility
        </h2>
        <p className="mt-2 max-w-[66ch] text-[17px] text-[#506357]">
          Adjust text size, reading language, voice playback speed, and greeting name for comfortable daily use.
        </p>
      </div>

      {/* Profile name */}
      <section className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
        <h3 className="font-display text-xl font-semibold text-[#25352C]">Display profile</h3>
        <form onSubmit={handleSaveProfile} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="settings-profile-name" className="block text-[14px] font-semibold text-[#25352C]">
              Greeting name
            </label>
            <input
              id="settings-profile-name"
              type="text"
              maxLength={80}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="mt-1.5 min-h-[50px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/45 px-4 text-[17px] text-[#25352C]"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[50px] rounded-xl bg-[#315C45] px-6 py-2.5 text-[16px] font-semibold text-white hover:bg-[#264836] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {savingProfile ? 'Saving...' : 'Save name'}
          </button>
        </form>
      </section>

      {/* Language selector */}
      <section className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
        <h3 className="font-display text-xl font-semibold text-[#25352C]">Language</h3>
        <p className="mt-1.5 text-[15px] text-[#506357]">
          Full interface, spoken reminders, and voice agent support for English, Hindi, Telugu, Tamil,
          Kannada, Malayalam, Marathi, and Bengali. Medicine explanations use Sarvam AI translation
          when live.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {languages.map((lang) => {
            const active = language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => onLanguageChange(lang.code)}
                className={`flex min-h-[68px] flex-col items-start justify-center rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#315C45] bg-[#315C45] text-white'
                    : 'border-[#D6DFD2] bg-white text-[#25352C] hover:bg-[#E4EDE5]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-[17px] font-semibold">{lang.nativeLabel}</span>
                  {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                </div>
                <span className={`text-[13px] ${active ? 'text-[#E4EDE5]' : 'text-[#506357]'}`}>
                  {lang.label} · Ready
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Text size */}
      <section className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
        <h3 className="font-display text-xl font-semibold text-[#25352C]">Text size</h3>
        <p className="mt-1.5 text-[15px] text-[#506357]">
          Saved on this device so screens stay easy to read.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {TEXT_SCALE_OPTIONS.map((opt) => {
            const active = textScale === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => onTextScaleChange(opt.value)}
                className={`min-h-[72px] rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#315C45] bg-[#315C45] text-white'
                    : 'border-[#D6DFD2] bg-white text-[#25352C] hover:bg-[#E4EDE5]'
                }`}
              >
                <p className="text-[17px] font-semibold">{opt.label}</p>
                <p className={`mt-1 text-[14px] ${active ? 'text-[#E4EDE5]' : 'text-[#506357]'}`}>
                  {opt.sample}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Voice playback speed */}
      <section className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-semibold text-[#25352C]">Voice speed</h3>
            <p className="mt-1.5 text-[15px] text-[#506357]">
              Applies to spoken reminders, medicine guides, and Assistant answers.
            </p>
          </div>
          <button
            type="button"
            onClick={handleTestVoice}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#E4EDE5] px-4 py-2 text-[15px] font-semibold text-[#25352C] hover:bg-[#CFE0D1] cursor-pointer whitespace-nowrap"
          >
            {testingVoice ? (
              <>
                <Square className="h-4 w-4" aria-hidden="true" />
                <span>Stop preview</span>
              </>
            ) : (
              <>
                <Volume2 className="h-5 w-5" aria-hidden="true" />
                <span>Test voice</span>
              </>
            )}
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {SPEED_OPTIONS.map((opt) => {
            const active = Math.abs(speed - opt.value) < 0.01;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => handleSpeedChange(opt.value)}
                className={`min-h-[72px] rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#315C45] bg-[#315C45] text-white'
                    : 'border-[#D6DFD2] bg-white text-[#25352C] hover:bg-[#E4EDE5]'
                }`}
              >
                <p className="text-[17px] font-semibold tabular-nums">{opt.label}</p>
                <p className={`mt-1 text-[14px] ${active ? 'text-[#E4EDE5]' : 'text-[#506357]'}`}>
                  {opt.hint}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Telegram Phone Reminders (kept intact, isolated behind VITE_ENABLE_TELEGRAM_UI) */}
      {TELEGRAM_UI_ENABLED && (
        <section className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-[#315C45]">
              <Send className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-xl font-semibold text-[#25352C]">Telegram phone reminders</h3>
            </div>
            <span className={`text-[14px] font-semibold ${telegramLive ? 'text-[#315C45]' : 'text-[#8A520F]'}`}>
              {telegramLive ? 'Bot connected' : 'Demo Mode'}
            </span>
          </div>

          <p className="mt-2 text-[15px] leading-[1.6] text-[#506357]">
            Receive verified medication reminders straight on a phone with interactive <strong>Taken</strong> / <strong>Not Taken</strong> buttons.
            Bot tokens stay strictly in server environment variables (<code>TELEGRAM_BOT_TOKEN</code>) — never entered here.
          </p>

          {botUrl && (
            <a
              href={botUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#315C45] hover:underline"
            >
              <span>Open @{configStatus?.telegram?.botUsername} in Telegram and tap Start</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}

          <ol className="mt-3 list-decimal space-y-1 pl-5 text-[14px] text-[#506357]">
            <li>Create a free bot with <strong>@BotFather</strong> in Telegram and add <code>TELEGRAM_BOT_TOKEN</code> to server Secrets.</li>
            <li>Send <strong>/start</strong> to your bot — DawaCheck automatically links your phone chat within seconds.</li>
            <li>Or enter your numeric Chat ID below to link manually.</li>
          </ol>

          {configStatus?.telegram?.linked && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#E4EDE5]/70 px-4 py-3 text-[15px]">
              <span className="text-[#25352C]">
                Linked chat: <strong>{configStatus.telegram.chatLabel || 'Paired user'}</strong> ({configStatus.telegram.chatIdMasked})
              </span>
              <button
                type="button"
                onClick={handleDisconnectTelegram}
                disabled={savingTg}
                className="text-[14px] font-semibold text-[#922C2C] hover:underline cursor-pointer"
              >
                Unlink chat
              </button>
            </div>
          )}

          <form onSubmit={handleSaveTelegram} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="tg-chat-id" className="block text-[14px] font-semibold text-[#25352C]">
                  Telegram Chat ID
                </label>
                <input
                  id="tg-chat-id"
                  type="text"
                  inputMode="numeric"
                  value={tgChatId}
                  onChange={(e) => setTgChatId(e.target.value)}
                  placeholder={configStatus?.telegram?.chatIdMasked || 'e.g. 123456789'}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/45 px-4 text-[16px] text-[#25352C]"
                />
              </div>
              <div>
                <label htmlFor="tg-chat-label" className="block text-[14px] font-semibold text-[#25352C]">
                  Label (optional)
                </label>
                <input
                  id="tg-chat-label"
                  type="text"
                  maxLength={80}
                  value={tgLabel}
                  onChange={(e) => setTgLabel(e.target.value)}
                  placeholder="e.g. Amma's phone"
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/45 px-4 text-[16px] text-[#25352C]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2.5 text-[15px] text-[#25352C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={tgAuto}
                  onChange={(e) => setTgAuto(e.target.checked)}
                  className="h-4 w-4 accent-[#315C45]"
                />
                <span>Automatically send scheduled reminders to Telegram</span>
              </label>

              <button
                type="submit"
                disabled={savingTg || (!tgChatId.trim() && !configStatus?.telegram?.linked)}
                className="min-h-[46px] rounded-xl bg-[#315C45] px-5 py-2 text-[15px] font-semibold text-white hover:bg-[#264836] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {savingTg ? 'Saving...' : 'Save Telegram settings'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Read-only connected services */}
      <section className="rounded-2xl border border-[#D6DFD2] bg-[#F7F1E3]/70 p-6">
        <div className="flex items-center gap-2.5 text-[#315C45]">
          <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
          <h3 className="font-display text-xl font-semibold text-[#25352C]">Connected services</h3>
        </div>
        <p className="mt-1.5 text-[14px] text-[#506357]">
          Read-only status. Service keys are configured only in server environment variables, never in the browser.
        </p>

        <dl className="mt-4 divide-y divide-[#D6DFD2] rounded-xl border border-[#D6DFD2] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-[15px]">
            <dt className="font-semibold text-[#25352C]">Local database</dt>
            <dd className="text-[#506357]">
              {configStatus?.database ? `${configStatus.database.engine} (${configStatus.database.file})` : 'SQLite'}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-[15px]">
            <dt className="font-semibold text-[#25352C]">Drug reference lookup</dt>
            <dd className="text-[#315C45]">
              {configStatus?.drugLookup?.enabled ? 'openFDA & NIH RxNorm active' : 'Curated local reference'}
            </dd>
          </div>
          {TELEGRAM_UI_ENABLED && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-[15px]">
              <dt className="font-semibold text-[#25352C]">Telegram Bot reminders</dt>
              <dd className={telegramLive ? 'font-semibold text-[#315C45]' : 'text-[#8A520F]'}>
                {telegramLive
                  ? configStatus?.telegram?.linked
                    ? 'Live & linked'
                    : 'Bot live (awaiting /start)'
                  : 'Demo Mode (simulated preview)'}
              </dd>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-[15px]">
            <dt className="font-semibold text-[#25352C]">Sarvam AI (Document AI, LLM, Bulbul, Saaras)</dt>
            <dd className={sarvamLive ? 'font-semibold text-[#315C45]' : 'text-[#8A520F]'}>
              {sarvamLive ? 'Live API connected' : 'Demo Mode (browser voice + synthetic extraction)'}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-[15px]">
            <dt className="font-semibold text-[#25352C]">Family alerts (Twilio SMS / WhatsApp)</dt>
            <dd className={twilioLive ? 'font-semibold text-[#315C45]' : 'text-[#8A520F]'}>
              {twilioLive ? 'Live delivery connected' : 'Simulated Demo Mode'}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
