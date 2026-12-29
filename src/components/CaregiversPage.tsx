import { type FormEvent, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Plus, Send, Trash2 } from 'lucide-react';
import { api } from '../api';
import type { AlertLogEntry, CaregiverContact, SarvamConfigStatus } from '../types';

interface CaregiversPageProps {
  configStatus: SarvamConfigStatus | null;
  onToast: (message: string) => void;
}

export function CaregiversPage({ configStatus, onToast }: CaregiversPageProps) {
  const [caregivers, setCaregivers] = useState<CaregiverContact[]>([]);
  const [logs, setLogs] = useState<AlertLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const telegramLive = configStatus?.telegram?.mode === 'live';

  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('Family Group');
  const [phone, setPhone] = useState('');
  const [channel, setChannel] = useState<'sms' | 'whatsapp' | 'telegram'>(telegramLive ? 'telegram' : 'whatsapp');
  const [telegramChatId, setTelegramChatId] = useState('');
  const [notifyMissed, setNotifyMissed] = useState(true);
  const [notifyUnanswered, setNotifyUnanswered] = useState(true);
  const [notifyTaken, setNotifyTaken] = useState(false);
  const [consentChecked, setConsentChecked] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [cgRes, logRes] = await Promise.all([api.getCaregivers(), api.getAlertLogs()]);
      setCaregivers(cgRes.caregivers);
      setLogs(logRes.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load caregiver alerts.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Please enter a name for this caregiver or group.');
      return;
    }
    if (channel === 'telegram') {
      if (!/^-?\d{4,20}$/.test(telegramChatId.trim())) {
        setError('Please enter a valid numeric Telegram Chat ID (for example -5390269701).');
        return;
      }
    } else if (!phone.trim()) {
      setError('Please enter a phone number for SMS or WhatsApp alerts.');
      return;
    }
    setAdding(true);
    try {
      await api.addCaregiver({
        name: name.trim(),
        relationship: relationship.trim() || 'Family member',
        phone: phone.trim(),
        channel,
        telegramChatId: channel === 'telegram' ? telegramChatId.trim() : undefined,
        notifyMissed,
        notifyDaily: false,
        notifyTaken,
        notifyUnanswered,
        consentGranted: consentChecked,
      });
      setName('');
      setPhone('');
      setTelegramChatId('');
      setNotifyMissed(true);
      setNotifyUnanswered(true);
      setNotifyTaken(false);
      setConsentChecked(true);
      await loadAll();
      onToast(consentChecked ? 'Authorized caregiver saved.' : 'Caregiver saved (sharing paused).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save caregiver contact.');
    } finally {
      setAdding(false);
    }
  }

  async function handleToggleConsent(cg: CaregiverContact) {
    setError(null);
    setTogglingId(cg.id);
    try {
      await api.updateCaregiverConsent(cg.id, {
        consentGranted: !cg.consentGranted,
      });
      await loadAll();
      onToast(
        !cg.consentGranted
          ? `Sharing enabled for ${cg.name}.`
          : `Sharing paused for ${cg.name}. No alerts will be sent.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update sharing permission.');
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await api.deleteCaregiver(id);
      await loadAll();
      onToast('Caregiver removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove caregiver.');
    }
  }

  async function handleSendTest(
    cg: CaregiverContact,
    mode: 'checkin' | 'unanswered_escalation' = 'checkin',
  ) {
    setError(null);
    setSendingId(`${cg.id}:${mode}`);
    try {
      const res = await api.sendTestAlert(cg.id, mode);
      await loadAll();
      onToast(
        mode === 'unanswered_escalation' && res.result.status === 'sent'
          ? '30-min unanswered escalation sent!'
          : res.result.detail,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send test alert.');
    } finally {
      setSendingId(null);
    }
  }

  async function handleSendDoseReminder() {
    setError(null);
    setSendingReminder(true);
    try {
      const res = await api.sendTestTelegramReminder({});
      await loadAll();
      if (res.result.status === 'sent') {
        onToast(
          res.result.voiceSent
            ? 'Dose reminder sent to Telegram with voice and Taken / Not Taken buttons!'
            : 'Dose reminder sent to Telegram with Taken / Not Taken buttons!',
        );
      } else {
        setError(res.result.detail || 'Could not send Telegram dose reminder.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send Telegram dose reminder.');
    } finally {
      setSendingReminder(false);
    }
  }

  const twilioLive = configStatus?.notifications?.mode === 'live';
  const sarvamLive = configStatus?.sarvam.mode === 'live';

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-[clamp(1.8rem,3vw,2.3rem)] font-semibold text-[#25352C]">
          Family alerts & connected services
        </h2>
        <p className="mt-2 max-w-[68ch] text-[17px] text-[#506357]">
          Keep trusted family members informed when a dose is marked Not Taken, and review which
          live services are enabled on this server.
        </p>
      </div>

      {!twilioLive && !telegramLive && (
        <div className="rounded-2xl bg-[#FBF0DC] px-5 py-4 text-[15px] text-[#8A520F]">
          <span className="font-semibold">Demo Mode for alerts:</span> Configure{' '}
          <code>TELEGRAM_BOT_TOKEN</code> for free live Telegram alerts, or{' '}
          <code>TWILIO_ACCOUNT_SID</code>, <code>TWILIO_AUTH_TOKEN</code>, and a sender number for
          SMS/WhatsApp.
        </div>
      )}
      {!twilioLive && telegramLive && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-[#E4EDE5] px-5 py-4 text-[15px] text-[#25352C] sm:flex-row sm:items-center">
          <div>
            <span className="font-semibold text-[#315C45]">Live Telegram alerts ready:</span> Choose{' '}
            <strong>Telegram</strong> below to send real family alerts via{' '}
            <strong>@{configStatus?.telegram?.botUsername || 'Dawacheckbot'}</strong> for free.
            SMS/WhatsApp remain in Demo Mode unless Twilio is added.
          </div>
          <button
            type="button"
            onClick={handleSendDoseReminder}
            disabled={sendingReminder}
            title="Sends a live medicine reminder with Taken / Not Taken buttons and Bulbul voice audio to the linked Telegram chat"
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[#315C45] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#264836] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{sendingReminder ? 'Sending...' : 'Send dose reminder now'}</span>
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-[#FBEAE8] px-5 py-4 text-[15px] text-[#922C2C]">{error}</div>
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Caregivers list + add form */}
        <section className="space-y-6 lg:col-span-7">
          <div className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
            <h3 className="font-display text-xl font-semibold text-[#25352C]">
              Trusted caregiver contacts
            </h3>

            {loading && caregivers.length === 0 ? (
              <div className="mt-4 h-24 animate-pulse rounded-xl bg-[#F7F1E3]" />
            ) : caregivers.length === 0 ? (
              <p className="mt-3 text-[15px] text-[#506357]">
                No caregiver contacts added yet. Add a family member below to receive missed-dose check-ins.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#D6DFD2]">
                {caregivers.map((cg) => (
                  <div
                    key={cg.id}
                    className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-[17px] font-semibold text-[#25352C]">
                        {cg.name}{' '}
                        <span className="font-normal text-[#506357]">· {cg.relationship}</span>
                      </p>
                      <p className="mt-0.5 text-[14px] text-[#506357] tabular-nums">
                        {cg.channel === 'telegram'
                          ? `Telegram · Chat ID ${cg.telegramChatId || '—'}${cg.phone ? ` · ${cg.phone}` : ''}`
                          : `${cg.phone} · ${cg.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}`}{' '}
                        ·{' '}
                        <span className={cg.consentGranted ? 'font-semibold text-[#315C45]' : 'font-semibold text-[#8A520F]'}>
                          {cg.consentGranted ? 'Authorized' : 'Sharing paused'}
                        </span>
                      </p>
                      <p className="mt-1 text-[13px] text-[#506357]">
                        Alerts:{' '}
                        {[
                          cg.notifyMissed ? 'Not Taken' : null,
                          cg.notifyUnanswered ? 'Unanswered (30m)' : null,
                          cg.notifyTaken ? 'Taken' : null,
                        ]
                          .filter(Boolean)
                          .join(', ') || 'None selected'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleConsent(cg)}
                        disabled={togglingId === cg.id}
                        className="inline-flex min-h-[42px] items-center rounded-xl border border-[#D6DFD2] bg-white px-3.5 py-2 text-[14px] font-semibold text-[#25352C] hover:bg-[#F7F1E3] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {cg.consentGranted ? 'Pause sharing' : 'Allow sharing'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendTest(cg, 'checkin')}
                        disabled={Boolean(sendingId) || !cg.consentGranted}
                        title={!cg.consentGranted ? 'Enable sharing permission first' : 'Send check-in alert'}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#E4EDE5] px-4 py-2 text-[14px] font-semibold text-[#25352C] hover:bg-[#CFE0D1] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <Send className="h-4 w-4" aria-hidden="true" />
                        <span>{sendingId === `${cg.id}:checkin` ? 'Sending...' : 'Test check-in'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendTest(cg, 'unanswered_escalation')}
                        disabled={Boolean(sendingId) || !cg.consentGranted}
                        title={
                          !cg.consentGranted
                            ? 'Enable sharing permission first'
                            : 'Simulate a 30-minute unanswered dose escalation alert'
                        }
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#FBF0DC] px-4 py-2 text-[14px] font-semibold text-[#8A520F] hover:bg-[#F3E2BE] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <Bell className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {sendingId === `${cg.id}:unanswered_escalation`
                            ? 'Sending...'
                            : 'Test unanswered alert'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(cg.id)}
                        aria-label={`Remove ${cg.name}`}
                        className="rounded-xl p-2.5 text-[#506357] hover:bg-[#FBEAE8] hover:text-[#922C2C] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleAdd} className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
            <h3 className="font-display text-xl font-semibold text-[#25352C]">
              Add family member
            </h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-[14px] font-semibold text-[#25352C]">Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Suresh"
                  className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px]"
                />
              </label>
              <label className="block">
                <span className="text-[14px] font-semibold text-[#25352C]">Relationship</span>
                <input
                  type="text"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder="e.g. Son"
                  className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px]"
                />
              </label>
              <label className="block">
                <span className="text-[14px] font-semibold text-[#25352C]">Channel</span>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as 'sms' | 'whatsapp' | 'telegram')}
                  className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px]"
                >
                  <option value="telegram">Telegram {telegramLive ? '(Live, free)' : '(Bot token needed)'}</option>
                  <option value="whatsapp">WhatsApp {twilioLive ? '(Live)' : '(Demo Mode)'}</option>
                  <option value="sms">SMS {twilioLive ? '(Live)' : '(Demo Mode)'}</option>
                </select>
              </label>
              {channel === 'telegram' ? (
                <label className="block">
                  <span className="text-[14px] font-semibold text-[#25352C]">Telegram Group / Chat ID</span>
                  <input
                    type="text"
                    value={telegramChatId}
                    onChange={(e) => setTelegramChatId(e.target.value)}
                    placeholder="e.g. -5390269701"
                    className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px] tabular-nums"
                  />
                  <span className="mt-1 block text-[12px] text-[#506357]">
                    Add @{configStatus?.telegram?.botUsername || 'Dawacheckbot'} to a family group or send{' '}
                    <code>/id</code> to get this number.
                  </span>
                </label>
              ) : null}
              <label className="block">
                <span className="text-[14px] font-semibold text-[#25352C]">
                  Phone number {channel === 'telegram' ? '(optional)' : ''}
                </span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919876543210"
                  className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-3.5 text-[16px] tabular-nums"
                />
              </label>
            </div>
            <div className="mt-4 space-y-2 rounded-xl bg-[#F7F1E3]/50 p-4">
              <p className="text-[14px] font-semibold text-[#25352C]">When to notify this caregiver</p>
              <label className="flex cursor-pointer items-center gap-2.5 text-[14px] text-[#25352C]">
                <input
                  type="checkbox"
                  checked={notifyMissed}
                  onChange={(e) => setNotifyMissed(e.target.checked)}
                  className="h-4 w-4 rounded border-[#315C45] accent-[#315C45]"
                />
                <span>When a dose is marked Not Taken (instant alert)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-[14px] text-[#25352C]">
                <input
                  type="checkbox"
                  checked={notifyUnanswered}
                  onChange={(e) => setNotifyUnanswered(e.target.checked)}
                  className="h-4 w-4 rounded border-[#315C45] accent-[#315C45]"
                />
                <span>When a dose gets no response after 30 minutes (Telegram)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-[14px] text-[#25352C]">
                <input
                  type="checkbox"
                  checked={notifyTaken}
                  onChange={(e) => setNotifyTaken(e.target.checked)}
                  className="h-4 w-4 rounded border-[#315C45] accent-[#315C45]"
                />
                <span>When a dose is confirmed as Taken (peace-of-mind update)</span>
              </label>
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-3 text-[14px] text-[#25352C]">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 h-5 w-5 rounded border-[#315C45] accent-[#315C45]"
              />
              <span>
                I consent to sharing basic dose check-in updates (never my full prescription image)
                with this family member. I can pause sharing anytime.
              </span>
            </label>
            <button
              type="submit"
              disabled={adding}
              className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#315C45] px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-[#264836] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
              <span>{adding ? 'Saving...' : 'Save caregiver'}</span>
            </button>
          </form>
        </section>

        {/* Read-only Connected Services Summary (no API key fields in UI) */}
        <aside className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
            <h3 className="font-display text-xl font-semibold text-[#25352C]">
              Connected services
            </h3>
            <p className="mt-1 text-[14px] text-[#506357]">
              Credentials are managed strictly on the server via Secrets or <code>.env</code>.
            </p>
            <div className="mt-4 divide-y divide-[#D6DFD2] text-[15px]">
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-[#25352C]">SQLite local storage</p>
                  <p className="text-[13px] text-[#506357]">{configStatus?.database?.file || 'data/dawacheck.db'}</p>
                </div>
                <span className="text-[14px] font-semibold text-[#315C45] whitespace-nowrap">Active</span>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-[#25352C]">openFDA & NIH RxNorm</p>
                  <p className="text-[13px] text-[#506357]">Public drug label reference</p>
                </div>
                <span className="text-[14px] font-semibold text-[#315C45] whitespace-nowrap">Live</span>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-[#25352C]">Sarvam Document AI</p>
                  <p className="text-[13px] text-[#506357]">
                    {configStatus?.sarvam.services.documentAi.model || 'sarvam-vision-v1'}
                  </p>
                </div>
                <span
                  className={`text-[14px] font-semibold whitespace-nowrap ${
                    sarvamLive ? 'text-[#315C45]' : 'text-[#8A520F]'
                  }`}
                >
                  {sarvamLive ? 'Live' : 'Demo Mode'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-[#25352C]">Sarvam LLM</p>
                  <p className="text-[13px] text-[#506357]">
                    {configStatus?.sarvam.services.llm.model || 'sarvam-105b'}
                  </p>
                </div>
                <span
                  className={`text-[14px] font-semibold whitespace-nowrap ${
                    sarvamLive ? 'text-[#315C45]' : 'text-[#8A520F]'
                  }`}
                >
                  {sarvamLive ? 'Live' : 'Demo Mode'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-[#25352C]">Sarvam Bulbul TTS</p>
                  <p className="text-[13px] text-[#506357]">
                    {configStatus?.sarvam.services.bulbulTts.model || 'bulbul:v3'}
                  </p>
                </div>
                <span
                  className={`text-[14px] font-semibold whitespace-nowrap ${
                    sarvamLive ? 'text-[#315C45]' : 'text-[#8A520F]'
                  }`}
                >
                  {sarvamLive ? 'Live' : 'Browser fallback'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-[#25352C]">Sarvam Saaras STT</p>
                  <p className="text-[13px] text-[#506357]">
                    {configStatus?.sarvam.services.saarasStt.model || 'saaras:v4'}
                  </p>
                </div>
                <span
                  className={`text-[14px] font-semibold whitespace-nowrap ${
                    sarvamLive ? 'text-[#315C45]' : 'text-[#8A520F]'
                  }`}
                >
                  {sarvamLive ? 'Live' : 'Demo Mode'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-[#25352C]">Telegram Bot</p>
                  <p className="text-[13px] text-[#506357]">
                    {telegramLive
                      ? `@${configStatus?.telegram?.botUsername || 'Dawacheckbot'} · Family alerts`
                      : 'Free real-time caregiver alerts'}
                  </p>
                </div>
                <span
                  className={`text-[14px] font-semibold whitespace-nowrap ${
                    telegramLive ? 'text-[#315C45]' : 'text-[#8A520F]'
                  }`}
                >
                  {telegramLive ? 'Live' : 'Not configured'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-[#25352C]">Twilio SMS / WhatsApp</p>
                  <p className="text-[13px] text-[#506357]">Missed-dose caregiver alerts</p>
                </div>
                <span
                  className={`text-[14px] font-semibold whitespace-nowrap ${
                    twilioLive ? 'text-[#315C45]' : 'text-[#8A520F]'
                  }`}
                >
                  {twilioLive ? 'Live' : 'Demo Mode'}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-[#315C45]" aria-hidden="true" />
              <h3 className="font-display text-xl font-semibold text-[#25352C]">Recent alert log</h3>
            </div>
            {logs.length === 0 ? (
              <p className="mt-3 text-[14px] text-[#506357]">
                No alerts sent yet. Try clicking “Test check-in” or marking a reminder Not Taken.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {logs.slice(0, 6).map((log) => (
                  <div key={log.id} className="rounded-xl bg-[#F7F1E3]/70 p-3.5 text-[14px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#25352C]">
                        {log.caregiverName} · {log.channel.toUpperCase()}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[13px] font-semibold ${
                          log.status === 'failed'
                            ? 'text-[#922C2C]'
                            : log.status === 'simulated'
                              ? 'text-[#8A520F]'
                              : 'text-[#315C45]'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {log.status === 'simulated'
                            ? 'Simulated'
                            : log.status === 'sent'
                              ? 'Sent'
                              : log.status}
                        </span>
                      </span>
                    </div>
                    <p className="mt-1 text-[#506357]">{log.message}</p>
                    <p className="mt-1 text-[12px] text-[#506357]">
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
