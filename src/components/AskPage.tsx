import { getStrings } from '../i18n';
import type { MedicineItem, SupportedLang } from '../types';
import { VoiceAgentPanel } from './VoiceAgentPanel';

interface AskPageProps {
  medicines: MedicineItem[];
  language: SupportedLang;
  initialMedicineHint?: string | null;
  playingId: string | null;
  onSpeakText: (id: string, text: string) => void;
  onStopAudio: () => void;
  onDataChanged: () => Promise<void>;
  onToast: (message: string) => void;
}

export function AskPage({
  medicines,
  language,
  initialMedicineHint,
  playingId,
  onSpeakText,
  onStopAudio,
  onDataChanged,
  onToast,
}: AskPageProps) {
  const t = getStrings(language);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h2 className="font-display text-[clamp(1.8rem,3vw,2.3rem)] font-semibold text-[#25352C]">
          {t.ask.title}
        </h2>
        <p className="mt-2 max-w-[66ch] text-[17px] leading-[1.6] text-[#506357]">
          {t.ask.subtitle}
        </p>
      </div>

      <VoiceAgentPanel
        medicines={medicines}
        language={language}
        initialMedicineHint={initialMedicineHint}
        playingId={playingId}
        onSpeakText={onSpeakText}
        onStopAudio={onStopAudio}
        onDataChanged={onDataChanged}
        onToast={onToast}
      />
    </div>
  );
}
