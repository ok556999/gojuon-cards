import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { moraList } from '../app/src/data';
import { toKatakana } from '../app/src/kana';
import { speechTextForWord } from '../app/src/reading';
import { speechKey } from '../app/src/speech';

const audioDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app/public/audio');

function isMp3(bytes: Buffer): boolean {
  if (bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return true;
  return false;
}

function expectedKeys(): Map<string, { category: string; kind: 'kana' | 'word' }> {
  const keys = new Map<string, { category: string; kind: 'kana' | 'word' }>();
  for (const entry of moraList) {
    const kanaKey = speechKey(entry.kana);
    keys.set(kanaKey, { category: entry.category, kind: 'kana' });
    expect(speechKey(toKatakana(entry.kana))).toBe(kanaKey);
    for (const word of [...entry.hiraganaWords, ...entry.katakanaWords]) {
      const reading = speechTextForWord(word.word);
      const key = speechKey(reading);
      if (!keys.has(key)) keys.set(key, { category: entry.category, kind: 'word' });
    }
  }
  return keys;
}

describe('bundled pronunciation clips', () => {
  it('has a real MP3 for every kana and every example-word reading', () => {
    const keys = expectedKeys();
    const categories = new Set<string>();
    let kana = 0;
    let words = 0;
    for (const [key, info] of keys) {
      categories.add(info.category);
      if (info.kind === 'kana') kana += 1;
      else words += 1;
      const file = path.join(audioDir, `${key}.mp3`);
      const size = statSync(file).size;
      expect(size, key).toBeGreaterThan(800);
      const bytes = readFileSync(file).subarray(0, 16);
      expect(isMp3(bytes), key).toBe(true);
    }
    expect(kana).toBe(104);
    expect(words).toBeGreaterThan(500);
    expect(categories).toEqual(new Set(['seion', 'dakuon', 'handakuon', 'youon']));

    const onDisk = readdirSync(audioDir).filter((name) => name.endsWith('.mp3'));
    expect(new Set(onDisk)).toEqual(new Set([...keys.keys()].map((key) => `${key}.mp3`)));
    expect(readFileSync(path.join(audioDir, 'NOTICE.txt'), 'utf8')).toContain('VOICEVOX:四国めたん');
  });

  it('covers 清音、濁音、半濁音、拗音 and example words used by the buttons', () => {
    const samples = ['あ', 'が', 'ぱ', 'きゃ', 'しょ', 'は', 'へ', 'を', 'ん', 'しょくどう', 'がっこう', 'はっぱ', 'きゃく'];
    for (const sample of samples) {
      const file = path.join(audioDir, `${speechKey(sample)}.mp3`);
      expect(statSync(file).size, sample).toBeGreaterThan(800);
    }
    expect(speechKey('アメリカ')).toBe('あめりか');
    expect(statSync(path.join(audioDir, `${speechKey('アメリカ')}.mp3`)).size).toBeGreaterThan(800);
    expect(statSync(path.join(audioDir, `${speechKey('ヘア')}.mp3`)).size).toBeGreaterThan(800);
    expect(statSync(path.join(audioDir, `${speechKey('ヘリコプター')}.mp3`)).size).toBeGreaterThan(800);
  });
});
