export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const next = [...items];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = next[index];
    const other = next[swap];
    if (current !== undefined && other !== undefined) {
      next[index] = other;
      next[swap] = current;
    }
  }
  return next;
}

export interface Deck<T> {
  items: T[];
  order: T[];
  index: number;
}

export function createDeck<T>(
  items: readonly T[],
  random: () => number = Math.random,
  shuffleFn: (items: T[], random: () => number) => T[] = shuffle,
): Deck<T> {
  const list = [...items];
  return { items: list, order: shuffleFn([...list], random), index: 0 };
}

export function currentCard<T>(deck: Deck<T>): T {
  const card = deck.order[deck.index];
  if (card === undefined) throw new Error('Deck index is outside the current round.');
  return card;
}
