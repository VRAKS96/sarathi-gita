import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * Applies permissive CORS headers for web and Capacitor native WebView clients.
 * Returns true if the request was a preflight OPTIONS request and already handled.
 */
export function handleCors(req: VercelRequest, res: VercelResponse): boolean {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }

  return false;
}
