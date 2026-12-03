export type Script = 'hiragana' | 'katakana';
export type Mode = Script | 'both';
export type Category = 'seion' | 'dakuon' | 'handakuon' | 'youon';
export type Phase = 'start' | 'practice' | 'done';

export interface ExampleWord {
  word: string;
  gloss: string;
}

export interface MoraEntry {
  kana: string;
  romaji: string;
  category: Category;
  hiraganaWords: ExampleWord[];
  katakanaWords: ExampleWord[];
}

export interface Card {
  id: string;
  script: Script;
  kana: string;
  romaji: string;
  category: Category;
  words: [ExampleWord, ExampleWord, ExampleWord];
}
