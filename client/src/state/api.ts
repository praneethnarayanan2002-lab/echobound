import type { InstrumentId, Mood, MotifId } from '../shared/music';
import type { JourneyView, RunView } from './types';

/** An API failure. `view` is the server's latest truth when it sent one. */
export class ApiFailure extends Error {
  status: number;
  code: string;
  view: RunView | null;
  constructor(status: number, code: string, message: string, view: RunView | null = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.view = view;
  }
}

export function newRequestId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      credentials: 'same-origin',
      headers: init?.body ? { 'content-type': 'application/json' } : undefined,
      ...init,
    });
  } catch {
    throw new ApiFailure(0, 'network', 'The town is out of reach. Check that the server is running.');
  }
  let body: unknown = null;
  try { body = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const b = (body ?? {}) as { error?: string; message?: string; view?: RunView };
    throw new ApiFailure(res.status, b.error ?? 'http_error', b.message ?? `Request failed (${res.status}).`, b.view ?? null);
  }
  return body as T;
}

/** Retry transient failures with the same body, so request IDs keep writes idempotent. */
async function withRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); } catch (e) {
      last = e;
      const f = e as ApiFailure;
      if (!(f instanceof ApiFailure) || (f.status !== 0 && f.status < 500)) throw e;
      await new Promise((r) => setTimeout(r, 350 * (i + 1)));
    }
  }
  throw last;
}

export const api = {
  session: () => withRetry(() => call<{ ok: boolean; resumed: boolean; latestRunId: string | null }>('/api/session', { method: 'POST' })),
  createRun: (motifId: MotifId, motifName: string, mood: Mood, preferredInstrument: InstrumentId, requestId: string) =>
    withRetry(() => call<RunView>('/api/runs', { method: 'POST', body: JSON.stringify({ motifId, motifName: motifName || null, mood, preferredInstrument, requestId }) })),
  getRun: (runId: string) => withRetry(() => call<RunView>(`/api/runs/${runId}`)),
  choose: (runId: string, choiceId: string, expectedVersion: number, requestId: string) =>
    withRetry(() => call<RunView>(`/api/runs/${runId}/choices`, { method: 'POST', body: JSON.stringify({ choiceId, expectedVersion, requestId }) })),
  scene: (runId: string, version: number) => call<{ status: 'ready' | 'pending' }>(`/api/runs/${runId}/scenes/${version}`),
  preferences: (runId: string, prefs: { mood?: Mood; preferredInstrument?: InstrumentId }) =>
    withRetry(() => call<RunView>(`/api/runs/${runId}/preferences`, { method: 'PATCH', body: JSON.stringify(prefs) })),
  journey: (runId: string) => withRetry(() => call<JourneyView>(`/api/runs/${runId}/journey`)),
};
