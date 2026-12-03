import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Card } from '../app/src/types';
import { mount } from '../app/src/mount';
import { SPEECH_UNAVAILABLE, type SpeakResult } from '../app/src/speech';

function click(root: ParentNode, selector: string) {
  const element = root.querySelector(selector);
  if (!element) throw new Error(`missing ${selector}`);
  element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function shoFirst(items: Card[]): Card[] {
  const mapped = items.map((card) =>
    card.script === 'hiragana' && card.kana === 'しょ'
      ? {
          ...card,
          words: [
            { word: '食事（しょくじ）', gloss: '用餐' },
            { word: '職場（しょくば）', gloss: '工作場所' },
            { word: '書類（しょるい）', gloss: '文件' },
          ] as Card['words'],
        }
      : card,
  );
  const sho = mapped.find((card) => card.script === 'hiragana' && card.kana === 'しょ');
  if (!sho) throw new Error('missing しょ');
  return [sho, ...mapped.filter((card) => card !== sho)];
}

describe('example-word pronunciation', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('gives each of the three words a speak control for that reading, not the card mora', async () => {
    const spoken: string[] = [];
    const root = document.createElement('div');
    document.body.append(root);
    mount(root, {
      shuffle: shoFirst,
      speak: async (text) => {
        spoken.push(text);
        return { ok: true };
      },
    });

    click(root, 'button[data-mode="hiragana"]');
    expect(root.querySelector('[data-region=kana]')?.textContent).toBe('しょ');
    expect(root.querySelectorAll('[data-action=speak-word]')).toHaveLength(0);
    expect(spoken).toEqual([]);

    click(root, 'button[data-action=examples]');
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-action=speak-word]')];
    expect(buttons).toHaveLength(3);
    expect(buttons.map((button) => button.dataset.speech)).toEqual(['しょくじ', 'しょくば', 'しょるい']);
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      '發音 しょくじ',
      '發音 しょくば',
      '發音 しょるい',
    ]);
    expect(spoken).toEqual([]);

    for (const button of buttons) button.click();
    await settle();

    expect(spoken).toEqual(['しょくじ', 'しょくば', 'しょるい']);
    expect(spoken).not.toContain('しょ');
    expect(spoken).not.toContain('用餐');
    expect(spoken).not.toContain('sho');
  });

  it('does not autoplay when the word list opens, then speaks the real しょ readings', async () => {
    const spoken: string[] = [];
    const root = document.createElement('div');
    document.body.append(root);
    mount(root, {
      shuffle: (items) => {
        const sho = items.find((card) => card.script === 'hiragana' && card.kana === 'しょ');
        if (!sho) throw new Error('missing しょ');
        return [sho, ...items.filter((card) => card !== sho)];
      },
      speak: async (text) => {
        spoken.push(text);
        return { ok: true };
      },
    });

    click(root, 'button[data-mode="hiragana"]');
    click(root, 'button[data-action=examples]');
    await settle();
    expect(root.querySelectorAll('[data-action=speak-word]')).toHaveLength(3);
    expect(spoken).toEqual([]);

    const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-action=speak-word]')];
    expect(buttons.map((button) => button.dataset.speech)).toEqual(['しょくどう', 'しょうゆ', 'しょるい']);
    for (const button of buttons) button.click();
    await settle();
    expect(spoken).toEqual(['しょくどう', 'しょうゆ', 'しょるい']);
    expect(spoken.every((text) => text !== 'しょ')).toBe(true);
  });

  it('keeps the large-card speak button on the card mora', async () => {
    const spoken: string[] = [];
    const root = document.createElement('div');
    document.body.append(root);
    mount(root, {
      shuffle: shoFirst,
      speak: async (text) => {
        spoken.push(text);
        return { ok: true };
      },
    });
    click(root, 'button[data-mode="hiragana"]');
    click(root, 'button[data-action=speak]');
    await settle();
    expect(spoken).toEqual(['しょ']);
  });

  it('shows 此裝置暫時無法播放 beside the word and does not alert', async () => {
    const alerts: string[] = [];
    window.alert = (message?: string) => {
      alerts.push(String(message));
    };
    const root = document.createElement('div');
    document.body.append(root);
    mount(root, {
      shuffle: shoFirst,
      speak: async (): Promise<SpeakResult> => ({ ok: false, message: SPEECH_UNAVAILABLE }),
    });
    click(root, 'button[data-mode="hiragana"]');
    click(root, 'button[data-action=examples]');
    click(root, '[data-action=speak-word]');
    await settle();

    const statuses = [...root.querySelectorAll('[data-region=word-speech-status]')];
    expect(statuses[0]?.textContent).toBe('此裝置暫時無法播放');
    expect(statuses[1]?.textContent).toBe('');
    expect(root.querySelector('[role=dialog]')).toBeNull();
    expect(alerts).toEqual([]);
  });

  it('still fails quietly when speech throws', async () => {
    const root = document.createElement('div');
    document.body.append(root);
    mount(root, {
      shuffle: (items) => items,
      speak: async () => {
        throw new Error('blocked');
      },
    });
    click(root, 'button[data-mode="hiragana"]');
    click(root, 'button[data-action=examples]');
    click(root, '[data-action=speak-word]');
    await settle();
    expect(root.querySelector('[data-region=word-speech-status]')?.textContent).toBe('此裝置暫時無法播放');
  });
});
