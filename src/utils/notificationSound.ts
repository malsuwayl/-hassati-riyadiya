export type AudioUnlockState = 'running' | 'suspended' | 'uninitialized' | 'unsupported';

export interface NotificationEnvStatus {
  isIframe: boolean;
  isStandalone: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  notificationSupported: boolean;
  permission: NotificationPermission | 'unsupported';
  audioState: AudioUnlockState;
  canBrowserNotify: boolean;
}

let audioCtx: AudioContext | null = null;
const audioListeners = new Set<(state: AudioUnlockState) => void>();

function notifyAudioListeners() {
  const current = getAudioState();
  audioListeners.forEach((cb) => {
    try {
      cb(current);
    } catch {
      // ignore listener errors
    }
  });
}

export function getAudioState(): AudioUnlockState {
  if (typeof window === 'undefined') return 'unsupported';
  const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return 'unsupported';
  if (!audioCtx) return 'uninitialized';
  return audioCtx.state === 'running' ? 'running' : 'suspended';
}

export function subscribeAudioStatus(cb: (state: AudioUnlockState) => void): () => void {
  audioListeners.add(cb);
  return () => {
    audioListeners.delete(cb);
  };
}

async function ensureAudioContext(): Promise<AudioContext | null> {
  if (typeof window === 'undefined') return null;
  const AudioContextClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;

  if (!audioCtx) {
    audioCtx = new AudioContextClass();
    audioCtx.onstatechange = () => {
      notifyAudioListeners();
    };
  }

  if (audioCtx.state === 'suspended') {
    try {
      await audioCtx.resume();
    } catch {
      // Browser blocked resume outside user gesture
    }
  }

  notifyAudioListeners();
  return audioCtx;
}

export async function unlockAudioAndSpeech(): Promise<boolean> {
  try {
    const ctx = await ensureAudioContext();
    if (ctx && ctx.state === 'running') {
      // Play a 1-sample silent buffer so iOS Safari permanently unlocks audio output
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }

    notifyAudioListeners();
    return ctx?.state === 'running';
  } catch {
    return false;
  }
}

let autoUnlockerAttached = false;

export function attachAutoAudioUnlocker(): () => void {
  if (typeof window === 'undefined' || autoUnlockerAttached) {
    return () => {};
  }
  autoUnlockerAttached = true;

  const handleFirstGesture = async () => {
    const unlocked = await unlockAudioAndSpeech();
    if (unlocked) {
      cleanup();
    }
  };

  const cleanup = () => {
    window.removeEventListener('pointerdown', handleFirstGesture, true);
    window.removeEventListener('touchstart', handleFirstGesture, true);
    window.removeEventListener('keydown', handleFirstGesture, true);
  };

  window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
  window.addEventListener('touchstart', handleFirstGesture, { capture: true, passive: true });
  window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });

  return () => {
    autoUnlockerAttached = false;
    cleanup();
  };
}

export function getNotificationEnvironmentStatus(): NotificationEnvStatus {
  if (typeof window === 'undefined') {
    return {
      isIframe: false,
      isStandalone: false,
      isIOS: false,
      isAndroid: false,
      notificationSupported: false,
      permission: 'unsupported',
      audioState: 'unsupported',
      canBrowserNotify: false,
    };
  }

  let isIframe = false;
  try {
    isIframe = window.self !== window.top;
  } catch {
    isIframe = true;
  }

  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);

  const notificationSupported = 'Notification' in window;
  const permission: NotificationPermission | 'unsupported' = notificationSupported
    ? Notification.permission
    : 'unsupported';

  const audioState = getAudioState();
  const canBrowserNotify = !isIframe && notificationSupported && permission === 'granted';

  return {
    isIframe,
    isStandalone,
    isIOS,
    isAndroid,
    notificationSupported,
    permission,
    audioState,
    canBrowserNotify,
  };
}

export async function playSchoolBellSound(
  type: 'start' | 'end' | 'pre' = 'start'
): Promise<boolean> {
  try {
    const ctx = await ensureAudioContext();
    if (!ctx || ctx.state !== 'running') {
      return false;
    }

    const now = ctx.currentTime;

    if (type === 'pre') {
      const frequencies = [659.25, 880];
      frequencies.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.25);
        gain.gain.setValueAtTime(0.32, now + idx * 0.25);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.25 + 0.85);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.25);
        osc.stop(now + idx * 0.25 + 0.85);
      });
    } else if (type === 'start') {
      const chimeNotes = [523.25, 659.25, 783.99, 1046.5];
      chimeNotes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.2);
        gain.gain.setValueAtTime(0.42, now + idx * 0.2);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.2 + 1.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.2);
        osc.stop(now + idx * 0.2 + 1.2);
      });
    } else {
      const chimeNotes = [1046.5, 783.99, 659.25, 523.25];
      chimeNotes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.22);
        gain.gain.setValueAtTime(0.42, now + idx * 0.22);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.22 + 1.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.22);
        osc.stop(now + idx * 0.22 + 1.4);
      });
    }

    return true;
  } catch (e) {
    console.warn('Audio Context blocked or unavailable:', e);
    return false;
  }
}

export function speakArabicAnnouncement(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ar-SA';
    utterance.rate = 0.95;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const arVoice = voices.find((v) => v.lang.startsWith('ar'));
    if (arVoice) {
      utterance.voice = arVoice;
    }

    window.speechSynthesis.speak(utterance);
  } catch (e) {
    console.warn('Speech Synthesis error:', e);
  }
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported' | 'iframe-blocked'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }

  let isIframe = false;
  try {
    isIframe = window.self !== window.top;
  } catch {
    isIframe = true;
  }

  if (Notification.permission === 'granted') {
    return 'granted';
  }

  try {
    const perm = await Notification.requestPermission();
    if (perm === 'default' && isIframe) {
      return 'iframe-blocked';
    }
    return perm;
  } catch {
    return isIframe ? 'iframe-blocked' : 'denied';
  }
}

async function getReadyServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const reg = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
    ]);
    return reg;
  } catch {
    return null;
  }
}

export async function sendBrowserNotification(title: string, body: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    dir: 'rtl',
    lang: 'ar',
    tag: `period-alert-${Date.now()}`,
    renotify: true,
    vibrate: [200, 100, 200],
  };

  // ServiceWorkerRegistration.showNotification works across Android Chrome, PWAs, and Desktop
  try {
    const swReg = await getReadyServiceWorkerRegistration();
    if (swReg && typeof swReg.showNotification === 'function') {
      await swReg.showNotification(title, options);
      return true;
    }
  } catch {
    // Fallback to Notification constructor below
  }

  try {
    const notif = new Notification(title, options);
    notif.onclick = () => {
      try {
        window.focus();
        notif.close();
      } catch {
        // ignore
      }
    };
    setTimeout(() => notif.close(), 10000);
    return true;
  } catch (e) {
    console.warn('Failed to dispatch browser notification:', e);
    return false;
  }
}

export async function triggerFullPeriodAlert(
  title: string,
  message: string,
  alertType: 'start' | 'end' | 'pre',
  options: {
    enableSound?: boolean;
    enableTTS?: boolean;
    enableBrowser?: boolean;
  } = {}
): Promise<{ soundPlayed: boolean; browserNotified: boolean }> {
  const { enableSound = true, enableTTS = true, enableBrowser = true } = options;

  let soundPlayed = false;
  if (enableSound) {
    soundPlayed = await playSchoolBellSound(alertType);
  }

  if (enableTTS) {
    speakArabicAnnouncement(`${title}. ${message}`);
  }

  let browserNotified = false;
  if (enableBrowser) {
    browserNotified = await sendBrowserNotification(title, message);
  }

  if (typeof window !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([220, 100, 220, 100, 320]);
    } catch {
      // ignore
    }
  }

  return { soundPlayed, browserNotified };
}
