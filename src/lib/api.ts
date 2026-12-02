import { Capacitor } from '@capacitor/core';

const PROD_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') ||
  'https://bhagwad-gita-bay.vercel.app';

/**
 * Resolves API endpoints: relative `/api/...` on web/PWA,
 * and absolute live Vercel URL inside the native Capacitor shell.
 */
export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (Capacitor.isNativePlatform()) {
    return `${PROD_API_BASE_URL}${normalizedPath}`;
  }
  return normalizedPath;
}
