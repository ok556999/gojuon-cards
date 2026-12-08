import { afterEach, describe, expect, it, vi } from 'vitest';
import { audioUrlForSpeech, cancelSpeech, speakJapanese, speechKey, SPEECH_UNAVAILABLE } from '../app/src/speech';

class FakeAudio {
  static played: string[] = [];
  static fail = false;
  src: string;
  paused = true;
  constructor(src: string) {
    this.src = src;
  }
  addEventListener() {}
  play() {
    if (FakeAudio.fail) return Promise.reject(new Error('blocked'));
    this.paused = false;
    FakeAudio.played.push(this.src);
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  removeAttribute(name: string) {
    if (name === 'src') this.src = '';
  }
  load() {}
}

describe('bundled Japanese audio', () => {
  afterEach(() => {
    FakeAudio.played = [];
    FakeAudio.fail = false;
    cancelSpeech();
    vi.unstubAllGlobals();
  });

  it('maps hiragana and katakana of the same sound onto one clip', () => {
    expect(speechKey('ア')).toBe('あ');
    expect(speechKey('アメリカ')).toBe('あめりか');
    expect(speechKey('ショー')).toBe('しょー');
    expect(speechKey(' しょくじ ')).toBe('しょくじ');
    expect(audioUrlForSpeech('ア', './')).toBe(audioUrlForSpeech('あ', './'));
    expect(audioUrlForSpeech('アメリカ', './')).toBe(`./audio/${encodeURIComponent('あめりか')}.mp3`);
    expect(audioUrlForSpeech('しょくじ', './')).toBe(`./audio/${encodeURIComponent('しょくじ')}.mp3`);
    expect(audioUrlForSpeech('ショクジ', './')).toBe(audioUrlForSpeech('しょくじ', './'));
  });

  it('plays the clip for the given reading and does not substitute another string', async () => {
    vi.stubGlobal('Audio', FakeAudio);
    const result = await speakJapanese('しょくじ', './');
    expect(result).toEqual({ ok: true });
    expect(FakeAudio.played).toEqual([`./audio/${encodeURIComponent('しょくじ')}.mp3`]);
  });

  it('plays the card mora clip for katakana by its hiragana key', async () => {
    vi.stubGlobal('Audio', FakeAudio);
    const result = await speakJapanese('ショ', './');
    expect(result).toEqual({ ok: true });
    expect(FakeAudio.played).toEqual([audioUrlForSpeech('しょ', './')]);
  });

  it('fails quietly when playback is blocked', async () => {
    FakeAudio.fail = true;
    vi.stubGlobal('Audio', FakeAudio);
    const result = await speakJapanese('しょくじ', './');
    expect(result).toEqual({ ok: false, message: SPEECH_UNAVAILABLE });
    expect(FakeAudio.played).toEqual([]);
  });

  it('fails quietly when there is no reading', async () => {
    vi.stubGlobal('Audio', FakeAudio);
    const result = await speakJapanese('   ', './');
    expect(result).toEqual({ ok: false, message: SPEECH_UNAVAILABLE });
    expect(FakeAudio.played).toEqual([]);
  });

  it('stops the current clip when speech is cancelled', async () => {
    vi.stubGlobal('Audio', FakeAudio);
    await speakJapanese('あ', './');
    cancelSpeech();
    const again = await speakJapanese('い', './');
    expect(again).toEqual({ ok: true });
    expect(FakeAudio.played).toEqual([audioUrlForSpeech('あ', './'), audioUrlForSpeech('い', './')]);
  });
});
