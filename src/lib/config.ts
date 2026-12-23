import type { DataSourceMode } from '../types/cricket';

const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '';
const rawWsUrl = (import.meta.env.VITE_WS_URL as string | undefined)?.trim() || '';
const rawMode = ((import.meta.env.VITE_DATA_MODE as string | undefined) || 'auto').toLowerCase();

export const APP_CONFIG = {
  apiBaseUrl: rawApiUrl.replace(/\/+$/, ''),
  wsBaseUrl: rawWsUrl.replace(/\/+$/, ''),
  siteUrl: ((import.meta.env.VITE_SITE_URL as string | undefined) || '').replace(/\/+$/, ''),
  dataMode: (rawMode === 'api' || rawMode === 'mock' ? rawMode : 'auto') as DataSourceMode,
  supportEmail: (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) || 'support@krikbuzz-live.example',
};

export function buildApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${APP_CONFIG.apiBaseUrl}${normalized}`;
}

export function buildWsUrl(matchId: string, sinceSeq: number): string {
  const params = new URLSearchParams({
    matchId,
    since: String(Math.max(0, Math.floor(sinceSeq))),
  });

  if (APP_CONFIG.wsBaseUrl) {
    return `${APP_CONFIG.wsBaseUrl}/ws?${params.toString()}`;
  }

  if (APP_CONFIG.apiBaseUrl) {
    const wsOrigin = APP_CONFIG.apiBaseUrl
      .replace(/^https:\/\//i, 'wss://')
      .replace(/^http:\/\//i, 'ws://');
    return `${wsOrigin}/ws?${params.toString()}`;
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws?${params.toString()}`;
}
