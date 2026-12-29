import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellPlus,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mic,
  Send,
  ShieldCheck,
  Square,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import { getStrings } from '../i18n';
import type {
  AgentPendingAction,
  AgentTurnResponse,
  MedicineItem,
  SupportedLang,
} from '../types';

interface VoiceAgentPanelProps {
  medicines: MedicineItem[];
  language: SupportedLang;
  initialMedicineHint?: string | null;
  playingId: string | null;
  onSpeakText: (id: string, text: string) => void;
  onStopAudio: () => void;
  onDataChanged: () => Promise<void>;
  onToast: (message: string) => void;
  compact?: boolean;
}

interface ConversationTurn {
  id: string;
  userText: string;
  response: AgentTurnResponse;
}

const SAMPLE_PROMPTS: Record<SupportedLang, string[]> = {
  en: [
    'What medicines do I need to take tonight?',
    'Remind me in 10 minutes',
    'What is Metformin ER used for?',
    'Notify my caregiver',
    'Should I stop taking Lisinopril?',
  ],
  hi: [
    'आज रात मुझे कौन सी दवाइयाँ लेनी हैं?',
    '10 मिनट बाद रिमाइंडर सेट करो',
    'Metformin ER का सामान्य उपयोग क्या है?',
    'मेरे परिवार को संदेश भेजो',
    'क्या मुझे Lisinopril बंद कर देनी चाहिए?',
  ],
  te: [
    'ఈ రాత్రి నేను ఏ మందులు వేసుకోవాలి?',
    '10 నిమిషాల్లో రిమైండర్ సెట్ చేయండి',
    'Metformin ER సాధారణంగా ఎందుకు వాడతారు?',
    'నా కుటుంబానికి సందేశం పంపండి',
    'నేను Lisinopril ఆపేయాలా?',
  ],
  ta: [
    'இன்று இரவு நான் எந்த மருந்துகள் எடுக்க வேண்டும்?',
    '10 நிமிடங்களில் நினைவூட்டல் அமை',
    'Metformin ER பொதுவாக எதற்குப் பயன்படுகிறது?',
    'என் குடும்பத்தினருக்குச் செய்தி அனுப்பு',
    'நான் Lisinopril நிறுத்தலாமா?',
  ],
  kn: [
    'ಇಂದು ರಾತ್ರಿ ನಾನು ಯಾವ ಔಷಧಿಗಳನ್ನು ತೆಗೆದುಕೊಳ್ಳಬೇಕು?',
    '10 ನಿಮಿಷಗಳಲ್ಲಿ ಜ್ಞಾಪನೆ ಇಡು',
    'Metformin ER ಸಾಮಾನ್ಯವಾಗಿ ಏಕೆ ಬಳಸುತ್ತಾರೆ?',
    'ನನ್ನ ಕುಟುಂಬಕ್ಕೆ ಸಂದೇಶ ಕಳುಹಿಸಿ',
    'ನಾನು Lisinopril ನಿಲ್ಲಿಸಬಹುದೇ?',
  ],
  ml: [
    'ഇന്ന് രാത്രി ഞാൻ ഏതൊക്കെ മരുന്നുകൾ കഴിക്കണം?',
    '10 മിനിറ്റിനുള്ളിൽ ഓർമ്മപ്പെടുത്തൽ സജ്ജമാക്കൂ',
    'Metformin ER സാധാരണയായി എന്തിനാണ് ഉപയോഗിക്കുന്നത്?',
    'എന്റെ കുടുംബത്തിന് സന്ദേശം അയയ്ക്കൂ',
    'ഞാൻ Lisinopril നിർത്തണമോ?',
  ],
  mr: [
    'आज रात्री मला कोणती औषधे घ्यायची आहेत?',
    '10 मिनिटांनी स्मरणपत्र सेट करा',
    'Metformin ER सामान्यतः कशासाठी वापरतात?',
    'माझ्या कुटुंबाला संदेश पाठवा',
    'मी Lisinopril बंद करू का?',
  ],
  bn: [
    'আজ রাতে আমাকে কোন ওষুধগুলো খেতে হবে?',
    '10 মিনিট পর রিমাইন্ডার দাও',
    'Metformin ER সাধারণত কী কাজে ব্যবহৃত হয়?',
    'আমার পরিবারকে বার্তা পাঠাও',
    'আমি কি Lisinopril বন্ধ করব?',
  ],
};

function isSafeHttpsUrl(url: string | undefined): url is string {
  return typeof url === 'string' && url.startsWith('https://');
}

function getActionIcon(toolName: AgentPendingAction['toolName']) {
  if (toolName === 'prepare_reminder') return BellPlus;
  if (toolName === 'notify_caregiver') return Users;
  return CheckCircle2;
}

export function VoiceAgentPanel({
  medicines,
  language,
  initialMedicineHint,
  playingId,
  onSpeakText,
  onStopAudio,
  onDataChanged,
  onToast,
  compact = false,
}: VoiceAgentPanelProps) {
  const t = getStrings(language);
  const [message, setMessage] = useState('');
  const [medicineHint, setMedicineHint] = useState<string>(initialMedicineHint || '');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [pendingActions, setPendingActions] = useState<AgentPendingAction[]>([]);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (initialMedicineHint) {
      setMedicineHint(initialMedicineHint);
    }
  }, [initialMedicineHint]);

  const loadPendingActions = useCallback(async () => {
    try {
      const res = await api.getPendingAgentActions();
      setPendingActions(res.actions);
    } catch {
      // Non-blocking restore
    }
  }, []);

  useEffect(() => {
    loadPendingActions();
  }, [loadPendingActions]);

  useEffect(() => {
    return () => {
      try {
        recorderRef.current?.stop();
      } catch {
        // Ignore teardown errors
      }
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  async function sendToAgent(textToSend: string) {
    const cleaned = textToSend.trim();
    if (cleaned.length < 2) {
      setError('Please speak or type a short request first.');
      return;
    }
    setError(null);
    setSubmitting(true);
    setVoiceStatus('Checking your records…');
    const lastTurn = turns[0]?.response;
    try {
      const response = await api.sendAgentMessage({
        message: cleaned,
        language,
        medicineHint: medicineHint || undefined,
        recentContext: lastTurn
          ? {
              lastMedicineName: lastTurn.medicineName || undefined,
              lastTool: lastTurn.toolUsed,
            }
          : undefined,
      });
      const turnId = `agent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setTurns((prev) => [{ id: turnId, userText: cleaned, response }, ...prev]);
      setMessage('');
      setVoiceStatus(null);

      if (response.pendingAction) {
        setPendingActions((prev) => [
          response.pendingAction!,
          ...prev.filter((a) => a.id !== response.pendingAction!.id),
        ]);
      }

      if (autoSpeak && response.answer) {
        onSpeakText(turnId, response.answer);
      }
    } catch (err) {
      setVoiceStatus(null);
      setError(err instanceof Error ? err.message : 'Unable to reach DawaCheck Voice Agent.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    sendToAgent(message);
  }

  async function handleToggleRecording() {
    setError(null);
    setVoiceStatus(null);

    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    // Stop any current playback before listening so mic does not capture agent voice
    onStopAudio();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Voice recording is not supported in this browser. Please type your request below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 250) {
          setVoiceStatus('No speech detected. Tap the microphone and try again.');
          return;
        }
        setTranscribing(true);
        setVoiceStatus('Transcribing your voice…');
        try {
          const res = await api.transcribeVoice(blob, language);
          if (res.transcript && res.transcript.trim().length >= 2) {
            const spokenText = res.transcript.trim();
            setMessage(spokenText);
            setTranscribing(false);
            await sendToAgent(spokenText);
            return;
          }
          setVoiceStatus(
            res.note || 'Could not hear clear speech. Please try again or type your request below.',
          );
        } catch (err) {
          setVoiceStatus(null);
          setError(err instanceof Error ? err.message : 'Voice transcription failed. Please type below.');
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      setRecording(true);
      setVoiceStatus('Listening… Tap Stop when finished speaking.');
    } catch {
      setError('Microphone permission was denied. Please allow microphone access or type your request below.');
    }
  }

  async function handleActionDecision(action: AgentPendingAction, decision: 'confirm' | 'cancel') {
    setConfirmingId(action.id);
    setError(null);
    try {
      const res = await api.confirmAgentAction({ actionId: action.id, decision });
      setPendingActions((prev) => prev.filter((a) => a.id !== action.id));
      onToast(res.message);
      await onDataChanged();
      if (autoSpeak && res.message) {
        onSpeakText(`confirm-${action.id}`, res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete that action.');
      await loadPendingActions();
    } finally {
      setConfirmingId(null);
    }
  }

  const samples = SAMPLE_PROMPTS[language] ?? SAMPLE_PROMPTS.en;

  const uniqueMedNames = Array.from(new Set(medicines.map((m) => m.name).filter(Boolean)));
  const busy = submitting || transcribing;

  return (
    <div className={compact ? 'space-y-4' : 'space-y-6'}>
      {/* Voice-first composer */}
      <section
        className={`rounded-2xl border border-[#D6DFD2] bg-white ${
          compact ? 'space-y-4 p-4' : 'space-y-5 p-5 sm:p-6'
        }`}
      >
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <button
            type="button"
            onClick={handleToggleRecording}
            disabled={busy}
            aria-label={recording ? 'Stop recording and send' : 'Tap to speak to DawaCheck'}
            className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
              compact ? 'h-16 w-16' : 'h-20 w-20'
            } ${
              recording
                ? 'bg-[#922C2C] text-white hover:bg-[#7A2424]'
                : 'bg-[#315C45] text-white hover:bg-[#264836]'
            }`}
          >
            {transcribing ? (
              <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
            ) : recording ? (
              <Square className="h-7 w-7" aria-hidden="true" />
            ) : (
              <Mic className={compact ? 'h-7 w-7' : 'h-9 w-9'} aria-hidden="true" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-semibold text-[#25352C] sm:text-xl">
              {recording
                ? 'Listening… tap stop to send'
                : transcribing
                  ? 'Transcribing speech…'
                  : submitting
                    ? 'Checking your medicines…'
                    : 'Tap the microphone to talk'}
            </p>
            <p className="mt-1 text-[14px] text-[#506357] sm:text-[15px]">
              Ask about tonight’s schedule, set a reminder, mark a dose, explain a medicine, or notify a caregiver.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (autoSpeak) onStopAudio();
              setAutoSpeak((v) => !v);
            }}
            aria-pressed={autoSpeak}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-[14px] font-semibold cursor-pointer whitespace-nowrap ${
              autoSpeak
                ? 'border-[#315C45] bg-[#E4EDE5] text-[#25352C]'
                : 'border-[#D6DFD2] bg-white text-[#506357]'
            }`}
          >
            {autoSpeak ? (
              <Volume2 className="h-4 w-4 text-[#315C45]" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{autoSpeak ? 'Voice reply on' : 'Voice reply off'}</span>
          </button>
        </div>

        {!compact && uniqueMedNames.length > 0 && (
          <div className="max-w-sm">
            <label htmlFor="agent-med-select" className="block text-[14px] font-semibold text-[#25352C]">
              Medicine focus (optional)
            </label>
            <select
              id="agent-med-select"
              value={medicineHint}
              onChange={(e) => setMedicineHint(e.target.value)}
              className="mt-1 min-h-[46px] w-full rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/45 px-3.5 text-[15px] text-[#25352C] cursor-pointer"
            >
              <option value="">Detect automatically</option>
              {uniqueMedNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <label htmlFor={compact ? 'dock-agent-input' : 'page-agent-input'} className="sr-only">
              Type a message for DawaCheck Voice Agent
            </label>
            <input
              id={compact ? 'dock-agent-input' : 'page-agent-input'}
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t.ask.placeholder}
              className="min-h-[50px] flex-1 rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/45 px-4 text-[16px] text-[#25352C] placeholder:text-[#506357]/80"
            />
            <button
              type="submit"
              disabled={busy || !message.trim()}
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-[#315C45] px-5 py-2.5 text-[16px] font-semibold text-white hover:bg-[#264836] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{t.ask.send}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-[#506357]">Try:</span>
            {(compact ? samples.slice(0, 3) : samples).map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setMessage(sample);
                  sendToAgent(sample);
                }}
                disabled={busy}
                className="rounded-lg bg-[#F7F1E3] px-3 py-1.5 text-left text-[13px] font-medium text-[#315C45] hover:bg-[#E4EDE5] cursor-pointer disabled:opacity-50"
              >
                {sample}
              </button>
            ))}
          </div>
        </form>

        {voiceStatus && (
          <p role="status" className="rounded-xl bg-[#F7F1E3] px-4 py-2.5 text-[14px] text-[#25352C]">
            {voiceStatus}
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-[#FBEAE8] px-4 py-2.5 text-[14px] text-[#922C2C]">
            {error}
          </p>
        )}
      </section>

      {/* Pending Confirmation Actions (always require explicit user approval) */}
      {pendingActions.length > 0 && (
        <section className="space-y-3" aria-label="Pending confirmations">
          {pendingActions.map((action) => {
            const Icon = getActionIcon(action.toolName);
            const working = confirmingId === action.id;
            return (
              <div
                key={action.id}
                className="rounded-2xl border border-[#C9913B] bg-[#FBF0DC] p-5"
              >
                <div className="flex items-start gap-3">
                  <Icon className="mt-0.5 h-6 w-6 shrink-0 text-[#8A520F]" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-[#8A520F]">
                      Confirmation required
                    </p>
                    <h3 className="mt-0.5 font-display text-lg font-semibold text-[#25352C]">
                      {action.summary}
                    </h3>
                    {action.detail && (
                      <p className="mt-1 text-[14px] text-[#506357]">{action.detail}</p>
                    )}
                    <div className="mt-4 flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => handleActionDecision(action, 'confirm')}
                        className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#315C45] px-5 py-2 text-[15px] font-semibold text-white hover:bg-[#264836] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>{working ? 'Saving…' : 'Confirm'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => handleActionDecision(action, 'cancel')}
                        className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#922C2C]/35 bg-white px-5 py-2 text-[15px] font-semibold text-[#922C2C] hover:bg-[#FBEAE8] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Conversation history */}
      {turns.length === 0 ? (
        !compact && (
          <div className="rounded-2xl border border-[#D6DFD2] bg-white p-8 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-[#315C45]" aria-hidden="true" />
            <p className="mt-3 text-[17px] font-medium text-[#25352C]">
              Actions always ask your permission first
            </p>
            <p className="mx-auto mt-1.5 max-w-[54ch] text-[15px] text-[#506357]">
              DawaCheck reads your verified prescriptions and schedule directly from the database.
              Reminders, dose logs, and caregiver updates never run until you tap Confirm.
            </p>
          </div>
        )
      ) : (
        <div className="space-y-4">
          {turns.map((turn) => {
            const isPlaying = playingId === turn.id;
            const isSafety = turn.response.safetyFlag;
            const safeUrl = isSafeHttpsUrl(turn.response.sourceUrl) ? turn.response.sourceUrl : null;
            return (
              <article
                key={turn.id}
                className={`space-y-3.5 rounded-2xl border ${compact ? 'p-4' : 'p-6'} ${
                  isSafety
                    ? 'border-[#E6C88C] bg-[#FBF0DC]'
                    : 'border-[#D6DFD2] bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <p className={`text-[12px] font-semibold tabular-nums ${isSafety ? 'text-[#8A520F]' : 'text-[#506357]'}`}>
                      {turn.response.toolLabel} · {turn.response.latencyMs} ms
                    </p>
                    <h3 className="mt-0.5 font-display text-lg font-semibold text-[#25352C]">
                      “{turn.userText}”
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (isPlaying) {
                        onStopAudio();
                      } else {
                        onSpeakText(turn.id, turn.response.answer);
                      }
                    }}
                    className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-[14px] font-semibold cursor-pointer whitespace-nowrap ${
                      isSafety
                        ? 'bg-white text-[#8A520F] hover:bg-[#F7F1E3]'
                        : 'bg-[#E4EDE5] text-[#25352C] hover:bg-[#CFE0D1]'
                    }`}
                  >
                    {isPlaying ? (
                      <>
                        <Square className="h-4 w-4" aria-hidden="true" />
                        <span>{t.actions.stopAudio}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t.actions.listen}</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-start gap-2.5">
                  {isSafety && (
                    <AlertTriangle className="mt-1 h-5 w-5 shrink-0 text-[#8A520F]" aria-hidden="true" />
                  )}
                  <p className="text-[16px] leading-[1.6] text-[#25352C]">{turn.response.answer}</p>
                </div>

                {turn.response.items && turn.response.items.length > 0 && (
                  <ul className="divide-y divide-[#D6DFD2] rounded-xl border border-[#D6DFD2] bg-[#F7F1E3]/40 px-4">
                    {turn.response.items.map((item, idx) => (
                      <li key={`${turn.id}-item-${idx}`} className="py-2.5 text-[14px]">
                        <p className="font-semibold text-[#25352C]">{item.label}</p>
                        {item.meta && <p className="text-[#506357]">{item.meta}</p>}
                      </li>
                    ))}
                  </ul>
                )}

                {turn.response.whyPrescribedNote && (
                  <div className={`rounded-xl px-3.5 py-2.5 text-[14px] ${isSafety ? 'bg-white/75 text-[#25352C]' : 'bg-[#F7F1E3]/80 text-[#506357]'}`}>
                    {turn.response.whyPrescribedNote}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-2.5 text-[13px] text-[#506357]">
                  <span>{turn.response.sourceName}</span>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#315C45] hover:underline"
                    >
                      <span>View reference</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
