import { Mic, X } from 'lucide-react';
import { useState } from 'react';
import type { MedicineItem, SupportedLang } from '../types';
import { VoiceAgentPanel } from './VoiceAgentPanel';

interface VoiceDockProps {
  medicines: MedicineItem[];
  language: SupportedLang;
  playingId: string | null;
  onSpeakText: (id: string, text: string) => void;
  onStopAudio: () => void;
  onDataChanged: () => Promise<void>;
  onToast: (message: string) => void;
}

export function VoiceDock({
  medicines,
  language,
  playingId,
  onSpeakText,
  onStopAudio,
  onDataChanged,
  onToast,
}: VoiceDockProps) {
  const [open, setOpen] = useState(false);

  function handleClose() {
    onStopAudio();
    setOpen(false);
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Talk to DawaCheck Voice Agent"
          className="fixed bottom-20 right-4 z-40 inline-flex min-h-[56px] items-center gap-2.5 rounded-full bg-[#315C45] px-5 py-3 text-[16px] font-semibold text-white shadow-lg transition-colors hover:bg-[#264836] cursor-pointer lg:bottom-6 lg:right-6 whitespace-nowrap"
        >
          <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>Talk</span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="voice-dock-title"
          className="fixed inset-0 z-50 flex justify-end bg-[#25352C]/45 backdrop-blur-[1px]"
        >
          <button
            type="button"
            aria-label="Close voice panel backdrop"
            onClick={handleClose}
            className="hidden flex-1 cursor-default sm:block"
          />
          <div className="flex h-full w-full max-w-[460px] flex-col bg-[#F7F1E3] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#D6DFD2] bg-white px-5 py-4">
              <div>
                <h2 id="voice-dock-title" className="font-display text-xl font-semibold text-[#25352C]">
                  Talk to DawaCheck
                </h2>
                <p className="text-[13px] text-[#506357]">
                  Voice agent · English, Hindi & Telugu
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close voice agent"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#D6DFD2] text-[#25352C] hover:bg-[#E4EDE5] cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <VoiceAgentPanel
                medicines={medicines}
                language={language}
                playingId={playingId}
                onSpeakText={onSpeakText}
                onStopAudio={onStopAudio}
                onDataChanged={onDataChanged}
                onToast={onToast}
                compact
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
