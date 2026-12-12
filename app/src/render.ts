import { categoryOrder } from './kana';
import { speechTextForWord } from './reading';
import type { SessionSnapshot } from './session';
import type { Category } from './types';

const categoryLabel: Record<Category, string> = {
  seion: '清音',
  dakuon: '濁音',
  handakuon: '半濁音',
  youon: '拗音',
};

const SPEAKER = `<svg class="icon-speaker" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 9.5v5h3.2L12 18.2V5.8L7.2 9.5H4zm9.15-2.15a3.7 3.7 0 0 1 0 9.3V7.35z"/></svg>`;

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function counterText(snapshot: SessionSnapshot): string {
  if (snapshot.roundSize === 0) return '';
  if (snapshot.phase === 'done') return `${snapshot.roundSize} / ${snapshot.roundSize}`;
  return `${snapshot.roundIndex + 1} / ${snapshot.roundSize}`;
}

function modeButton(mode: string, label: string, mark: string): string {
  const both = mode === 'both' ? ' both' : '';
  return `<button type="button" class="mode-card" data-mode="${mode}" aria-label="${label}"><span class="mode-mark${both}" lang="ja" aria-hidden="true">${mark}</span><span class="mode-label">${label}</span></button>`;
}

function segmentButton(mode: string, label: string, checked: boolean): string {
  return `<button type="button" role="radio" aria-checked="${checked ? 'true' : 'false'}" data-mode="${mode}">${label}</button>`;
}

function categoryControl(selected: readonly Category[]): string {
  const buttons = categoryOrder
    .map((category) => {
      const on = selected.includes(category);
      const locked = on && selected.length === 1;
      const lockedAttrs = locked ? ' aria-disabled="true" title="至少要選一種音類"' : '';
      return `<button type="button" data-category="${category}" aria-pressed="${on ? 'true' : 'false'}"${lockedAttrs}>${categoryLabel[category]}</button>`;
    })
    .join('');
  return `<div class="category-row" data-region="categories"><span class="category-label" aria-hidden="true">音類</span><div class="segment category-segment" role="group" aria-label="音類">${buttons}</div></div>`;
}

function header(snapshot: SessionSnapshot): string {
  return `<header class="top">
    <h1 class="product-name">日本 50 音學習卡</h1>
    <div class="toolbar">
      <div class="segment" role="radiogroup" aria-label="練習模式">
        ${segmentButton('hiragana', '平假名', snapshot.mode === 'hiragana')}
        ${segmentButton('katakana', '片假名', snapshot.mode === 'katakana')}
        ${segmentButton('both', '兩者', snapshot.mode === 'both')}
      </div>
      <label class="switch">
        <span>羅馬拼音</span>
        <input type="checkbox" data-action="romaji" ${snapshot.romajiOn ? 'checked' : ''}>
        <span class="switch-ui"></span>
      </label>
    </div>
    ${categoryControl(snapshot.categories)}
    <p class="counter" data-region="counter">${counterText(snapshot)}</p>
  </header>`;
}

function wordList(snapshot: SessionSnapshot): string {
  const card = snapshot.card;
  if (!card || !snapshot.examplesOpen) return '';
  const items = card.words
    .map((word, index) => {
      const reading = speechTextForWord(word.word);
      const status = snapshot.speechWordIndex === index ? snapshot.speechMessage : '';
      return `<li class="word-item">
        <div class="word-line">
          <p class="word-jp" lang="ja">${escapeHtml(word.word)}</p>
          <button type="button" class="btn-speak btn-speak-word" data-action="speak-word" data-word-index="${index}" data-speech="${escapeHtml(reading)}" aria-label="發音 ${escapeHtml(reading)}">${SPEAKER}</button>
        </div>
        <p class="word-gloss" lang="zh-Hant">${escapeHtml(word.gloss)}</p>
        <p class="speech-status" data-region="word-speech-status" role="status">${escapeHtml(status)}</p>
      </li>`;
    })
    .join('');
  return `<aside class="words" data-region="examples">
    <div class="sheet-grab" data-sheet-grab>
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="words-bar">
        <h2 class="words-title">單字詞語</h2>
        <button type="button" class="words-close" data-action="close-examples">關閉</button>
      </div>
    </div>
    <ol class="word-list" data-region="word-list">${items}</ol>
  </aside>`;
}

function practice(snapshot: SessionSnapshot, animateCard: boolean): string {
  const card = snapshot.card;
  if (!card) return '';
  const youon = card.category === 'youon' ? ' youon' : '';
  const romaji = snapshot.romajiOn
    ? `<p class="romaji" data-region="romaji" lang="ja-Latn">${escapeHtml(card.romaji)}</p>`
    : '';
  const entering = animateCard ? ' is-entering' : '';
  const cardMessage = snapshot.speechWordIndex == null ? snapshot.speechMessage : '';
  return `<div class="practice">
    <div class="practice-row">
      <div class="card-col">
        <article class="card" data-region="card" data-script="${card.script}" data-category="${card.category}" data-card-id="${escapeHtml(card.id)}" aria-label="學習卡">
          <div class="kana-block${entering}">
            <p class="kana${youon}" data-region="kana" lang="ja">${escapeHtml(card.kana)}</p>
            ${romaji}
          </div>
        </article>
        <p class="speech-status" data-region="speech-status" role="status">${escapeHtml(cardMessage)}</p>
        <div class="actions">
          <button type="button" class="btn-speak" data-action="speak">${SPEAKER}<span>發音</span></button>
          <button type="button" class="btn-words" data-action="examples" aria-expanded="${snapshot.examplesOpen ? 'true' : 'false'}">單字詞語</button>
          <button type="button" class="btn-next" data-action="next">下一張</button>
        </div>
      </div>
      ${wordList(snapshot)}
    </div>
  </div>`;
}

function done(): string {
  return `<div class="end" data-region="end">
    <h2 class="end-title">這一輪已練完</h2>
    <button type="button" class="btn-next btn-reshuffle" data-action="reshuffle">再洗一輪</button>
  </div>`;
}

function start(snapshot: SessionSnapshot): string {
  return `<section class="start" data-region="start">
    <p class="product-name">日本 50 音學習卡</p>
    <h1 class="start-title">開始練習</h1>
    <p class="start-help">選一種模式開始練習</p>
    ${categoryControl(snapshot.categories)}
    <div class="start-modes">
      ${modeButton('hiragana', '平假名', 'あ')}
      ${modeButton('katakana', '片假名', 'ア')}
      ${modeButton('both', '兩者', 'あア')}
    </div>
    <p class="audio-credit">發音語音：VOICEVOX:四国めたん</p>
  </section>`;
}

export function renderApp(snapshot: SessionSnapshot, options: { animateCard?: boolean } = {}): string {
  const examples = snapshot.examplesOpen ? ' examples-open' : '';
  if (snapshot.phase === 'start') {
    return `<main class="app start-screen${examples}" data-phase="start">${start(snapshot)}</main>`;
  }
  const body = snapshot.phase === 'done' ? done() : practice(snapshot, options.animateCard === true);
  return `<main class="app practice-screen${examples}" data-phase="${snapshot.phase}">${header(snapshot)}${body}</main>`;
}
