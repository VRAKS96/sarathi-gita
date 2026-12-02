const PREFERRED_VOICE_NAMES = [
  'google हिन्दी',
  'microsoft hemant',
  'lekha',
  'rishi',
];

export interface SpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Strips markdown formatting, shloka badges, and decorative symbols
 * so Devanagari shlokas, Hindi meanings, and Hinglish guidance read naturally.
 */
export function cleanTextForSpeech(rawText: string): string {
  return rawText
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // [label](url) -> label
    .replace(/```[\s\S]*?```/g, ' ') // fenced code blocks
    .replace(/`([^`]+)`/g, '$1') // inline code
    .replace(/^#{1,6}\s+/gm, '') // markdown headings
    .replace(/[*_~>#|]/g, ' ') // markdown emphasis/symbols
    .replace(/[•·॥]/g, '. ') // verse/list separators as natural pauses
    .replace(/\s*\n+\s*/g, '. ') // line breaks as gentle pauses
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function pickBestIndianVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  for (const preferred of PREFERRED_VOICE_NAMES) {
    const match = voices.find((v) => v.name.toLowerCase().includes(preferred));
    if (match) return match;
  }

  const hiVoice = voices.find((v) => v.lang.toLowerCase().startsWith('hi-in'));
  if (hiVoice) return hiVoice;

  const enInVoice = voices.find((v) => v.lang.toLowerCase().startsWith('en-in'));
  if (enInVoice) return enInVoice;

  const anyHindi = voices.find((v) => v.lang.toLowerCase().startsWith('hi'));
  if (anyHindi) return anyHindi;

  return voices.find((v) => v.default) || voices[0] || null;
}

function loadVoicesAsync(): Promise<SpeechSynthesisVoice[]> {
  if (!isSpeechSupported()) return Promise.resolve([]);

  const synth = window.speechSynthesis;
  const existing = synth.getVoices();
  if (existing.length > 0) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let resolved = false;
    const finish = () => {
      if (resolved) return;
      resolved = true;
      synth.removeEventListener('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    synth.addEventListener('voiceschanged', finish);
    setTimeout(finish, 400);
  });
}

let activeToken = 0;

export function stopSpeaking(): void {
  activeToken += 1;
  if (isSpeechSupported()) {
    window.speechSynthesis.cancel();
  }
}

export async function speakSarathiReply(
  parts: {
    shlokaRef?: string | null;
    shlokaSanskrit?: string | null;
    shlokaHindi?: string | null;
    guidance: string;
  },
  callbacks?: SpeakCallbacks
): Promise<void> {
  if (!isSpeechSupported()) {
    callbacks?.onError?.();
    return;
  }

  stopSpeaking();
  const myToken = activeToken;

  const segments = [
    parts.shlokaSanskrit,
    parts.shlokaHindi,
    parts.guidance,
  ]
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map(cleanTextForSpeech)
    .filter(Boolean);

  const fullText = segments.join('. ');
  if (!fullText) {
    callbacks?.onEnd?.();
    return;
  }

  const voices = await loadVoicesAsync();
  if (myToken !== activeToken) return;

  const synth = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(fullText);
  const chosenVoice = pickBestIndianVoice(voices);
  if (chosenVoice) {
    utterance.voice = chosenVoice;
    utterance.lang = chosenVoice.lang;
  } else {
    utterance.lang = 'hi-IN';
  }

  // Calm, meditative Krishna cadence
  utterance.rate = 0.92;
  utterance.pitch = 0.95;
  utterance.volume = 1;

  utterance.onstart = () => {
    if (myToken === activeToken) callbacks?.onStart?.();
  };
  utterance.onend = () => {
    if (myToken === activeToken) callbacks?.onEnd?.();
  };
  utterance.onerror = () => {
    if (myToken === activeToken) callbacks?.onError?.();
  };

  synth.speak(utterance);
}
