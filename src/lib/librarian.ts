import { getAllScriptureVerses } from '../data/scriptures/index.js';
import type { ScriptureVerse, ThemeTag } from '../data/scriptures/types.js';

const HINGLISH_THEME_MAP: Record<ThemeTag, string[]> = {
  stress: [
    'stress', 'tension', 'pareshan', 'anxiety', 'anxious', 'overwhelm',
    'chinta', 'ghabrahat', 'shant', 'shanti', 'bechain', 'restless',
    'pressure', 'burnout', 'thak', 'tired', 'neend', 'peace', 'calm',
    'mann', 'mind', 'overthink', 'soch',
  ],
  anger: [
    'gussa', 'anger', 'angry', 'krodh', 'frustrat', 'irritat', 'naraz',
    'chid', 'rage', 'hate', 'nafrat', 'temper', 'chillana', 'ladai',
  ],
  fear: [
    'dar', 'darr', 'fear', 'scared', 'afraid', 'bhay', 'nervous', 'future',
    'insecure', 'kya hoga', 'risk', 'dread', 'himmat', 'courage', 'death',
  ],
  duty: [
    'duty', 'kaam', 'karma', 'work', 'job', 'career', 'farz', 'mehnat',
    'padhai', 'study', 'exam', 'business', 'responsibility', 'kartavya',
    'focus', 'discipline', 'lazy', 'alas', 'procrastinat',
  ],
  confusion: [
    'confus', 'duvidha', 'decision', 'decide', 'kya karu', 'kya karun',
    'samajh', 'choose', 'choice', 'lost', 'bhatak', 'raasta', 'direction',
    'clarity', 'doubt', 'shak', 'dilemma', 'options', 'pata nahi',
  ],
  detachment: [
    'detach', 'attach', 'moh', 'let go', 'chhod', 'expect', 'expectation',
    'result', 'phal', 'outcome', 'desire', 'iccha', 'obsess', 'control',
    'surrender', 'greedy', 'lalach',
  ],
  grief: [
    'dukh', 'sad', 'grief', 'cry', 'rona', 'heartbreak', 'hurt', 'pain',
    'dard', 'toot', 'akela', 'lonely', 'empty', 'loss', 'kho', 'miss',
    'depress', 'hopeless', 'udaas', 'nirash',
  ],
  ego: [
    'ego', 'ahankar', 'pride', 'proud', 'jealous', 'jalan', 'compare',
    'tulna', 'arrogant', 'ghamand', 'log kya kahenge', 'respect', 'izzat',
    'insult', 'apman',
  ],
  patience: [
    'patience', 'sabr', 'dhairya', 'wait', 'intezaar', 'time', 'samay',
    'slow', 'give up', 'haar man', 'thak gaya', 'consistency', 'practice',
  ],
  failure: [
    'fail', 'failure', 'asafal', 'haar', 'mistake', 'galti', 'regret',
    'pachtava', 'reject', 'rejection', 'worthless', 'bekar', 'los', 'defeat',
    'nuksan', 'guilt',
  ],
  relationships: [
    'relation', 'rishta', 'rishte', 'family', 'parivar', 'maa', 'papa',
    'parents', 'friend', 'dost', 'partner', 'love', 'pyar', 'pyaar',
    'shaadi', 'marriage', 'breakup', 'dhoka', 'betray', 'trust', 'bharosa',
    'boss', 'colleague', 'people', 'log',
  ],
};

const STOP_WORDS = new Set([
  'hai', 'hain', 'ho', 'hu', 'hun', 'ka', 'ki', 'ke', 'ko', 'me', 'mein',
  'se', 'par', 'pe', 'aur', 'ya', 'kya', 'kyu', 'kyun', 'kaise', 'kar',
  'karu', 'karun', 'raha', 'rahi', 'rahe', 'bahut', 'bhi', 'nahi', 'na',
  'toh', 'to', 'ye', 'yeh', 'wo', 'woh', 'jab', 'tab', 'the', 'is', 'am',
  'are', 'was', 'were', 'in', 'on', 'at', 'for', 'of', 'with', 'and', 'or',
  'but', 'my', 'me', 'i', 'you', 'it', 'this', 'that', 'feel', 'feeling',
  'lag', 'laga', 'gaya', 'gayi', 'aaj', 'abhi', 'kuch', 'sab', 'koi',
]);

export function retrieveRelevantShlokas(
  query: string,
  recentUserMessages: string[] = [],
  limit = 5
): ScriptureVerse[] {
  const verses = getAllScriptureVerses();
  const combined = `${recentUserMessages.slice(-2).join(' ')} ${query}`.toLowerCase();

  // 1. Detect matching themes from Hinglish/English/Hindi cues
  const matchedThemes = new Set<ThemeTag>();
  for (const [theme, cues] of Object.entries(HINGLISH_THEME_MAP) as [ThemeTag, string[]][]) {
    if (cues.some((cue) => combined.includes(cue))) {
      matchedThemes.add(theme);
    }
  }

  // If no specific theme matched, default to duty + confusion + stress
  if (matchedThemes.size === 0) {
    matchedThemes.add('duty');
    matchedThemes.add('confusion');
    matchedThemes.add('stress');
  }

  // 2. Extract meaningful tokens for direct text matching
  const tokens = combined
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));

  // 3. Score each verse
  const scored = verses.map((verse) => {
    let score = 0;

    for (const theme of verse.themes) {
      if (matchedThemes.has(theme)) {
        score += 5;
      }
    }

    const engLower = verse.english_meaning.toLowerCase();
    const hinLower = verse.hindi_meaning.toLowerCase();

    for (const token of tokens) {
      if (engLower.includes(token)) score += 3;
      if (hinLower.includes(token)) score += 2.5;
    }

    // Slight preference for concise, practical counseling chapters (2, 3, 6, 12, 18)
    if ([2, 3, 6, 12, 18].includes(verse.chapter)) {
      score += 0.6;
    }

    // Prefer verses with both non-empty Sanskrit and Hindi meaning
    if (!verse.sanskrit || !verse.hindi_meaning) {
      score -= 10;
    }

    return { verse, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.verse);
}
