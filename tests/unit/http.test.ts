import { describe, expect, it } from 'vitest';
import { fetchJson, HttpError, TimeoutError } from '../../src/lib/http.ts';

const noSleep = async () => {};

function fakeFetch(
  responses: Array<() => Response | Promise<Response>>,
): typeof fetch & { calls: number } {
  let i = 0;
  const impl = async (): Promise<Response> => {
    const make = responses[Math.min(i, responses.length - 1)];
    i += 1;
    fn.calls = i;
    if (!make) throw new Error('no response');
    return make();
  };
  const fn: typeof fetch & { calls: number } = Object.assign(impl as typeof fetch, { calls: 0 });
  return fn;
}

describe('fetchJson', () => {
  it('parses JSON', async () => {
    const f = fakeFetch([() => new Response('{"a":1}')]);
    await expect(fetchJson('https://x.test', { fetchImpl: f })).resolves.toEqual({ a: 1 });
  });
  it('retries server errors with backoff, then succeeds', async () => {
    const waits: number[] = [];
    const f = fakeFetch([
      () => new Response('oops', { status: 502 }),
      () => new Response('oops', { status: 503 }),
      () => new Response('[1]'),
    ]);
    const out = await fetchJson('https://x.test', {
      fetchImpl: f,
      retries: 3,
      backoffMs: 100,
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    expect(out).toEqual([1]);
    expect(waits).toEqual([100, 200]);
  });
  it('gives up after the retry budget', async () => {
    const f = fakeFetch([() => new Response('x', { status: 500 })]);
    await expect(
      fetchJson('https://x.test', { fetchImpl: f, retries: 3, sleep: noSleep }),
    ).rejects.toBeInstanceOf(HttpError);
    expect(f.calls).toBe(4);
  });
  it('does not retry a 404', async () => {
    const f = fakeFetch([() => new Response('x', { status: 404 })]);
    await expect(
      fetchJson('https://x.test', { fetchImpl: f, retries: 3, sleep: noSleep }),
    ).rejects.toMatchObject({
      status: 404,
    });
    expect(f.calls).toBe(1);
  });
  it('does retry a 429', async () => {
    const f = fakeFetch([() => new Response('x', { status: 429 }), () => new Response('{}')]);
    await expect(
      fetchJson('https://x.test', { fetchImpl: f, retries: 2, sleep: noSleep }),
    ).resolves.toEqual({});
  });
  it('rejects HTML anti-bot pages as not JSON', async () => {
    const f = fakeFetch([() => new Response('<!doctype html><title></title>')]);
    await expect(fetchJson('https://x.test', { fetchImpl: f })).rejects.toThrow(/not JSON/);
  });
  it('times out', async () => {
    await expect(
      fetchJson('https://x.test', { fetchImpl: hanging(), timeoutMs: 20 }),
    ).rejects.toBeInstanceOf(TimeoutError);
  });
  it('retries a timeout at most once, whatever the retry budget', async () => {
    const hang = hanging();
    await expect(
      fetchJson('https://x.test', { fetchImpl: hang, timeoutMs: 20, retries: 3, sleep: noSleep }),
    ).rejects.toBeInstanceOf(TimeoutError);
    expect(hang.calls).toBe(2);
  });
  it('still retries server errors after a timeout', async () => {
    let i = 0;
    const f = (async (_url: string, init?: RequestInit) => {
      i += 1;
      if (i === 1) return hanging()(_url, init);
      if (i === 2) return new Response('x', { status: 503 });
      return new Response('{"ok":true}');
    }) as typeof fetch;
    await expect(
      fetchJson('https://x.test', { fetchImpl: f, timeoutMs: 20, retries: 3, sleep: noSleep }),
    ).resolves.toEqual({ ok: true });
  });
  it('stops at once, without retrying, when the caller’s signal aborts', async () => {
    const hang = hanging();
    const stop = new AbortController();
    const reason = new Error('out of time');
    setTimeout(() => stop.abort(reason), 20);
    const started = Date.now();
    await expect(
      fetchJson('https://x.test', {
        fetchImpl: hang,
        timeoutMs: 5_000,
        retries: 3,
        signal: stop.signal,
      }),
    ).rejects.toBe(reason);
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(hang.calls).toBe(1);
    await expect(
      fetchJson('https://x.test', { fetchImpl: hang, signal: stop.signal }),
    ).rejects.toBe(reason);
    expect(hang.calls).toBe(1);
  });
  it('cuts a backoff wait short when the caller’s signal aborts', async () => {
    const stop = new AbortController();
    const f = fakeFetch([() => new Response('x', { status: 503 })]);
    setTimeout(() => stop.abort(new Error('out of time')), 20);
    const started = Date.now();
    await expect(
      fetchJson('https://x.test', {
        fetchImpl: f,
        retries: 3,
        backoffMs: 5_000,
        signal: stop.signal,
      }),
    ).rejects.toThrow('out of time');
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(f.calls).toBe(1);
  });
});

/** A source that never answers until the request is aborted. */
function hanging(): typeof fetch & { calls: number } {
  const impl = (_url: string | URL | Request, init?: RequestInit) => {
    fn.calls += 1;
    return new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener('abort', () =>
        reject(new DOMException('aborted', 'AbortError')),
      );
    });
  };
  const fn: typeof fetch & { calls: number } = Object.assign(impl as typeof fetch, { calls: 0 });
  return fn;
}
