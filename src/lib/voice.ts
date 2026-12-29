import { api } from '../api';
import type { SupportedLang } from '../types';

let activeAudio: HTMLAudioElement | null = null;

export function getVoiceSpeed(): number {
  if (typeof window === 'undefined') return 0.9;
  const raw = Number(window.localStorage.getItem('dawacheck_voice_rate') || '0.9');
  if (Number.isNaN(raw) || raw < 0.7 || raw > 1.2) return 0.9;
  return raw;
}

export function setVoiceSpeed(rate: number) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem('dawacheck_voice_rate', String(rate));
  }
}

export function stopAllVoicePlayback() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function playSpokenReminder(
  text: string,
  language: SupportedLang,
  onEnd?: () => void,
): Promise<{ mode: 'live_sarvam' | 'demo_browser_tts'; note: string; autoplayBlocked?: boolean }> {
  stopAllVoicePlayback();

  const res = await api.generateVoice(text, language);
  const rate = getVoiceSpeed();

  if (res.audioBase64 && res.mimeType) {
    const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
    audio.playbackRate = rate;
    activeAudio = audio;
    audio.onended = () => {
      activeAudio = null;
      onEnd?.();
    };
    audio.onerror = () => {
      activeAudio = null;
      onEnd?.();
    };
    try {
      await audio.play();
      return { mode: res.mode, note: res.note, autoplayBlocked: false };
    } catch (err) {
      activeAudio = null;
      onEnd?.();
      const name = err instanceof Error ? err.name : '';
      const isAutoplay = name === 'NotAllowedError' || /interact|autoplay|allowed/i.test(String(err));
      if (isAutoplay) {
        return {
          mode: res.mode,
          note: 'Your browser paused automatic voice playback. Tap “Play voice reminder” to listen.',
          autoplayBlocked: true,
        };
      }
      throw err;
    }
  }

  // Browser Web Speech fallback for clearly labelled Demo Mode
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = res.languageCode;
    utterance.rate = rate;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === res.languageCode.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(res.languageCode.slice(0, 2).toLowerCase()));
    if (preferred) {
      utterance.voice = preferred;
    }

    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
  } else {
    onEnd?.();
  }

  return { mode: 'demo_browser_tts', note: res.note, autoplayBlocked: false };
}
