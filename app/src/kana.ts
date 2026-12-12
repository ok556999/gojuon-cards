import { moraList } from './data';
import type { Card, Category, ExampleWord, Mode, MoraEntry, Script } from './types';

export const categoryOrder: readonly Category[] = ['seion', 'dakuon', 'handakuon', 'youon'];

export function isCategory(value: string): value is Category {
  return categoryOrder.includes(value as Category);
}

export function toKatakana(text: string): string {
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0);
    out += code !== undefined && code >= 0x3041 && code <= 0x3096 ? String.fromCodePoint(code + 96) : char;
  }
  return out;
}

/** Katakana folds onto hiragana so ア and あ share one clip. Long-vowel ー stays. */
export function toHiragana(text: string): string {
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0);
    out += code !== undefined && code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 96) : char;
  }
  return out;
}

function asThree(words: ExampleWord[], label: string): Card['words'] {
  const [first, second, third] = words;
  if (words.length !== 3 || !first || !second || !third) {
    throw new Error(`${label} must have exactly 3 example words`);
  }
  return [first, second, third];
}

export function cardFromMora(entry: MoraEntry, script: Script): Card {
  const kana = script === 'hiragana' ? entry.kana : toKatakana(entry.kana);
  const words = script === 'hiragana' ? entry.hiraganaWords : entry.katakanaWords;
  return {
    id: `${script}:${kana}`,
    script,
    kana,
    romaji: entry.romaji,
    category: entry.category,
    words: asThree(words, kana),
  };
}

export function hiraganaPool(): Card[] {
  return moraList.map((entry) => cardFromMora(entry, 'hiragana'));
}

export function katakanaPool(): Card[] {
  return moraList.map((entry) => cardFromMora(entry, 'katakana'));
}

/** Cards for one script mode. Omit categories to keep every sound class in the draw pool. */
export function poolFor(mode: Mode, categories: readonly Category[] = categoryOrder): Card[] {
  const allowed = new Set<Category>(categories);
  let pool: Card[];
  if (mode === 'hiragana') pool = hiraganaPool();
  else if (mode === 'katakana') pool = katakanaPool();
  else pool = [...hiraganaPool(), ...katakanaPool()];
  return pool.filter((card) => allowed.has(card.category));
}

export function isMode(value: string): value is Mode {
  return value === 'hiragana' || value === 'katakana' || value === 'both';
}
