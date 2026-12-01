import { describe, expect, it } from 'vitest';
import { stopThenClean } from './stop-then-clean.js';

const stopError = new Error('server process (pid 1234) did not exit within 5000ms after SIGKILL');
const cleanError = new Error('EBUSY: resource busy or locked, unlink app.db');

describe('stopThenClean', () => {
  it('cleans up after a successful stop', async () => {
    const order: string[] = [];
    await stopThenClean(
      () => {
        order.push('stop');
        return Promise.resolve();
      },
      () => order.push('clean'),
    );
    expect(order).toEqual(['stop', 'clean']);
  });

  it('still cleans up when stop fails, and rethrows the stop error', async () => {
    let cleaned = false;
    await expect(
      stopThenClean(
        () => Promise.reject(stopError),
        () => (cleaned = true),
      ),
    ).rejects.toBe(stopError);
    expect(cleaned).toBe(true);
  });

  it('throws the cleanup error when only cleanup fails', async () => {
    await expect(
      stopThenClean(
        () => Promise.resolve(),
        () => {
          throw cleanError;
        },
      ),
    ).rejects.toBe(cleanError);
  });

  it('reports both errors when stop and cleanup both fail', async () => {
    const result = stopThenClean(
      () => Promise.reject(stopError),
      () => {
        throw cleanError;
      },
    );
    const err = await result.then(
      () => undefined,
      (e: unknown) => e,
    );

    expect(err).toBeInstanceOf(AggregateError);
    const aggregate = err as AggregateError;
    expect(aggregate.errors).toEqual([stopError, cleanError]);
    // The PID stays visible in the message, next to the cleanup failure.
    expect(aggregate.message).toContain('pid 1234');
    expect(aggregate.message).toContain('EBUSY');
  });
});
