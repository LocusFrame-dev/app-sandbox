// Dev/preview server settings (used by vite.config.ts).
// - WEB_PORT (default 4300): port of the Vite dev/preview server.
// - API_PORT (default 4350): API server that `/api/*` is proxied to.
//
// Like the server's `node --env-file-if-exists=../../.env`, values come from
// the repository-root `.env` (if present) and real environment variables win.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

export const DEFAULT_WEB_PORT = 4300;
export const DEFAULT_API_PORT = 4350;

/** Browser-side prefix for API calls; the proxy strips it before forwarding. */
export const API_PREFIX = '/api';

/** Repository root (holds the shared `.env`). */
export const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));

export type Env = Record<string, string | undefined>;

export interface DevServerConfig {
  webPort: number;
  apiPort: number;
}

/** Parses `<root>/.env`; a missing file yields `{}`. */
export function readEnvFile(root: string = REPO_ROOT): Env {
  const file = `${root.replace(/[\\/]+$/, '')}/.env`;
  if (!existsSync(file)) return {};
  return parseEnv(readFileSync(file, 'utf8'));
}

/** `.env` values overridden by real environment variables (same as Node's `--env-file`). */
export function mergeEnv(fileEnv: Env, processEnv: Env): Env {
  const merged: Env = { ...fileEnv };
  for (const [key, value] of Object.entries(processEnv)) {
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}

/** Root `.env` + `process.env` (process wins). */
export function loadDevEnv(root: string = REPO_ROOT, processEnv: Env = process.env): Env {
  return mergeEnv(readEnvFile(root), processEnv);
}

export function readDevServerConfig(env: Env = process.env): DevServerConfig {
  const apiRaw = env['API_PORT'];
  if (apiRaw !== undefined && apiRaw.trim() === '0') {
    throw new Error(
      'API_PORT=0 lets the API server pick a random free port, which the web proxy cannot know. ' +
        'Set API_PORT to the port the API server actually listens on.',
    );
  }
  return {
    webPort: parsePort('WEB_PORT', env['WEB_PORT'], DEFAULT_WEB_PORT),
    apiPort: parsePort('API_PORT', apiRaw, DEFAULT_API_PORT),
  };
}

function parsePort(name: string, raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = raw.trim();
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new Error(`${name} must be an integer from 1 to 65535 (got "${raw}")`);
  }
  return port;
}

/**
 * Proxy key. Vite treats keys starting with `^` as a RegExp tested against the
 * request URL: matches `/api`, `/api/...` and `/api?...`, but not `/apix`.
 */
export const API_PROXY_PATTERN = `^${API_PREFIX}(?=/|\\?|$)`;

/** `/api/health` -> `/health`, `/api` -> `/`, `/api?x=1` -> `/?x=1`. */
export function stripApiPrefix(path: string): string {
  const rest = path.replace(new RegExp(API_PROXY_PATTERN), '');
  return rest.startsWith('/') ? rest : `/${rest}`;
}

export interface ServeOptions {
  port: number;
  strictPort: true;
  proxy: Record<string, { target: string; changeOrigin: true; rewrite: (path: string) => string }>;
}

/** `server`/`preview` options: fixed web port and `/api/*` -> API server (prefix removed). */
export function createServeOptions(env: Env): ServeOptions {
  const { webPort, apiPort } = readDevServerConfig(env);
  return {
    port: webPort,
    strictPort: true,
    proxy: {
      [API_PROXY_PATTERN]: {
        target: `http://localhost:${apiPort}`,
        changeOrigin: true,
        rewrite: stripApiPrefix,
      },
    },
  };
}

/**
 * Ports are only needed by `vite` (dev) and `vite preview`. `vite build` and
 * Vitest (command `serve`, mode `test`) must not fail on them.
 */
export function needsServeOptions(
  { command, mode }: { command: string; mode: string },
  env: Env = process.env,
): boolean {
  return command === 'serve' && mode !== 'test' && env['VITEST'] === undefined;
}
