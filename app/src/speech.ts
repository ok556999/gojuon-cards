import { toHiragana } from './kana';

export const SPEECH_UNAVAILABLE = '此裝置暫時無法播放';

export type SpeakResult = { ok: true } | { ok: false; message: string };

let current: HTMLAudioElement | null = null;

function audioBase(): string {
  const base = import.meta.env.BASE_URL;
  return typeof base === 'string' && base.length > 0 ? base : './';
}

/** Canonical clip key: NFC hiragana, so hiragana and katakana of the same sound match. */
export function speechKey(text: string): string {
  return toHiragana(text.normalize('NFC').trim());
}

export function audioUrlForSpeech(text: string, base = audioBase()): string {
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}audio/${encodeURIComponent(speechKey(text))}.mp3`;
}

function stopElement(audio: HTMLAudioElement) {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
}

/** Stops the clip started by speakJapanese. Safe to call when nothing is playing. */
export function cancelSpeech(): void {
  const audio = current;
  current = null;
  if (!audio) return;
  stopElement(audio);
}

/**
 * Click-to-play only. Callers must not invoke this while rendering or opening the word list.
 * Plays the bundled clip for this kana or example-word reading.
 */
export function speakJapanese(text: string, base?: string): Promise<SpeakResult> {
  const key = speechKey(text);
  if (!key || typeof Audio !== 'function') {
    return Promise.resolve({ ok: false, message: SPEECH_UNAVAILABLE });
  }
  const audio = new Audio(audioUrlForSpeech(text, base));
  audio.preload = 'auto';
  cancelSpeech();
  current = audio;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: SpeakResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    audio.addEventListener('playing', () => finish({ ok: true }), { once: true });
    audio.addEventListener('error', () => finish({ ok: false, message: SPEECH_UNAVAILABLE }), { once: true });
    const started = audio.play();
    if (started && typeof started.then === 'function') {
      started.then(() => finish({ ok: true })).catch(() => finish({ ok: false, message: SPEECH_UNAVAILABLE }));
    }
  });
}
