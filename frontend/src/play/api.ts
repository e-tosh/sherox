// Thin, failure-tolerant client. The game never waits on the network to move on:
// answers live in localStorage first and are synced in the background (state.ts outbox).
// Same origin, under the app's base path (e.g. /servey-play/api/v1). VITE_API_BASE overrides it for a split deploy.
const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? import.meta.env.BASE_URL.replace(/\/$/, '');
const OFFLINE = import.meta.env.VITE_OFFLINE === '1';
const TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  constructor(public status: number, public detail: unknown) { super(`HTTP ${status}`); }
}

async function call<T>(method: string, path: string, body?: unknown, retries = 2): Promise<T> {
  if (OFFLINE) throw new Error('offline mode');
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    let wait = 500 * 2 ** i;
    try {
      const res = await fetch(`${BASE}/api/v1${path}`, {
        method,
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        keepalive: method !== 'GET' && JSON.stringify(body ?? '').length < 60_000,
        signal: AbortSignal.timeout?.(TIMEOUT_MS),
      });
      if (res.status === 204) return undefined as T;
      if (res.ok) return (await res.json()) as T;
      const detail = await res.json().catch(() => null);
      if (res.status === 429) {
        // shared Wi-Fi / mobile CGNAT: back off properly (Retry-After if the server sent one)
        wait = Math.max(wait, Number(res.headers.get('retry-after')) * 1000 || 4000 * 2 ** i);
        lastErr = new ApiError(429, detail);
      } else if (res.status < 500) throw new ApiError(res.status, detail); // 4xx: retrying won't help
      else lastErr = new ApiError(res.status, detail);
    } catch (e) {
      if (e instanceof ApiError && e.status < 500 && e.status !== 429) throw e;
      lastErr = e;
    }
    if (i < retries) await new Promise((r) => setTimeout(r, wait));
  }
  throw lastErr;
}

export interface StartOut { session_id: string; share_code: string; attempt_number: number; attributed: boolean }
export interface CompleteOut { persona: string | null; pass_no: number | null; share_code: string }
export interface LiveOut { count: number; phase: 'founding' | 'live'; spots_left: number; peeves_smashed: number; events: { city: string; peeve: string; minutes_ago: number }[] }

export const api = {
  start: (b: { device_token: string; lang: string; ref?: string | null; utm: Record<string, string> }) => call<StartOut>('POST', '/sessions', b),
  progress: (id: string, b: object) => call<void>('PUT', `/sessions/${id}/progress`, b, 1),
  complete: (id: string, b: object) => call<CompleteOut>('POST', `/sessions/${id}/complete`, b),
  open: (b: { device_token: string; ref?: string | null; utm: Record<string, string> }) => call<void>('POST', '/open', b, 1),
  lead: (b: object) => call<{ ok: boolean }>('POST', '/leads', b, 1),
  live: () => call<LiveOut>('GET', '/live', undefined, 0),
  liveCity: (city: string, peeve: string) =>
    call<{ city: string | null; count: number }>('GET', `/live/city?city=${encodeURIComponent(city)}&peeve=${encodeURIComponent(peeve)}`, undefined, 0),
};
