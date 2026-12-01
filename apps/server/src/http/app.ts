import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type {
  EndpointKey,
  ErrorCode,
  ErrorResponse,
  RequestOf,
  ResponseOf,
} from '@app-template/contracts';
import { getRequestUser, type RequestUser, type ResolveUser } from '../auth/context.js';
import type { Db } from '../db/client.js';

export interface RequestContext {
  req: IncomingMessage;
  user: RequestUser;
  db: Db;
}

export interface RouteResult<K extends EndpointKey> {
  status: number;
  body: ResponseOf<K>;
}

/**
 * One handler per contract endpoint; a missing or extra key is a type error.
 * `body` has the endpoint's contract request type, so changing a request
 * contract breaks the server build until the handler and its reader follow.
 */
export type Routes = {
  [K in EndpointKey]: (
    ctx: RequestContext,
    body: RequestOf<K>,
  ) => RouteResult<K> | Promise<RouteResult<K>>;
};

/** Produces each endpoint's request body (`undefined` for `void` requests). */
export type RequestReaders = {
  [K in EndpointKey]: (req: IncomingMessage) => RequestOf<K> | Promise<RequestOf<K>>;
};

export const routes: Routes = {
  'GET /health': () => ({ status: 200, body: { status: 'ok' } }),
};

export const requestReaders: RequestReaders = {
  'GET /health': () => undefined,
};

export interface AppOptions {
  db: Db;
  resolveUser?: ResolveUser;
}

export function createApp(options: AppOptions): Server {
  return createServer((req, res) => {
    void handle(req, res, options);
  });
}

async function handle(req: IncomingMessage, res: ServerResponse, options: AppOptions) {
  const method = (req.method ?? 'GET').toUpperCase();
  const pathname = requestPath(req.url);
  try {
    const key = `${method} ${pathname}`;

    if (isEndpointKey(key)) {
      const resolveUser = options.resolveUser ?? getRequestUser;
      const ctx: RequestContext = { req, user: resolveUser(req), db: options.db };
      const result = await invoke(key, ctx);
      sendJson(res, result.status, result.body);
      return;
    }

    const allowed = allowedMethods(pathname);
    if (allowed.length > 0) {
      res.setHeader('Allow', allowed.join(', '));
      sendError(res, 405, 'method_not_allowed', `Method ${method} not allowed for ${pathname}`);
      return;
    }
    sendError(res, 404, 'not_found', `No route for ${pathname}`);
  } catch (err) {
    // Method and path go to the log only; the response stays generic.
    console.error(`[server] request failed: ${method} ${JSON.stringify(pathname)}:`, err);
    if (res.headersSent) {
      res.destroy();
      return;
    }
    sendError(res, 500, 'internal_error', 'Internal server error');
  }
}

async function invoke<K extends EndpointKey>(key: K, ctx: RequestContext): Promise<RouteResult<K>> {
  const body = await requestReaders[key](ctx.req);
  return routes[key](ctx, body);
}

/**
 * Path part of the request target. Origin-form targets (`/...`) keep their
 * leading slashes as-is and only drop the query, so `//other/health` stays a
 * path instead of becoming a host. Other forms (absolute-form, `*`) are
 * returned unchanged and so match no route.
 */
export function requestPath(target: string | undefined): string {
  const raw = target ?? '/';
  if (!raw.startsWith('/')) return raw;
  const end = raw.indexOf('?');
  return end === -1 ? raw : raw.slice(0, end);
}

function isEndpointKey(key: string): key is EndpointKey {
  return Object.hasOwn(routes, key);
}

function allowedMethods(pathname: string): string[] {
  return Object.keys(routes)
    .map((k) => k.split(' ') as [string, string])
    .filter(([, p]) => p === pathname)
    .map(([m]) => m);
}

function sendError(res: ServerResponse, status: number, code: ErrorCode, message: string) {
  const body: ErrorResponse = { error: { code, message } };
  sendJson(res, status, body);
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(payload));
  res.setHeader('Cache-Control', 'no-store');
  res.end(payload);
}
