import { Socket, type AddressInfo } from 'node:net';
import { IncomingMessage, request, ServerResponse, type Server } from 'node:http';
import { inspect } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ErrorResponse, ResponseOf } from '@app-template/contracts';
import type { RequestUser } from '../auth/context.js';
import { openDb, runMigrations, type DbHandle } from '../db/client.js';
import { createApp, requestPath, routes, type RequestContext } from './app.js';

/** Sends a raw request target (fetch would normalize it) and parses the JSON body. */
function rawGet(target: string): Promise<{ status: number; type: string; body: unknown }> {
  const { hostname, port } = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const req = request({ host: hostname, port, method: 'GET', path: target }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => (text += chunk));
      res.on('end', () => {
        try {
          resolve({
            status: res.statusCode ?? 0,
            type: res.headers['content-type'] ?? '',
            body: JSON.parse(text) as unknown,
          });
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

/** Calls the server's request listener with an in-memory request (no socket I/O). */
function dispatch(target: Server, url: string): Promise<{ status: number; body: unknown }> {
  const req = new IncomingMessage(new Socket());
  req.method = 'GET';
  req.url = url;
  const res = new ServerResponse(req);
  return new Promise((resolve, reject) => {
    res.end = ((chunk: unknown) => {
      try {
        resolve({ status: res.statusCode, body: JSON.parse(String(chunk)) as unknown });
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
      return res;
    }) as ServerResponse['end'];
    target.emit('request', req, res);
  });
}

let handle: DbHandle;
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  handle = openDb(':memory:');
  runMigrations(handle.db);
  server = createApp({ db: handle.db });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
  handle.close();
});

describe('HTTP app', () => {
  it('GET /health returns 200 with the contract body', async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
    const body = (await res.json()) as ResponseOf<'GET /health'>;
    expect(body).toEqual({ status: 'ok' });
  });

  it('ignores the query string when routing', async () => {
    const res = await fetch(`${baseUrl}/health?probe=1`);
    expect(res.status).toBe(200);
  });

  it('unknown path returns 404 JSON error', async () => {
    const res = await fetch(`${baseUrl}/does-not-exist`);
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
    const body = (await res.json()) as ErrorResponse;
    expect(body.error.code).toBe('not_found');
    expect(typeof body.error.message).toBe('string');
  });

  it.each(['//other/health', '//'])(
    'treats leading "//" as part of the path: %s returns 404 JSON',
    async (target) => {
      const res = await rawGet(target);
      expect(res.status).toBe(404);
      expect(res.type).toBe('application/json; charset=utf-8');
      expect(res.body).toEqual({
        error: { code: 'not_found', message: `No route for ${target}` },
      });
    },
  );

  it.each([
    ['/health?x=1', '/health'],
    ['//other/health?x=1', '//other/health'],
    ['//', '//'],
    [undefined, '/'],
    ['*', '*'],
    ['?x=1', '?x=1'],
    ['/%2Fhealth', '/%2Fhealth'],
    ['http://host/health', 'http://host/health'],
    ['', ''],
  ])('requestPath(%j) is %j (leading slashes kept, only the query dropped)', (target, expected) => {
    expect(requestPath(target)).toBe(expected);
  });

  // Node's HTTP parser accepts these targets, so they go over the wire as is.
  it.each(['/%2Fhealth', 'http://host/health'])(
    'raw request target %s matches no route and returns 404 JSON',
    async (target) => {
      const res = await rawGet(target);
      expect(res.status).toBe(404);
      expect(res.type).toBe('application/json; charset=utf-8');
      expect(res.body).toEqual({
        error: { code: 'not_found', message: `No route for ${target}` },
      });
    },
  );

  // Node's parser rejects these with 400 before the app sees them, so they are
  // handed to the request listener directly.
  it.each(['?x=1', ''])(
    'request target %j matches no route and returns 404 JSON',
    async (target) => {
      const res = await dispatch(server, target);
      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        error: { code: 'not_found', message: `No route for ${target}` },
      });
    },
  );

  it('known path with the wrong method returns 405 JSON error with Allow', async () => {
    const res = await fetch(`${baseUrl}/health`, { method: 'POST' });
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET');
    const body = (await res.json()) as ErrorResponse;
    expect(body.error.code).toBe('method_not_allowed');
  });

  it('handler errors return 500 JSON error', async () => {
    const failing = createApp({
      db: handle.db,
      resolveUser: () => {
        throw new Error('boom');
      },
    });
    await new Promise<void>((resolve) => failing.listen(0, '127.0.0.1', resolve));
    const { port } = failing.address() as AddressInfo;
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => errors.push(args);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`);
      expect(res.status).toBe(500);
      const text = await res.text();
      const expected: ErrorResponse = {
        error: { code: 'internal_error', message: 'Internal server error' },
      };
      expect(JSON.parse(text)).toEqual(expected);
      expect(text).not.toContain('boom');
      expect(errors).toHaveLength(1);
      // The log names the request so operators can find it.
      expect(String((errors[0] as unknown[])[0])).toContain('GET "/health"');
    } finally {
      console.error = original;
      await new Promise<void>((resolve) => failing.close(() => resolve()));
    }
  });

  it('does not log the query string of a failed request', async () => {
    const failing = createApp({
      db: handle.db,
      resolveUser: () => {
        throw new Error('boom');
      },
    });
    await new Promise<void>((resolve) => failing.listen(0, '127.0.0.1', resolve));
    const { port } = failing.address() as AddressInfo;
    const errors: unknown[][] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => errors.push(args);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health?token=log-test-secret`);
      expect(res.status).toBe(500);
      expect(await res.text()).not.toContain('log-test-secret');
      expect(errors).toHaveLength(1);
      expect(String(errors[0]![0])).toContain('GET "/health"');
      for (const arg of errors[0]!) {
        expect(inspect(arg, { depth: null })).not.toContain('log-test-secret');
      }
    } finally {
      console.error = original;
      await new Promise<void>((resolve) => failing.close(() => resolve()));
    }
  });

  it('passes the resolved (anonymous) user to route handlers', async () => {
    let seen: RequestUser | undefined;
    const original = routes['GET /health'];
    routes['GET /health'] = (ctx: RequestContext) => {
      seen = ctx.user;
      // GET /health has no request body (`void` in contracts).
      return original(ctx, undefined);
    };
    try {
      const res = await fetch(`${baseUrl}/health`);
      expect(res.status).toBe(200);
      expect(seen).toEqual({ kind: 'anonymous', id: null });
    } finally {
      routes['GET /health'] = original;
    }
  });
});
