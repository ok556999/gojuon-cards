import { describe, expect, it } from 'vitest';
import { poolFor } from '../app/src/kana';
import { createSession } from '../app/src/session';

describe('practice deck', () => {
  it('keeps the v1 pools: 104 hiragana, 104 katakana, 208 both', () => {
    expect(poolFor('hiragana')).toHaveLength(104);
    expect(poolFor('katakana')).toHaveLength(104);
    expect(poolFor('both')).toHaveLength(208);
    const a = poolFor('hiragana').find((card) => card.kana === 'あ');
    expect(a?.words.map((word) => word.word)).toEqual(['朝（あさ）', '雨（あめ）', '赤（あか）']);
    expect(poolFor('katakana').find((card) => card.kana === 'ア')?.words[0]?.word).toBe('アメリカ');
    expect(poolFor('hiragana').some((card) => card.kana === 'ゐ' || card.kana === 'ゑ')).toBe(false);
  });

  it('does not open the word list or store speech when a round starts', () => {
    const session = createSession({ shuffle: (items) => items });
    session.selectMode('hiragana');
    const snapshot = session.snapshot();
    expect(snapshot.examplesOpen).toBe(false);
    expect(snapshot.speechMessage).toBe('');
    expect(snapshot.card?.kana).toBe('あ');
    session.toggleExamples();
    expect(session.snapshot().examplesOpen).toBe(true);
    expect(session.snapshot().speechMessage).toBe('');
    expect(session.shuffleCalls()).toBe(1);
  });
});
