/**
 * Text passed to Japanese TTS for one example word.
 * Kanji surface forms use the kana reading in fullwidth parentheses.
 * A word that is already kana is spoken as written.
 * 「食事（しょくじ）」 → 「しょくじ」, not the card mora and not the Chinese gloss.
 */
export function speechTextForWord(display: string): string {
  const matches = [...display.matchAll(/（([^）]+)）/g)];
  const reading = matches.at(-1)?.[1]?.trim();
  if (reading) return reading;
  return display.trim();
}
