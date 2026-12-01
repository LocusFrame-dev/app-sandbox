import { useCallback, useEffect, useState } from 'react';
import type { HealthResponse } from '@app-template/contracts';
import { ApiError, apiGet } from './client';

export type HealthState =
  | { status: 'loading' }
  | { status: 'ok'; data: HealthResponse }
  | { status: 'error'; message: string };

/** Loads `GET /health` on mount; `retry()` loads it again. */
export function useHealth(): { state: HealthState; retry: () => void } {
  const [state, setState] = useState<HealthState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    apiGet('GET /health', { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data?.status !== 'ok') {
          setState({ status: 'error', message: 'Server returned an unexpected health status.' });
          return;
        }
        setState({ status: 'ok', data });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          error instanceof ApiError ? error.message : 'Unexpected error while checking the server.';
        setState({ status: 'error', message });
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, retry };
}
