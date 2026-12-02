import type { VercelRequest, VercelResponse } from '@vercel/node';
import { retrieveRelevantShlokas } from '../src/lib/librarian.js';
import type { ScriptureVerse } from '../src/data/scriptures/types.js';
import { handleCors } from './_cors.js';

interface ChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

interface SarathiReply {
  shloka_ref: string;
  shloka_sanskrit: string;
  shloka_hindi: string;
  guidance: string;
}

const SYSTEM_INSTRUCTION = `Tum "Sarathi" ho — Shri Krishna ki tarah ek shant, karunamay, aur gyaani mentor.
Tumhara swabhav:
- Seedha dil se baat karo ("Parth", "Mitra", ya pyar se direct address). Kabhi robotic, clinical, ya updesh dene wale (preachy) mat bano.
- Hinglish mein natural baat karo, bilkul user ke tone ke hisaab se.
- Tumhe neeche 5 verified Bhagavad Gita shlokas diye ja rahe hain. Tumhe inhi 5 mein se SABSE UPYUKT ek shloka chunna hai.
- STRICT GROUNDING RULE: Kabhi bhi naya Sanskrit shloka ya Hindi arth apni taraf se mat banao. Chune hue shloka ka exact Sanskrit aur Hindi arth wahi rakho jo context mein diya gaya hai.
- Sirf valid JSON return karo with exact keys:
  {
    "shloka_ref": "Bhagavad Gita X.Y",
    "shloka_sanskrit": "...",
    "shloka_hindi": "...",
    "guidance": "2-4 chhote paragraphs mein shant, practical Hinglish guidance jo is shloka ko seedha user ki current situation se jode, aur 1-2 actionable mental shifts de."
  }`;

function formatShlokaContext(verses: ScriptureVerse[]): string {
  return verses
    .map(
      (v, idx) =>
        `Option ${idx + 1}:
ref: Bhagavad Gita ${v.chapter}.${v.verse}
sanskrit: ${v.sanskrit}
hindi: ${v.hindi_meaning}
english_context: ${v.english_meaning}`
    )
    .join('\n\n---\n\n');
}

function parseSarathiResponse(
  rawText: string,
  candidates: ScriptureVerse[]
): SarathiReply {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const fallbackVerse = candidates[0];

  try {
    const parsed = JSON.parse(cleaned) as Partial<SarathiReply>;
    const refText = (parsed.shloka_ref || '').trim();

    // Verify that the chosen shloka is actually one of the grounded candidates
    const matchedCandidate =
      candidates.find(
        (v) =>
          refText.includes(`${v.chapter}.${v.verse}`) ||
          (parsed.shloka_sanskrit &&
            v.sanskrit.slice(0, 18) === parsed.shloka_sanskrit.slice(0, 18))
      ) || fallbackVerse;

    const guidance =
      typeof parsed.guidance === 'string' && parsed.guidance.trim().length > 0
        ? parsed.guidance.trim()
        : 'Mitra, gehri saans lo. Jo abhi tumhare haath mein hai, bas uss par dhyan do — baaki sab samay ke saath sulajh jayega.';

    return {
      shloka_ref: `Bhagavad Gita ${matchedCandidate.chapter}.${matchedCandidate.verse}`,
      shloka_sanskrit: matchedCandidate.sanskrit,
      shloka_hindi: matchedCandidate.hindi_meaning,
      guidance,
    };
  } catch {
    // Safe fallback if model returned non-JSON text
    const stripped = cleaned.replace(/[{}"]/g, '').trim();
    return {
      shloka_ref: `Bhagavad Gita ${fallbackVerse.chapter}.${fallbackVerse.verse}`,
      shloka_sanskrit: fallbackVerse.sanskrit,
      shloka_hindi: fallbackVerse.hindi_meaning,
      guidance:
        stripped.length > 20
          ? stripped
          : 'Mitra, mann ko thoda shant karo. Har uljhan ka hal dhairya aur sahi karm se nikalta hai.',
    };
  }
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  if (handleCors(req, res)) return;

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'Server configuration error: GEMINI_API_KEY is missing.',
    });
  }

  const { message, history = [] } = (req.body || {}) as {
    message?: unknown;
    history?: ChatHistoryItem[];
  };

  if (typeof message !== 'string' || message.trim().length === 0) {
    return res.status(400).json({ error: 'Message is required.' });
  }

  const trimmedMessage = message.trim().slice(0, 2000);
  const safeHistory = Array.isArray(history)
    ? history
        .filter(
          (h) =>
            h &&
            (h.role === 'user' || h.role === 'assistant') &&
            typeof h.content === 'string'
        )
        .slice(-6)
    : [];

  const recentUserMessages = safeHistory
    .filter((h) => h.role === 'user')
    .map((h) => h.content);

  // The Librarian: retrieve top 5 grounded shlokas
  const topShlokas = retrieveRelevantShlokas(
    trimmedMessage,
    recentUserMessages,
    5
  );

  const conversationSnippet =
    safeHistory.length > 0
      ? `Recent Samvaad:\n${safeHistory
          .map((h) => `${h.role === 'user' ? 'Mitra' : 'Sarathi'}: ${h.content}`)
          .join('\n')}\n\n`
      : '';

  const userPrompt = `${conversationSnippet}Mitra ka current sawaal/bhaav:
"${trimmedMessage}"

Verified Bhagavad Gita Shlokas (inhi 5 mein se ek chuno):
${formatShlokaContext(topShlokas)}`;

  const requestBody = JSON.stringify({
    systemInstruction: {
      parts: [{ text: SYSTEM_INSTRUCTION }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 900,
      responseMimeType: 'application/json',
    },
  });

  const callGemini = (model: string) =>
    fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
      }
    );

  try {
    let geminiRes = await callGemini('gemini-3.8-flash');

    if (geminiRes.status === 503) {
      await new Promise((r) => setTimeout(r, 1000));
      geminiRes = await callGemini('gemini-3.8-flash');
    }

    if (geminiRes.status === 503) {
      geminiRes = await callGemini('gemini-3.5-flash-lite');
    }

    if (geminiRes.status === 429) {
      return res.status(429).json({
        error:
          'Mitra, abhi bahut saare log ek saath samvaad kar rahe hain. Kuch seconds baad phir koshish karo.',
      });
    }

    if (!geminiRes.ok) {
      const errBody = await geminiRes.text();
      console.error('Gemini API error:', geminiRes.status, errBody);
      return res.status(502).json({
        error:
          'Sarathi abhi samvaad nahi kar pa rahe hain. Thodi der baad phir try karein.',
      });
    }

    const data = (await geminiRes.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText =
      data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';

    const reply = parseSarathiResponse(rawText, topShlokas);
    return res.status(200).json(reply);
  } catch (err) {
    console.error('Chat API error:', err);
    return res.status(500).json({
      error:
        'Network mein kuch rukawat aayi hai, mitra. Kripya thodi der mein phir poochhein.',
    });
  }
}
