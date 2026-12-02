import fs from 'node:fs';
import path from 'node:path';

const CHAPTER_VERSES = [
  47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 35, 27, 20, 24, 28, 78,
];

const THEME_PATTERNS = {
  stress: [
    'peace', 'calm', 'tranquil', 'restless', 'agitated', 'steady', 'mind',
    'control', 'equanimity', 'balance', 'troubled', 'anxiety', 'serene',
  ],
  anger: [
    'anger', 'wrath', 'rage', 'desire', 'lust', 'greed', 'passion', 'enemy',
    'hatred', 'envy', 'jealous', 'fury', 'ire',
  ],
  fear: [
    'fear', 'afraid', 'terror', 'courage', 'fearless', 'dread', 'death',
    'protect', 'refuge', 'shelter', 'tremble', 'coward',
  ],
  duty: [
    'duty', 'action', 'work', 'karma', 'perform', 'dharma', 'righteous',
    'obligation', 'service', 'effort', 'deed', 'undertake',
  ],
  confusion: [
    'confusion', 'delusion', 'doubt', 'bewilder', 'perplex', 'ignorance',
    'wisdom', 'knowledge', 'truth', 'clarity', 'discern', 'path', 'decision',
  ],
  detachment: [
    'detach', 'attach', 'fruit', 'result', 'renounce', 'desireless',
    'unattached', 'bondage', 'liberation', 'freedom', 'abandon', 'surrender',
  ],
  grief: [
    'grief', 'sorrow', 'mourn', 'lament', 'pain', 'suffer', 'misery',
    'tears', 'weep', 'sad', 'distress', 'loss', 'soul', 'immortal',
  ],
  ego: [
    'ego', 'pride', 'arrogance', 'selfish', 'humble', 'humility', 'vanity',
    'boast', 'doer', 'conceit', 'mine', 'i-ness',
  ],
  patience: [
    'patience', 'forbearance', 'endure', 'tolerate', 'steadfast', 'persever',
    'practice', 'gradual', 'calmness', 'firm', 'unshaken',
  ],
  failure: [
    'success', 'failure', 'gain', 'loss', 'victory', 'defeat', 'profit',
    'fortune', 'adversity', 'fallen', 'strive', 'fall',
  ],
  relationships: [
    'friend', 'enemy', 'family', 'kinsmen', 'brother', 'teacher', 'compassion',
    'love', 'devotee', 'dear', 'equal', 'all beings', 'hatred', 'forgive',
  ],
};

function extractThemes(english) {
  const lower = (english || '').toLowerCase();
  const matched = [];
  for (const [theme, keywords] of Object.entries(THEME_PATTERNS)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      matched.push(theme);
    }
  }
  return matched.length > 0 ? matched : ['duty'];
}

function cleanHindi(text) {
  if (!text) return '';
  return text
    .replace(/^।+\s*\d+\.\d+\s*।+\s*/u, '')
    .replace(/।+$/u, '।')
    .replace(/\?/g, '।')
    .trim();
}

function cleanEnglish(text) {
  if (!text) return '';
  return text.replace(/^\d+\.\d+\s+/, '').trim();
}

async function fetchVerse(chapter, verse) {
  const url = `https://vedicscriptures.github.io/slok/${chapter}/${verse}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const hindi =
        cleanHindi(data.tej?.ht) ||
        cleanHindi(data.rams?.ht) ||
        cleanHindi(data.chinmay?.hc) ||
        '';
      const english =
        cleanEnglish(data.siva?.et) ||
        cleanEnglish(data.adi?.et) ||
        cleanEnglish(data.purohit?.et) ||
        cleanEnglish(data.gambir?.et) ||
        '';

      return {
        id: `BG ${chapter}.${verse}`,
        chapter,
        verse,
        sanskrit: (data.slok || '').trim(),
        hindi_meaning: hindi,
        english_meaning: english,
        themes: extractThemes(english),
      };
    } catch (err) {
      if (attempt === 3) {
        console.error(`Failed BG ${chapter}.${verse}:`, err.message);
        return null;
      }
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
}

async function main() {
  const tasks = [];
  for (let c = 1; c <= CHAPTER_VERSES.length; c++) {
    for (let v = 1; v <= CHAPTER_VERSES[c - 1]; v++) {
      tasks.push({ chapter: c, verse: v });
    }
  }

  console.log(`Fetching ${tasks.length} Bhagavad Gita verses...`);
  const results = [];
  const BATCH_SIZE = 25;

  for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
    const batch = tasks.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map((t) => fetchVerse(t.chapter, t.verse))
    );
    results.push(...batchResults.filter(Boolean));
    process.stdout.write(`\rProgress: ${Math.min(i + BATCH_SIZE, tasks.length)}/${tasks.length}`);
  }
  console.log('\nSorting verses...');
  results.sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);

  const outPath = path.resolve('src/data/scriptures/bhagavad-gita.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2), 'utf-8');
  console.log(`Saved ${results.length} verses to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
