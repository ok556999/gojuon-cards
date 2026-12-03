export const SPEECH_UNAVAILABLE = '此裝置暫時無法播放';

export interface SpeechVoice {
  lang: string;
  name?: string;
}

export interface SpeechUtterance {
  text: string;
  lang: string;
  voice: SpeechVoice | null;
}

export interface SpeechSynth {
  getVoices: () => SpeechVoice[];
  speak: (utterance: SpeechUtterance) => void;
  cancel: () => void;
  resume?: () => void;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
  onvoiceschanged: ((this: SpeechSynth) => void) | null;
}

export type SpeakResult = { ok: true } | { ok: false; message: string };

export interface SpeakOptions {
  waitMs?: number;
  createUtterance?: (text: string) => SpeechUtterance;
}

function normalizeLang(lang: string): string {
  return lang.toLowerCase().replaceAll('_', '-');
}

export function pickJapaneseVoice(voices: SpeechVoice[]): SpeechVoice | undefined {
  const tagged = voices.map((voice) => ({ voice, lang: normalizeLang(voice.lang) }));
  const exact = tagged.find((item) => item.lang === 'ja-jp');
  if (exact) return exact.voice;
  return tagged.find((item) => item.lang === 'ja' || item.lang.startsWith('ja-'))?.voice;
}

function defaultUtterance(text: string): SpeechUtterance {
  if (typeof SpeechSynthesisUtterance === 'function') {
    return new SpeechSynthesisUtterance(text);
  }
  return { text, lang: '', voice: null };
}

function waitForJapaneseVoice(synth: SpeechSynth, waitMs: number): Promise<SpeechVoice | undefined> {
  return new Promise((resolve) => {
    let settled = false;
    const previous = synth.onvoiceschanged ?? null;
    const finish = (voice: SpeechVoice | undefined) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      synth.removeEventListener?.('voiceschanged', onChange);
      synth.onvoiceschanged = previous;
      resolve(voice);
    };
    const onChange = () => {
      previous?.call(synth);
      const voice = pickJapaneseVoice(synth.getVoices());
      if (voice) finish(voice);
    };
    const timer = setTimeout(() => finish(pickJapaneseVoice(synth.getVoices())), waitMs);
    synth.addEventListener?.('voiceschanged', onChange);
    synth.onvoiceschanged = onChange;
  });
}

/** Click-to-play only. Callers must not invoke this while rendering or opening the word list. */
export async function speakJapanese(
  synth: SpeechSynth,
  text: string,
  options: SpeakOptions = {},
): Promise<SpeakResult> {
  let voice = pickJapaneseVoice(synth.getVoices());
  if (!voice && synth.getVoices().length === 0) {
    voice = await waitForJapaneseVoice(synth, options.waitMs ?? 500);
  }
  if (!voice) return { ok: false, message: SPEECH_UNAVAILABLE };
  const utterance = (options.createUtterance ?? defaultUtterance)(text);
  utterance.lang = 'ja-JP';
  utterance.voice = voice;
  synth.cancel();
  synth.speak(utterance);
  synth.resume?.();
  return { ok: true };
}

export function browserSynth(): SpeechSynth | null {
  if (typeof window === 'undefined') return null;
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance !== 'function') return null;
  return {
    getVoices: () => synth.getVoices(),
    speak: (utterance) => {
      if (utterance instanceof SpeechSynthesisUtterance) synth.speak(utterance);
    },
    cancel: () => synth.cancel(),
    resume: () => synth.resume(),
    addEventListener: (type, listener) => {
      synth.addEventListener(type, listener);
    },
    removeEventListener: (type, listener) => {
      synth.removeEventListener(type, listener);
    },
    get onvoiceschanged() {
      return synth.onvoiceschanged as SpeechSynth['onvoiceschanged'];
    },
    set onvoiceschanged(listener) {
      synth.onvoiceschanged = listener as SpeechSynthesis['onvoiceschanged'];
    },
  };
}
