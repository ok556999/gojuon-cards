import { describe, expect, it } from 'vitest';
import { speechTextForWord } from '../app/src/reading';

describe('speechTextForWord', () => {
  it('uses the kana reading inside parentheses, not the card mora', () => {
    expect(speechTextForWord('食事（しょくじ）')).toBe('しょくじ');
    expect(speechTextForWord('食事（しょくじ）')).not.toBe('しょ');
    expect(speechTextForWord('食事（しょくじ）')).not.toBe('し');
    expect(speechTextForWord('職場（しょくば）')).toBe('しょくば');
    expect(speechTextForWord('書類（しょるい）')).toBe('しょるい');
  });

  it('does not speak the Traditional Chinese gloss or romaji', () => {
    expect(speechTextForWord('食事（しょくじ）')).not.toBe('用餐');
    expect(speechTextForWord('朝（あさ）')).toBe('あさ');
    expect(speechTextForWord('朝（あさ）')).not.toBe('a');
  });

  it('speaks a kana-only word as written', () => {
    expect(speechTextForWord('アメリカ')).toBe('アメリカ');
    expect(speechTextForWord('ここ')).toBe('ここ');
    expect(speechTextForWord('ショー')).toBe('ショー');
  });

  it('keeps the last parenthetical reading when the surface also has kana', () => {
    expect(speechTextForWord('生きる（いきる）')).toBe('いきる');
    expect(speechTextForWord('ミュージック（みゅーじっく）')).toBe('みゅーじっく');
  });
});
