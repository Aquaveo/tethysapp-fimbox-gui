// reactapp/src/lib/realJobs.ts — the client for real FIMbox event runs: the
// Tethys endpoints in tethysapp/fimbox_gui/controllers.py (api/real-runs/…).
// They exist only in the portal; under `npm run dev` the calls fail with a
// message saying so.
import { parseRealRun, type RealRun } from './realRun';

/** The app's URL prefix: Tethys serves it under /apps/fimbox-gui/. */
const APP_ROOT = import.meta.env.PROD ? '/apps/fimbox-gui' : '';
const API = `${APP_ROOT}/api`;

export type JobStageKey = 'streamflow' | 'floodmap';

export interface JobStatus {
  id: string;
  state: 'queued' | 'running' | 'succeeded' | 'failed';
  stages: Partial<Record<JobStageKey, { state: 'running' | 'done' | 'failed'; startedAt?: number; endedAt?: number }>>;
  error?: string;
  /** The streamflow window FIMbox searched for the peak. */
  window: { start: string; end: string };
  /** The last lines of FIMbox's processing.log. */
  log: string[];
}

export class JobError extends Error {}

let csrfReady: Promise<void> | null = null;

function csrfToken(): string {
  const m = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  if ((init.method ?? 'GET') !== 'GET') {
    // Tethys URLs end in '/'; without it Django redirects and a POST is lost.
    csrfReady ??= fetch(`${API}/csrf/`).then((res) => {
      if (!res.ok) throw new Error(`CSRF setup answered ${res.status}`);
    });
    try {
      await csrfReady;
    } catch (err) {
      csrfReady = null; // try again next time instead of failing every POST
      throw new JobError(`Could not reach the FIMbox GUI server (${err instanceof Error ? err.message : err}).`);
    }
    init.headers = { ...(init.headers as object), 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken() };
  }
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, init);
  } catch {
    throw new JobError('Could not reach the FIMbox GUI server.');
  }
  const isJson = res.headers.get('content-type')?.includes('json');
  const body = isJson ? await res.json() as T & { error?: string } : null;
  if (!res.ok || !body) {
    if (!isJson && !import.meta.env.PROD) throw new JobError('Real runs need the Tethys portal; `npm run dev` has no back end.');
    throw new JobError(body?.error ?? `The server answered ${res.status}.`);
  }
  return body;
}

/** Start a real event run; returns its id. */
export async function startRealJob(huc8: string, datetime: string): Promise<string> {
  const { id } = await call<{ id: string }>('/real-runs/', { method: 'POST', body: JSON.stringify({ huc8, datetime }) });
  return id;
}

export function jobStatus(id: string): Promise<JobStatus> {
  return call<JobStatus>(`/real-runs/${id}/`);
}

/** The finished run's exported bundle (same format as public/real-run/). */
export async function jobResult(id: string): Promise<RealRun> {
  const dir = `${API}/real-runs/${id}/files/`;
  // parseRealRun appends file names; Tethys routes need the trailing slash.
  const raw = await call<unknown>(`/real-runs/${id}/files/run.json/`);
  const real = parseRealRun(raw, dir);
  const withSlash = (url: string) => (url.endsWith('/') ? url : `${url}/`);
  real.result.floodImage.url = withSlash(real.result.floodImage.url);
  real.result.downloads = { extent: withSlash(real.result.downloads.extent), depth: withSlash(real.result.downloads.depth) };
  return real;
}
