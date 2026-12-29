/**
 * Gentle client-side chime using the Web Audio API (no external audio files)
 * and optional browser Notification API helpers for open-tab medication alarms.
 */

let audioUnlocked = false;

export function unlockAlarmAudio(): void {
  if (audioUnlocked || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.01);
    setTimeout(() => ctx.close().catch(() => {}), 80);
    audioUnlocked = true;
  } catch {
    // Will retry on next interaction
  }
}

export function playGentleChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // calm C5 - E5 - G5 chime
    const start = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start + idx * 0.22);

      gain.gain.setValueAtTime(0.0001, start + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.14, start + idx * 0.22 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + idx * 0.22 + 0.55);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start + idx * 0.22);
      osc.stop(start + idx * 0.22 + 0.6);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1800);
  } catch {
    // AudioContext blocked until user gesture — fail silently
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function showBrowserReminderNotification(title: string, body: string, tag?: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      tag: tag || `dawacheck-reminder-${Date.now()}`,
    });
  } catch {
    // Ignore notification restrictions in sandboxed iframes
  }
}
