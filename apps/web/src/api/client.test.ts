import { describe, expect, it, vi } from 'vitest';
import { ApiError, apiGet, pathOf } from './client';

describe('pathOf', () => {
  it('takes the path from an endpoint key', () => {
    expect(pathOf('GET /health')).toBe('/health');
  });
});

describe('apiGet', () => {
  it('calls the /api-prefixed path and returns the JSON body', async () => {
    const fetchMock = vi.fn(async () => Response.json({ status: 'ok' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(apiGet('GET /health')).resolves.toEqual({ status: 'ok' });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/health',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('wraps network failures in ApiError(network)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    const error = await apiGet('GET /health').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).kind).toBe('network');
  });

  it('reports the HTTP status for non-2xx responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 503 })),
    );
    const error = (await apiGet('GET /health').catch((e: unknown) => e)) as ApiError;
    expect(error.kind).toBe('http');
    expect(error.status).toBe(503);
  });

  it('re-throws abort errors unchanged', async () => {
    const controller = new AbortController();
    const abortError = new DOMException('aborted', 'AbortError');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        controller.abort();
        throw abortError;
      }),
    );
    await expect(apiGet('GET /health', { signal: controller.signal })).rejects.toBe(abortError);
  });

  it('re-throws an abort that happens while the body is read (after headers)', async () => {
    const controller = new AbortController();
    const abortError = new DOMException('aborted', 'AbortError');
    // Headers arrived (200), then the caller cancels during `response.json()`.
    const response = {
      ok: true,
      status: 200,
      json: () => {
        controller.abort();
        return Promise.reject(abortError);
      },
    } as unknown as Response;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response),
    );
    await expect(apiGet('GET /health', { signal: controller.signal })).rejects.toBe(abortError);
  });

  it('turns a timeout into ApiError(network) instead of waiting forever', async () => {
    // Never answers until the request signal aborts (as a real fetch does).
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
          }),
      ),
    );
    const caller = new AbortController();
    const error = (await apiGet('GET /health', { signal: caller.signal, timeoutMs: 20 }).catch(
      (e: unknown) => e,
    )) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.kind).toBe('network');
    expect(error.message).toMatch(/too long/);
    expect(caller.signal.aborted).toBe(false);
  });
});
