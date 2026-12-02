import bhagavadGitaData from './bhagavad-gita.json' with { type: 'json' };
import type { ScriptureBook, ScriptureVerse } from './types.js';

const bhagavadGitaVerses: ScriptureVerse[] = (bhagavadGitaData as ScriptureVerse[]).map(
  (v) => ({
    ...v,
    book: v.book ?? 'Bhagavad Gita',
  })
);

export const SCRIPTURE_BOOKS: ScriptureBook[] = [
  {
    id: 'bhagavad-gita',
    title: 'Bhagavad Gita',
    verses: bhagavadGitaVerses,
  },
];

export function getAllScriptureVerses(): ScriptureVerse[] {
  return SCRIPTURE_BOOKS.flatMap((book) => book.verses);
}

export type { ScriptureBook, ScriptureVerse, ThemeTag } from './types';
