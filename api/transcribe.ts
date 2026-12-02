import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleCors } from './_cors.js';

const TRANSCRIBE_INSTRUCTION =
  "Transcribe the user's spoken audio verbatim. The user speaks in natural Hinglish (a mix of Hindi and English) or Hindi. Output Hindi words in clean Romanized Hinglish script (e.g., 'Yaar aaj bahut stress ho raha hai, samajh nahi aa raha kya karun') with proper punctuation. Return ONLY the transcribed text, nothing else.";

const ALLOWED_MIME_TYPES = new Set(['audio/webm', 'audio/mp4', 'audio/ogg']);

function normalizeMimeType(rawMime: unknown): string | null {
  if (typeof rawMime !== 'string') return null;
  const base = rawMime.split(';')[0]?.trim().toLowerCase();
  if (base === 'audio/m4a' || base === 'audio/x-m4a') return 'audio/mp4';
  return ALLOWED_MIME_TYPES.has(base) ? base : null;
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

  const { audio, mimeType } = (req.body || {}) as {
    audio?: unknown;
    mimeType?: unknown;
  };

  if (typeof audio !== 'string' || audio.trim().length === 0) {
    return res.status(400).json({ error: 'Audio data is required.' });
  }

  const normalizedMime = normalizeMimeType(mimeType);
  if (!normalizedMime) {
    return res.status(400).json({
      error: 'Unsupported audio format. Use audio/webm, audio/mp4, or audio/ogg.',
    });
  }

  // Strip optional data URL prefix if caller sent one
  const base64Data = audio.replace(/^data:[^;]+;base64,/, '').trim();

  const requestBody = JSON.stringify({
    systemInstruction: {
      parts: [{ text: TRANSCRIBE_INSTRUCTION }],
    },
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: normalizedMime,
              data: base64Data,
            },
          },
          {
            text: 'Transcribe this audio verbatim in clean Romanized Hinglish.',
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 500,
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
      await new Promise((r) => setTimeout(r, 800));
      geminiRes = await callGemini('gemini-3.8-flash');
    }

    if (geminiRes.status === 503) {
      geminiRes = await callGemini('gemini-3.5-flash-lite');
    }

    if (geminiRes.status === 429) {
      return res.status(429).json({
        error:
          'Abhi voice transcription busy hai, mitra. Kuch seconds baad phir try karein.',
      });
    }

    if (!geminiRes.ok) {
      const errBody = await geminiRes.text();
      console.error('Gemini transcribe error:', geminiRes.status, errBody);
      return res.status(502).json({
        error: 'Awaaz samajhne mein dikkat aayi. Kripya phir se bolein.',
      });
    }

    const data = (await geminiRes.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text = (data.candidates?.[0]?.content?.parts?.[0]?.text ?? '').trim();
    if (!text) {
      return res.status(422).json({
        error: 'Koi awaaz sunai nahi di. Kripya thoda saaf aur paas se bolein.',
      });
    }

    return res.status(200).json({ text });
  } catch (err) {
    console.error('Transcribe API error:', err);
    return res.status(500).json({
      error: 'Voice transcription mein network error aaya. Phir koshish karein.',
    });
  }
}
