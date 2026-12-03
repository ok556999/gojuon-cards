import { describe, expect, it } from 'vitest';
import {
  pickJapaneseVoice,
  speakJapanese,
  SPEECH_UNAVAILABLE,
  type SpeechSynth,
  type SpeechUtterance,
  type SpeechVoice,
} from '../app/src/speech';

function fakeSynth(voices: SpeechVoice[], spoken: SpeechUtterance[] = []): SpeechSynth {
  return {
    getVoices: () => voices,
    speak: (utterance) => {
      spoken.push(utterance);
    },
    cancel: () => {},
    resume: () => {},
    onvoiceschanged: null,
  };
}

describe('speakJapanese', () => {
  it('speaks the given text in ja-JP and does not substitute another string', async () => {
    const spoken: SpeechUtterance[] = [];
    const voice = { lang: 'ja-JP', name: 'Kyoko' };
    const result = await speakJapanese(fakeSynth([voice], spoken), 'しょくじ');
    expect(result).toEqual({ ok: true });
    expect(spoken).toHaveLength(1);
    expect(spoken[0]?.text).toBe('しょくじ');
    expect(spoken[0]?.lang).toBe('ja-JP');
    expect(spoken[0]?.voice).toBe(voice);
  });

  it('fails quietly when the device has no Japanese voice', async () => {
    const spoken: SpeechUtterance[] = [];
    const result = await speakJapanese(fakeSynth([{ lang: 'en-US', name: 'Alex' }], spoken), 'しょくじ');
    expect(result).toEqual({ ok: false, message: SPEECH_UNAVAILABLE });
    expect(spoken).toEqual([]);
  });

  it('prefers an exact ja-JP voice', () => {
    const exact = { lang: 'ja-JP', name: 'Kyoko' };
    const other = { lang: 'ja', name: 'Other' };
    expect(pickJapaneseVoice([other, exact])).toBe(exact);
    expect(pickJapaneseVoice([{ lang: 'ja_JP', name: 'Underscore' }])?.name).toBe('Underscore');
  });
});
