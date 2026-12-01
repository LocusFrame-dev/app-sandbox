import { Agent, createServer, request, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { closeGracefully, onceShutdown, SHUTDOWN_GRACE_MS } from './shutdown.js';

let server: Server | undefined;

afterEach(async () => {
  const s = server;
  server = undefined;
  if (s?.listening) {
    s.closeAllConnections();
    await new Promise<void>((resolve) => s.close(() => resolve()));
  }
});

/** Starts a server whose requests wait until the test answers them. */
async function startHolding(): Promise<{ port: number; pending: ServerResponse[] }> {
  const pending: ServerResponse[] = [];
  const s = createServer((_req, res) => pending.push(res));
  server = s;
  await new Promise<void>((resolve) => s.listen(0, '127.0.0.1', resolve));
  return { port: (s.address() as AddressInfo).port, pending };
}

/** Sends a GET and resolves with the body, or with `error:<code>` if the connection drops. */
function get(port: number): Promise<string> {
  return new Promise((resolve) => {
    const req = request({ host: '127.0.0.1', port, path: '/' }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => (text += chunk));
      res.on('end', () => resolve(text));
      res.on('error', (err: NodeJS.ErrnoException) => resolve(`error:${err.code ?? err.message}`));
    });
    req.on('error', (err: NodeJS.ErrnoException) => resolve(`error:${err.code ?? err.message}`));
    req.end();
  });
}

async function until(check: () => boolean): Promise<void> {
  while (!check()) await new Promise((resolve) => setTimeout(resolve, 10));
}

describe('onceShutdown', () => {
  it.each([
    ['SIGTERM', 'SIGTERM'],
    ['SIGINT', 'SIGINT'],
    ['SIGTERM', 'SIGINT'],
    ['SIGINT', 'SIGTERM'],
  ])('%s then %s: shutdown runs once, the second signal is logged', (first, second) => {
    const calls: string[] = [];
    const logs: string[] = [];
    const handler = onceShutdown(
      (signal) => calls.push(signal),
      (message) => logs.push(message),
    );

    handler(first);
    handler(second);

    expect(calls).toEqual([first]);
    expect(logs).toEqual([
      `[server] ${second} received, already shutting down (${first}); ignoring`,
    ]);
  });

  it('logs nothing for the first signal', () => {
    const logs: string[] = [];
    const handler = onceShutdown(
      () => undefined,
      (message) => logs.push(message),
    );
    handler('SIGTERM');
    expect(logs).toEqual([]);
  });

  it('runs shutdown only for the first signal and logs later ones', () => {
    const calls: string[] = [];
    const logs: string[] = [];
    const handler = onceShutdown(
      (signal) => calls.push(signal),
      (message) => logs.push(message),
    );

    handler('SIGTERM');
    handler('SIGTERM');
    handler('SIGINT');

    expect(calls).toEqual(['SIGTERM']);
    expect(logs).toHaveLength(2);
    expect(logs[0]).toContain('SIGTERM received, already shutting down');
    expect(logs[1]).toContain('SIGINT received, already shutting down (SIGTERM)');
  });
});

describe('closeGracefully', () => {
  it('waits 5 seconds by default', () => {
    expect(SHUTDOWN_GRACE_MS).toBe(5000);
  });

  it('lets an in-flight request finish within the grace period', async () => {
    const { port, pending } = await startHolding();
    const response = get(port);
    await until(() => pending.length === 1);

    const closed = closeGracefully(server!, 10_000);
    // The request is still being handled, so it is not cut off.
    await new Promise((resolve) => setTimeout(resolve, 100));
    pending[0]!.end('done');

    expect(await response).toBe('done');
    await closed;
    expect(server!.listening).toBe(false);
  });

  it('closes connections still open after the grace period', async () => {
    const { port, pending } = await startHolding();
    const response = get(port);
    await until(() => pending.length === 1);

    const started = Date.now();
    await closeGracefully(server!, 200);

    expect(Date.now() - started).toBeGreaterThanOrEqual(150);
    expect(await response).toMatch(/^error:/);
  });

  it('closes idle keep-alive connections right away instead of waiting', async () => {
    const { port, pending } = await startHolding();
    const agent = new Agent({ keepAlive: true });
    try {
      const response = new Promise<void>((resolve, reject) => {
        const req = request({ host: '127.0.0.1', port, path: '/', agent }, (res) => {
          res.resume();
          res.on('end', resolve);
        });
        req.on('error', reject);
        req.end();
      });
      await until(() => pending.length === 1);
      pending[0]!.end('done');
      await response;

      // The keep-alive socket is idle now; closing must not wait for the grace period.
      const started = Date.now();
      await closeGracefully(server!, 10_000);
      expect(Date.now() - started).toBeLessThan(5_000);
      expect(server!.listening).toBe(false);
    } finally {
      agent.destroy();
    }
  });
});

/**
 * Wires `onceShutdown` and `closeGracefully` the same way `main.ts` does, with
 * a counter standing in for the DB close.
 */
function wireShutdown(s: Server, graceMs: number) {
  const calls = { started: [] as string[], cleanups: 0, closeErrors: 0 };
  const logs: string[] = [];
  let done!: () => void;
  const finished = new Promise<void>((resolve) => (done = resolve));
  const handler = onceShutdown(
    (signal) => {
      calls.started.push(signal);
      closeGracefully(s, graceMs)
        .catch(() => calls.closeErrors++)
        .finally(() => {
          calls.cleanups++;
          done();
        });
    },
    (message) => logs.push(message),
  );
  return { handler, calls, logs, finished };
}

describe('shutdown wiring (onceShutdown + closeGracefully)', () => {
  it.each([
    ['SIGTERM', 'SIGTERM'],
    ['SIGTERM', 'SIGINT'],
    ['SIGINT', 'SIGTERM'],
  ])(
    '%s then %s during the grace period: the request still finishes, cleanup runs once',
    async (first, second) => {
      const { port, pending } = await startHolding();
      const response = get(port);
      await until(() => pending.length === 1);
      const { handler, calls, logs, finished } = wireShutdown(server!, 10_000);

      handler(first);
      await new Promise((resolve) => setTimeout(resolve, 50));
      handler(second);
      // The second signal neither cut the in-flight request short nor closed the server early.
      expect(calls.cleanups).toBe(0);
      pending[0]!.end('done');

      expect(await response).toBe('done');
      await finished;
      expect(calls.started).toEqual([first]);
      expect(calls.cleanups).toBe(1);
      expect(calls.closeErrors).toBe(0);
      expect(logs).toEqual([
        `[server] ${second} received, already shutting down (${first}); ignoring`,
      ]);
    },
  );

  it('a signal after the server has already closed does not clean up again', async () => {
    await startHolding();
    const { handler, calls, logs, finished } = wireShutdown(server!, 10_000);

    handler('SIGTERM');
    await finished;
    expect(server!.listening).toBe(false);

    handler('SIGINT');
    handler('SIGTERM');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(calls.started).toEqual(['SIGTERM']);
    expect(calls.cleanups).toBe(1);
    expect(calls.closeErrors).toBe(0);
    expect(logs).toHaveLength(2);
  });
});
