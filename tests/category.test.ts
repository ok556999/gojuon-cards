import { afterEach, describe, expect, it } from 'vitest';
import { categoryOrder, poolFor } from '../app/src/kana';
import { mount } from '../app/src/mount';
import { createSession, type Session } from '../app/src/session';
import type { Card, Category, Mode } from '../app/src/types';

const modes: Mode[] = ['hiragana', 'katakana', 'both'];

function combinations(categories: readonly Category[]): Category[][] {
  const found: Category[][] = [];
  const walk = (start: number, chosen: Category[]) => {
    if (chosen.length > 0) found.push([...chosen]);
    for (let index = start; index < categories.length; index += 1) {
      const category = categories[index];
      if (!category) continue;
      chosen.push(category);
      walk(index + 1, chosen);
      chosen.pop();
    }
  };
  walk(0, []);
  return found;
}

const categoryCombinations = combinations(categoryOrder);

function reverse<T>(items: readonly T[]): T[] {
  return [...items].reverse();
}

function applyCategories(session: Session, selected: readonly Category[]) {
  for (const category of categoryOrder) {
    const on = session.snapshot().categories.includes(category);
    if (on !== selected.includes(category)) {
      expect(session.toggleCategory(category)).toBe(true);
    }
  }
  expect(session.snapshot().categories).toEqual([...selected]);
}

function drawRound(session: Session, allowed: readonly Category[]): string[] {
  const ids: string[] = [];
  expect(session.snapshot().phase).toBe('practice');
  expect(session.snapshot().roundIndex).toBe(0);
  while (session.snapshot().phase === 'practice') {
    const snapshot = session.snapshot();
    expect(snapshot.roundIndex).toBe(ids.length);
    expect(snapshot.card).not.toBeNull();
    expect(allowed).toContain(snapshot.card?.category);
    if (snapshot.mode === 'hiragana' || snapshot.mode === 'katakana') {
      expect(snapshot.card?.script).toBe(snapshot.mode);
    }
    ids.push(snapshot.card?.id ?? '');
    session.next();
  }
  expect(session.snapshot().phase).toBe('done');
  expect(session.snapshot().roundSize).toBe(ids.length);
  expect(new Set(ids).size).toBe(ids.length);
  return ids;
}

function click(root: ParentNode, selector: string) {
  const element = root.querySelector(selector);
  if (!(element instanceof HTMLElement)) throw new Error(`missing ${selector}`);
  element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

describe('category pools', () => {
  it('partitions the 104 mora into 清音, 濁音, 半濁音, and 拗音', () => {
    expect(poolFor('hiragana', ['seion'])).toHaveLength(46);
    expect(poolFor('hiragana', ['dakuon'])).toHaveLength(20);
    expect(poolFor('hiragana', ['handakuon'])).toHaveLength(5);
    expect(poolFor('hiragana', ['youon'])).toHaveLength(33);
    expect(poolFor('hiragana', ['handakuon']).map((card) => card.kana)).toEqual(['ぱ', 'ぴ', 'ぷ', 'ぺ', 'ぽ']);
    expect(poolFor('katakana', ['handakuon']).map((card) => card.kana)).toEqual(['パ', 'ピ', 'プ', 'ペ', 'ポ']);
    expect(poolFor('hiragana', ['youon']).some((card) => card.kana === 'ぴゃ')).toBe(true);
    expect(poolFor('hiragana', ['handakuon']).some((card) => card.kana === 'ぴゃ')).toBe(false);
    expect(poolFor('hiragana', ['dakuon']).some((card) => card.kana === 'ぎゃ')).toBe(false);

    const singles = categoryOrder.flatMap((category) => poolFor('hiragana', [category]).map((card) => card.id));
    expect(singles).toHaveLength(104);
    expect(new Set(singles).size).toBe(104);
    expect([...singles].sort()).toEqual(poolFor('hiragana').map((card) => card.id).sort());
  });

  it('filters every script mode for each category alone, each mix, and all four', () => {
    expect(categoryCombinations).toHaveLength(15);
    for (const mode of modes) {
      for (const selected of categoryCombinations) {
        const pool = poolFor(mode, selected);
        const scale = mode === 'both' ? 2 : 1;
        const expected = selected.reduce(
          (sum, category) => sum + poolFor('hiragana', [category]).length * scale,
          0,
        );
        expect(pool, `${mode} ${selected.join('+')}`).toHaveLength(expected);
        expect(new Set(pool.map((card) => card.id)).size).toBe(pool.length);
        for (const card of pool) {
          expect(selected, card.id).toContain(card.category);
          if (mode === 'both') expect(['hiragana', 'katakana']).toContain(card.script);
          else expect(card.script).toBe(mode);
        }
      }
    }
    expect(poolFor('hiragana')).toHaveLength(104);
    expect(poolFor('katakana')).toHaveLength(104);
    expect(poolFor('both')).toHaveLength(208);
    expect(poolFor('hiragana').map((card) => card.id)).toEqual(
      poolFor('hiragana', categoryOrder).map((card) => card.id),
    );
  });
});

describe('category rounds', () => {
  it('starts with all four categories selected', () => {
    expect(createSession().snapshot().categories).toEqual(['seion', 'dakuon', 'handakuon', 'youon']);
  });

  it('keeps at least one category selected before a round starts', () => {
    const session = createSession({ shuffle: (items) => reverse(items) });
    for (const category of ['dakuon', 'handakuon', 'youon'] as const) {
      expect(session.toggleCategory(category)).toBe(true);
    }
    expect(session.shuffleCalls()).toBe(0);
    expect(session.toggleCategory('seion')).toBe(false);
    expect(session.snapshot().categories).toEqual(['seion']);
    expect(session.snapshot().phase).toBe('start');
    session.selectMode('hiragana');
    expect(drawRound(session, ['seion'])).toEqual(reverse(poolFor('hiragana', ['seion'])).map((card) => card.id));
    expect(session.shuffleCalls()).toBe(1);
  });

  it('keeps category order when a class is turned back on', () => {
    const session = createSession();
    session.toggleCategory('seion');
    session.toggleCategory('dakuon');
    expect(session.snapshot().categories).toEqual(['handakuon', 'youon']);
    session.toggleCategory('seion');
    expect(session.snapshot().categories).toEqual(['seion', 'handakuon', 'youon']);
  });

  for (const mode of modes) {
    it(`shuffles once, then draws the filtered ${mode} round in that order`, () => {
      for (const selected of categoryCombinations) {
        const session = createSession({ shuffle: (items: Card[]) => reverse(items) });
        applyCategories(session, selected);
        expect(session.shuffleCalls()).toBe(0);
        expect(session.snapshot().phase).toBe('start');
        session.selectMode(mode);
        expect(session.shuffleCalls()).toBe(1);
        const ids = drawRound(session, selected);
        expect(session.shuffleCalls()).toBe(1);
        expect(ids).toEqual(reverse(poolFor(mode, selected)).map((card) => card.id));
      }
    });

    it(`reshuffles a full ${mode} round when the selection changes`, () => {
      const shuffled: string[][] = [];
      const session = createSession({
        shuffle: (items: Card[]) => {
          shuffled.push(items.map((card) => card.id));
          return reverse(items);
        },
      });
      session.selectMode(mode);
      session.next();
      session.next();
      expect(session.snapshot().roundIndex).toBe(2);
      session.toggleExamples();
      session.setSpeechMessage('播放中', 1);
      session.setRomaji(true);
      const calls = session.shuffleCalls();
      expect(session.toggleCategory('youon')).toBe(true);

      const remaining: Category[] = ['seion', 'dakuon', 'handakuon'];
      expect(session.shuffleCalls()).toBe(calls + 1);
      expect(shuffled.at(-1)).toEqual(poolFor(mode, remaining).map((card) => card.id));
      expect(session.snapshot()).toMatchObject({
        phase: 'practice',
        roundIndex: 0,
        categories: remaining,
        examplesOpen: false,
        speechMessage: '',
        romajiOn: true,
      });
      const ids = drawRound(session, remaining);
      expect(session.shuffleCalls()).toBe(calls + 1);
      expect(ids).toEqual(reverse(poolFor(mode, remaining)).map((card) => card.id));

      expect(session.toggleCategory('youon')).toBe(true);
      expect(session.snapshot().phase).toBe('practice');
      expect(session.snapshot().roundIndex).toBe(0);
      expect(session.snapshot().categories).toEqual([...categoryOrder]);
      expect(drawRound(session, categoryOrder)).toHaveLength(poolFor(mode).length);

      for (const category of ['seion', 'dakuon', 'handakuon'] as const) {
        expect(session.toggleCategory(category)).toBe(true);
      }
      expect(session.snapshot().categories).toEqual(['youon']);
      const lockedCalls = session.shuffleCalls();
      const lockedCard = session.snapshot().card?.id;
      const lockedIndex = session.snapshot().roundIndex;
      expect(session.toggleCategory('youon')).toBe(false);
      expect(session.shuffleCalls()).toBe(lockedCalls);
      expect(session.snapshot().card?.id).toBe(lockedCard);
      expect(session.snapshot().roundIndex).toBe(lockedIndex);
      expect(session.snapshot().categories).toEqual(['youon']);
    });
  }

  it('keeps the current filter when the learner asks for another round', () => {
    const session = createSession({ shuffle: (items: Card[]) => reverse(items) });
    applyCategories(session, ['handakuon', 'youon']);
    session.selectMode('katakana');
    while (session.snapshot().phase === 'practice') session.next();
    expect(session.snapshot().phase).toBe('done');
    session.reshuffle();
    expect(session.shuffleCalls()).toBe(2);
    expect(drawRound(session, ['handakuon', 'youon'])).toEqual(
      reverse(poolFor('katakana', ['handakuon', 'youon'])).map((card) => card.id),
    );
  });

  it('uses the active filter when the script mode changes', () => {
    const session = createSession({ shuffle: (items: Card[]) => reverse(items) });
    applyCategories(session, ['dakuon']);
    session.selectMode('hiragana');
    expect(session.snapshot().card?.kana).toBe('ぼ');
    session.selectMode('hiragana');
    expect(session.shuffleCalls()).toBe(1);
    session.selectMode('both');
    expect(session.shuffleCalls()).toBe(2);
    expect(drawRound(session, ['dakuon'])).toEqual(reverse(poolFor('both', ['dakuon'])).map((card) => card.id));
  });
});

describe('category controls', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('shows the Traditional Chinese toggles on the start screen and the practice screen', () => {
    const root = document.createElement('div');
    document.body.append(root);
    mount(root, { shuffle: (items) => items });

    expect(root.querySelector('[data-phase=start] [data-region=categories]')).not.toBeNull();
    expect(root.querySelector('[aria-label=音類]')?.textContent).toBe('清音濁音半濁音拗音');
    const labels = [...root.querySelectorAll('[data-region=categories] button')].map((button) => button.textContent);
    expect(labels).toEqual(['清音', '濁音', '半濁音', '拗音']);
    for (const category of categoryOrder) {
      expect(root.querySelector(`button[data-category="${category}"]`)?.getAttribute('aria-pressed')).toBe('true');
    }

    click(root, 'button[data-mode="hiragana"]');
    expect(root.querySelector('[data-phase=start]')).toBeNull();
    expect(root.querySelector('[data-phase=practice] [data-region=categories]')).not.toBeNull();
    expect(root.querySelector('[data-region=counter]')?.textContent).toBe('1 / 104');
    expect(root.querySelector('[data-region=kana]')?.textContent).toBe('あ');
    expect(root.querySelector('[data-region=card]')?.getAttribute('data-category')).toBe('seion');
  });

  it('refuses to clear the last category on the start screen and during practice', () => {
    const root = document.createElement('div');
    document.body.append(root);
    mount(root, { shuffle: (items) => items });
    for (const category of ['dakuon', 'handakuon', 'youon'] as const) {
      click(root, `button[data-category="${category}"]`);
    }
    const seion = () => root.querySelector('button[data-category="seion"]');
    expect(seion()?.getAttribute('aria-pressed')).toBe('true');
    expect(seion()?.getAttribute('aria-disabled')).toBe('true');
    expect(seion()?.getAttribute('title')).toBe('至少要選一種音類');
    click(root, 'button[data-category="seion"]');
    expect(seion()?.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('button[data-category="dakuon"]')?.getAttribute('aria-pressed')).toBe('false');

    click(root, 'button[data-mode="katakana"]');
    expect(root.querySelector('[data-region=counter]')?.textContent).toBe('1 / 46');
    expect(root.querySelector('[data-region=card]')?.getAttribute('data-script')).toBe('katakana');
    expect(root.querySelector('[data-region=card]')?.getAttribute('data-category')).toBe('seion');
    click(root, 'button[data-category="seion"]');
    expect(root.querySelector('[data-region=counter]')?.textContent).toBe('1 / 46');
    expect(seion()?.getAttribute('aria-pressed')).toBe('true');
  });

  it('limits every script mode to the categories selected on the start screen', () => {
    const root = document.createElement('div');
    document.body.append(root);
    mount(root, { shuffle: (items: Card[]) => reverse(items) });
    for (const category of ['seion', 'dakuon', 'handakuon'] as const) {
      click(root, `button[data-category="${category}"]`);
    }
    const expectedSize: Record<Mode, number> = { hiragana: 33, katakana: 33, both: 66 };
    for (const mode of modes) {
      click(root, `button[data-mode="${mode}"]`);
      expect(root.querySelector('[data-region=counter]')?.textContent).toBe(`1 / ${expectedSize[mode]}`);
      const card = root.querySelector('[data-region=card]');
      expect(card?.getAttribute('data-category')).toBe('youon');
      expect(card?.getAttribute('data-script')).toBe(mode === 'both' ? 'katakana' : mode);
      expect(root.querySelector('[data-region=kana]')?.textContent).toBe(reverse(poolFor(mode, ['youon']))[0]?.kana);
    }
  });

  it('reshuffles from the practice control and then deals the new round in order', () => {
    const root = document.createElement('div');
    document.body.append(root);
    mount(root, { shuffle: (items) => items });
    click(root, 'button[data-mode="both"]');
    click(root, 'button[data-action=examples]');
    expect(root.querySelector('[data-region=examples]')).not.toBeNull();
    click(root, 'button[data-action=next]');
    click(root, 'button[data-action=next]');
    expect(root.querySelector('[data-region=counter]')?.textContent).toBe('3 / 208');

    for (const category of ['seion', 'dakuon', 'youon'] as const) {
      click(root, `button[data-category="${category}"]`);
    }
    expect(root.querySelector('[data-region=examples]')).toBeNull();
    const seen: string[] = [];
    for (let index = 0; index < 10; index += 1) {
      expect(root.querySelector('[data-region=counter]')?.textContent).toBe(`${index + 1} / 10`);
      const card = root.querySelector('[data-region=card]');
      expect(card?.getAttribute('data-category')).toBe('handakuon');
      seen.push(card?.getAttribute('data-card-id') ?? '');
      click(root, 'button[data-action=next]');
    }
    expect(seen).toEqual(poolFor('both', ['handakuon']).map((card) => card.id));
    expect(root.querySelector('[data-phase=done] [data-region=categories]')).not.toBeNull();
    expect(root.querySelector('[data-region=end]')).not.toBeNull();

    click(root, 'button[data-category="seion"]');
    expect(root.querySelector('[data-region=end]')).toBeNull();
    expect(root.querySelector('[data-region=counter]')?.textContent).toBe('1 / 102');
    expect(['seion', 'handakuon']).toContain(root.querySelector('[data-region=card]')?.getAttribute('data-category'));
  });

  it('deals a mixed hiragana round of only the selected classes', () => {
    const root = document.createElement('div');
    document.body.append(root);
    mount(root, { shuffle: (items) => items });
    click(root, 'button[data-category="dakuon"]');
    click(root, 'button[data-category="youon"]');
    click(root, 'button[data-mode="hiragana"]');
    const seen: string[] = [];
    for (let index = 0; index < 51; index += 1) {
      const card = root.querySelector('[data-region=card]');
      expect(['seion', 'handakuon']).toContain(card?.getAttribute('data-category'));
      expect(root.querySelector('[data-region=counter]')?.textContent).toBe(`${index + 1} / 51`);
      seen.push(card?.getAttribute('data-card-id') ?? '');
      click(root, 'button[data-action=next]');
    }
    expect(seen).toEqual(poolFor('hiragana', ['seion', 'handakuon']).map((card) => card.id));
    expect(root.querySelector('[data-region=end]')).not.toBeNull();
  });
});
