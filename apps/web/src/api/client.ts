// Typed API client. Every call goes through the endpoint map in
// @app-template/contracts (type-only package, so `import type` only).
import type { EndpointKey, ErrorResponse, ResponseOf } from '@app-template/contracts';

/** Same-origin prefix; the Vite dev/preview proxy forwards it to the API server. */
export const API_BASE = '/api';

/** Endpoints of the form `GET /path`. */
export type GetEndpointKey = Extract<EndpointKey, `GET ${string}`>;

export type ApiErrorKind = 'network' | 'http' | 'invalid_response';

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  /** HTTP status for `http` errors. */
  readonly status: number | undefined;

  constructor(kind: ApiErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
  }
}

export function pathOf(key: EndpointKey): string {
  return key.slice(key.indexOf(' ') + 1);
}

/** Default request timeout (headers and body together). */
export const DEFAULT_TIMEOUT_MS = 10_000;

export interface ApiRequestOptions {
  /** Caller cancellation; its abort error is re-thrown unchanged. */
  signal?: AbortSignal;
  /** Gives up with `ApiError('network')` after this many ms. */
  timeoutMs?: number;
}

/**
 * `GET` an endpoint and return its contract response body.
 * Throws `ApiError` for network failures, timeouts (`network`), non-2xx
 * responses and non-JSON bodies. Caller aborts are re-thrown unchanged, also
 * when they happen while the body is being read.
 */
export async function apiGet<K extends GetEndpointKey>(
  key: K,
  options: ApiRequestOptions = {},
): Promise<ResponseOf<K>> {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const init: RequestInit = { method: 'GET', headers: { accept: 'application/json' }, signal };

  /** Caller abort -> re-throw as is; timeout -> ApiError(network); else returns. */
  function throwIfAborted(error: unknown): void {
    if (options.signal?.aborted) throw error;
    if (timeout.aborted) throw new ApiError('network', 'The server took too long to respond.');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${pathOf(key)}`, init);
  } catch (error) {
    throwIfAborted(error);
    throw new ApiError('network', 'Could not reach the server.');
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    throwIfAborted(error);
    body = undefined; // not JSON
  }
  if (!response.ok) {
    const message = isErrorResponse(body)
      ? body.error.message
      : `Server responded with ${response.status}.`;
    throw new ApiError('http', message, response.status);
  }
  if (body === undefined) {
    throw new ApiError('invalid_response', 'Server returned an invalid response.');
  }
  return body as ResponseOf<K>;
}

function isErrorResponse(value: unknown): value is ErrorResponse {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const error = (value as { error: unknown }).error;
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}
