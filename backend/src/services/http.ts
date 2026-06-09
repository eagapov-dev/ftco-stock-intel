// Fetch wrapper: timeout + exponential backoff for flaky upstreams. Node 20 fetch.

export interface FetchOpts {
  retries?: number;
  timeoutMs?: number;
  baseDelayMs?: number;
}

/** Error carrying the upstream HTTP status, so retry decisions are made on a
 *  typed field rather than by string-matching the message. */
export class UpstreamError extends Error {
  constructor(readonly status: number) {
    super(`Upstream status ${status}`);
    this.name = "UpstreamError";
  }
}

/** A status is worth retrying if the upstream is rate-limiting (429) or having
 *  a transient server-side problem (5xx). Pure + unit-tested. */
export function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

/** Whether a thrown error should be retried: typed upstream errors by status,
 *  plus transport-level failures (aborted timeout, network). Pure + tested. */
export function isRetryableError(err: unknown): boolean {
  if (err instanceof UpstreamError) return isRetryableStatus(err.status);
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes("abort") || msg.includes("network") || msg.includes("fetch failed");
}

async function withRetry<T>(fn: (signal: AbortSignal) => Promise<T>, opts: FetchOpts): Promise<T> {
  const { retries = 2, timeoutMs = 6000, baseDelayMs = 300 } = opts;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fn(ctrl.signal);
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isRetryableError(err)) {
        await sleep(baseDelayMs * 2 ** attempt);
        continue;
      }
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/** Single place that performs the request and maps a non-OK status to a typed
 *  error. Both fetchJson and fetchText build on this (DRY). */
async function request(url: string, signal: AbortSignal): Promise<Response> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new UpstreamError(res.status);
  return res;
}

export function fetchJson<T>(url: string, opts: FetchOpts = {}): Promise<T> {
  return withRetry(async (signal) => (await request(url, signal)).json() as Promise<T>, opts);
}

export function fetchText(url: string, opts: FetchOpts = {}): Promise<string> {
  return withRetry(async (signal) => (await request(url, signal)).text(), opts);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
