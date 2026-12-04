/** fetch with a hard timeout and optional retries with exponential backoff. */

export class HttpError extends Error {
  override name = 'HttpError';
  readonly status: number;
  readonly url: string;
  constructor(status: number, url: string) {
    super(`HTTP ${status} for ${url}`);
    this.status = status;
    this.url = url;
  }
}

export class TimeoutError extends Error {
  override name = 'TimeoutError';
}

export interface FetchOptions {
  timeoutMs?: number;
  retries?: number;
  /**
   * How many of those retries a timeout may use. A source that has kept us
   * waiting twice is down, and asking it twice more only burns the time
   * budget. Default 1.
   */
  timeoutRetries?: number;
  backoffMs?: number;
  headers?: Record<string, string>;
  /** Stops the request and any retry at once, rejecting with the signal's reason. */
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new Error('Aborted');
}

/** `promise`, unless `signal` aborts first: then the signal's reason. */
export function unlessAborted<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortReason(signal));
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(abortReason(signal));
    signal.addEventListener('abort', stop, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}

async function fetchOnce(
  url: string,
  timeoutMs: number,
  headers: Record<string, string> | undefined,
  fetchImpl: typeof fetch,
  outer: AbortSignal | undefined,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const stop = () => controller.abort();
  outer?.addEventListener('abort', stop, { once: true });
  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      ...(headers ? { headers } : {}),
    });
    if (!res.ok) throw new HttpError(res.status, url);
    const text = await res.text();
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new SyntaxError(`Response from ${url} is not JSON`);
    }
  } catch (error) {
    if (outer?.aborted) throw abortReason(outer);
    if (controller.signal.aborted) throw new TimeoutError(`Timed out after ${timeoutMs}ms: ${url}`);
    throw error;
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', stop);
  }
}

/**
 * GET a URL and parse JSON. `retries` is the number of extra attempts after
 * the first one; the waits are backoffMs, 2×backoffMs, 4×backoffMs…
 */
export async function fetchJson(url: string, options: FetchOptions = {}): Promise<unknown> {
  const {
    timeoutMs = 10_000,
    retries = 0,
    timeoutRetries = 1,
    backoffMs = 1_000,
    headers,
    signal,
    fetchImpl = globalThis.fetch.bind(globalThis),
    sleep = defaultSleep,
  } = options;
  let lastError: unknown;
  let timeouts = 0;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw abortReason(signal);
    try {
      return await fetchOnce(url, timeoutMs, headers, fetchImpl, signal);
    } catch (error) {
      if (signal?.aborted) throw abortReason(signal);
      lastError = error;
      // A 4xx other than 429 will not get better by asking again.
      if (error instanceof HttpError && error.status >= 400 && error.status < 500) {
        if (error.status !== 429) break;
      }
      if (error instanceof TimeoutError && ++timeouts > timeoutRetries) break;
      if (attempt < retries) await unlessAborted(sleep(backoffMs * 2 ** attempt), signal);
    }
  }
  throw lastError;
}
