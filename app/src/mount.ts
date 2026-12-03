import { isMode } from './kana';
import { renderApp } from './render';
import { createSession, type SessionOptions } from './session';
import { browserSynth, speakJapanese, SPEECH_UNAVAILABLE, type SpeakResult, type SpeechSynth, type SpeechUtterance } from './speech';

export interface MountOptions extends SessionOptions {
  synth?: SpeechSynth | null;
  speak?: (text: string) => Promise<SpeakResult>;
  createUtterance?: (text: string) => SpeechUtterance;
}

function isDesktop(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 880px)').matches;
}

export function mount(root: HTMLElement, options: MountOptions = {}) {
  const session = createSession({ random: options.random, shuffle: options.shuffle });
  const synth = options.synth === undefined ? browserSynth() : options.synth;
  const speak =
    options.speak ??
    ((text: string) =>
      synth
        ? speakJapanese(synth, text, { createUtterance: options.createUtterance })
        : Promise.resolve({ ok: false as const, message: SPEECH_UNAVAILABLE }));

  let generation = 0;
  let lastCardId: string | null = null;
  let sheetStartY: number | null = null;

  const render = () => {
    const snapshot = session.snapshot();
    const cardId = snapshot.card?.id ?? null;
    const animate = cardId !== null && lastCardId !== null && cardId !== lastCardId;
    if (snapshot.phase === 'start') lastCardId = null;
    else if (cardId !== null) lastCardId = cardId;
    root.innerHTML = renderApp(snapshot, { animateCard: animate });
  };

  const cancelSpeech = () => {
    generation += 1;
    synth?.cancel();
  };

  const paintSpeech = () => {
    const snapshot = session.snapshot();
    const cardStatus = root.querySelector<HTMLElement>('[data-region=speech-status]');
    const wordStatuses = root.querySelectorAll<HTMLElement>('[data-region=word-speech-status]');
    wordStatuses.forEach((element, index) => {
      element.textContent = snapshot.speechWordIndex === index ? snapshot.speechMessage : '';
    });
    if (cardStatus) {
      cardStatus.textContent = snapshot.speechWordIndex == null ? snapshot.speechMessage : '';
    }
  };

  const play = (text: string, wordIndex: number | null, button: HTMLElement) => {
    button.classList.add('is-hot');
    window.setTimeout(() => button.classList.remove('is-hot'), 200);
    const token = ++generation;
    Promise.resolve(speak(text))
      .then((result) => {
        if (token !== generation) return;
        session.setSpeechMessage(result.ok ? '' : result.message, result.ok ? null : wordIndex);
        paintSpeech();
      })
      .catch(() => {
        if (token !== generation) return;
        session.setSpeechMessage(SPEECH_UNAVAILABLE, wordIndex);
        paintSpeech();
      });
  };

  root.addEventListener('change', (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.dataset.action === 'romaji') {
      session.setRomaji(target.checked);
      render();
    }
  });

  root.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const modeButton = target.closest('button[data-mode]');
    const mode = modeButton?.getAttribute('data-mode');
    if (mode && isMode(mode)) {
      cancelSpeech();
      session.selectMode(mode);
      render();
      return;
    }
    const actionButton = target.closest('button[data-action]');
    if (!(actionButton instanceof HTMLElement)) return;
    const action = actionButton.dataset.action;
    if (action === 'examples') {
      session.toggleExamples();
      render();
    } else if (action === 'close-examples') {
      session.setExamples(false);
      render();
    } else if (action === 'next') {
      cancelSpeech();
      session.next();
      render();
    } else if (action === 'reshuffle') {
      cancelSpeech();
      session.reshuffle();
      render();
    } else if (action === 'speak') {
      const card = session.current();
      if (!card) return;
      play(card.kana, null, actionButton);
    } else if (action === 'speak-word') {
      const text = actionButton.dataset.speech;
      const index = Number(actionButton.dataset.wordIndex);
      if (!text || !Number.isInteger(index)) return;
      play(text, index, actionButton);
    }
  });

  root.addEventListener('pointerdown', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (isDesktop() || !target.closest('[data-sheet-grab]')) return;
    sheetStartY = event.clientY;
  });

  root.addEventListener('pointerup', (event) => {
    if (sheetStartY === null) return;
    const delta = event.clientY - sheetStartY;
    sheetStartY = null;
    if (delta > 48 && session.snapshot().examplesOpen) {
      session.setExamples(false);
      render();
    }
  });

  root.addEventListener('pointercancel', () => {
    sheetStartY = null;
  });

  render();
  return session;
}
