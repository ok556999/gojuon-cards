import { createDeck, currentCard, shuffle, type Deck } from './deck';
import { poolFor } from './kana';
import type { Card, Mode, Phase } from './types';

export interface SessionSnapshot {
  mode: Mode | null;
  phase: Phase;
  romajiOn: boolean;
  examplesOpen: boolean;
  speechMessage: string;
  speechWordIndex: number | null;
  card: Card | null;
  roundIndex: number;
  roundSize: number;
}

export interface SessionOptions {
  random?: () => number;
  shuffle?: (items: Card[], random: () => number) => Card[];
}

export function createSession(options: SessionOptions = {}) {
  const random = options.random ?? Math.random;
  const shuffleFn = options.shuffle ?? shuffle;
  let shuffleCalls = 0;
  const countedShuffle = (items: Card[], rand: () => number): Card[] => {
    shuffleCalls += 1;
    return shuffleFn(items, rand);
  };

  let mode: Mode | null = null;
  let phase: Phase = 'start';
  let romajiOn = false;
  let examplesOpen = false;
  let speechMessage = '';
  let speechWordIndex: number | null = null;
  let deck: Deck<Card> | null = null;

  const closeTransient = () => {
    examplesOpen = false;
    speechMessage = '';
    speechWordIndex = null;
  };

  const current = (): Card | null => {
    if (phase !== 'practice' || !deck) return null;
    return currentCard(deck);
  };

  return {
    selectMode(next: Mode) {
      if (mode === next && phase !== 'start' && deck) return;
      mode = next;
      phase = 'practice';
      closeTransient();
      deck = createDeck(poolFor(next), random, countedShuffle);
    },
    setRomaji(on: boolean) {
      romajiOn = on;
    },
    toggleExamples() {
      if (phase === 'practice' && deck) examplesOpen = !examplesOpen;
    },
    setExamples(open: boolean) {
      examplesOpen = phase !== 'practice' || !deck ? false : open;
    },
    next() {
      if (phase !== 'practice' || !deck) return { finished: false };
      closeTransient();
      if (deck.index + 1 >= deck.order.length) {
        phase = 'done';
        return { finished: true };
      }
      deck = { ...deck, index: deck.index + 1 };
      return { finished: false };
    },
    reshuffle() {
      if (!mode || !deck) return;
      closeTransient();
      deck = createDeck(deck.items, random, countedShuffle);
      phase = 'practice';
    },
    setSpeechMessage(message: string, wordIndex: number | null = null) {
      speechMessage = message;
      speechWordIndex = message ? wordIndex : null;
    },
    current,
    snapshot(): SessionSnapshot {
      return {
        mode,
        phase,
        romajiOn,
        examplesOpen,
        speechMessage,
        speechWordIndex,
        card: current(),
        roundIndex: deck?.index ?? 0,
        roundSize: deck?.order.length ?? 0,
      };
    },
    shuffleCalls: () => shuffleCalls,
  };
}

export type Session = ReturnType<typeof createSession>;
