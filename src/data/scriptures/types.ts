export type ThemeTag =
  | 'stress'
  | 'anger'
  | 'fear'
  | 'duty'
  | 'confusion'
  | 'detachment'
  | 'grief'
  | 'ego'
  | 'patience'
  | 'failure'
  | 'relationships';

export interface ScriptureVerse {
  id: string;
  book?: string;
  chapter: number;
  verse: number;
  sanskrit: string;
  hindi_meaning: string;
  english_meaning: string;
  themes: ThemeTag[];
}

export interface ScriptureBook {
  id: string;
  title: string;
  verses: ScriptureVerse[];
}
