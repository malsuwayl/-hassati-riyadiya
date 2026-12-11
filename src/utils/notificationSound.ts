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
let htmlAudioUnlocked = false;
let bellAudioEl: HTMLAudioElement | null = null;
const cachedWavUrls: Partial<Record<'start' | 'end' | 'pre', string>> = {};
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

function enableIOSPlaybackAudioSession() {
  try {
    const nav = navigator as unknown as { audioSession?: { type: string } };
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
  } catch {
    // ignore on browsers without AudioSession API
  }
}

/**
 * Generates a crisp, pleasant PCM WAV chime Data URL so HTML5 <audio> works
 * reliably on iOS Safari & iPhone Home Screen PWAs alongside Web Audio API.
 */
function getChimeWavDataUrl(type: 'start' | 'end' | 'pre'): string {
  const existing = cachedWavUrls[type];
  if (existing) return existing;

  const sampleRate = 22050;
  const notes =
    type === 'pre'
      ? [659.25, 880]
      : type === 'start'
      ? [523.25, 659.25, 783.99, 1046.5]
      : [1046.5, 783.99, 659.25, 523.25];
  const noteGap = 0.2;
  const noteDecay = 0.7;
  const totalSec = (notes.length - 1) * noteGap + noteDecay + 0.1;
  const numSamples = Math.floor(sampleRate * totalSec);

  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    for (let n = 0; n < notes.length; n++) {
      const start = n * noteGap;
      if (t >= start) {
        const localT = t - start;
        const env = Math.exp(-localT * 4.5) * Math.min(1, localT / 0.015);
        sample += Math.sin(2 * Math.PI * notes[n] * localT) * env * 0.35;
      }
    }
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const url = `data:audio/wav;base64,${btoa(binary)}`;
  cachedWavUrls[type] = url;
  return url;
}

function getSilentWavDataUrl(): string {
  // 0.05s silent PCM WAV for iOS <audio> unlock
  const sampleRate = 8000;
  const numSamples = 400;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `data:audio/wav;base64,${btoa(binary)}`;
}

export function getAudioState(): AudioUnlockState {
  if (typeof window === 'undefined') return 'unsupported';
  if (htmlAudioUnlocked) return 'running';
  const AudioContextClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
  enableIOSPlaybackAudioSession();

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
    enableIOSPlaybackAudioSession();

    if (typeof window !== 'undefined' && typeof Audio !== 'undefined') {
      if (!bellAudioEl) {
        bellAudioEl = new Audio();
        bellAudioEl.preload = 'auto';
      }
      if (!htmlAudioUnlocked) {
        bellAudioEl.src = getSilentWavDataUrl();
        try {
          await bellAudioEl.play();
          bellAudioEl.pause();
          bellAudioEl.currentTime = 0;
          htmlAudioUnlocked = true;
        } catch {
          // Ignore if not triggered inside user gesture
        }
      }
    }

    const ctx = await ensureAudioContext();
    if (ctx && ctx.state === 'running') {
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
    return htmlAudioUnlocked || ctx?.state === 'running';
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
  const isIOS = /iphone|ipad|ipod/.test(ua) || (ua.includes('mac') && 'ontouchend' in document);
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
  enableIOSPlaybackAudioSession();

  let playedViaHtmlAudio = false;

  // 1. Try HTML5 <audio> with pre-synthesized WAV chime (most reliable on iOS Safari & PWA)
  if (typeof window !== 'undefined' && typeof Audio !== 'undefined') {
    try {
      if (!bellAudioEl) {
        bellAudioEl = new Audio();
      }
      bellAudioEl.src = getChimeWavDataUrl(type);
      bellAudioEl.volume = 1.0;
      await bellAudioEl.play();
      playedViaHtmlAudio = true;
      htmlAudioUnlocked = true;
      notifyAudioListeners();
    } catch {
      // Will fallback to Web Audio API below
    }
  }

  if (playedViaHtmlAudio) {
    return true;
  }

  // 2. Web Audio API synthesis fallback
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

/**
 * IMPORTANT for iOS Safari 16.4+: Notification.requestPermission() MUST be invoked
 * synchronously inside a user tap handler without any preceding `await`.
 */
export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported' | 'iframe-blocked' | 'ios-needs-homescreen'
> {
  if (typeof window === 'undefined') return 'unsupported';

  let isIframe = false;
  try {
    isIframe = window.self !== window.top;
  } catch {
    isIframe = true;
  }

  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua) || (ua.includes('mac') && 'ontouchend' in document);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  if (!('Notification' in window)) {
    if (isIframe) return 'iframe-blocked';
    if (isIOS && !isStandalone) return 'ios-needs-homescreen';
    return 'unsupported';
  }

  if (Notification.permission === 'granted') {
    return 'granted';
  }

  try {
    // Synchronous call right inside user gesture (critical for iOS WebKit)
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
