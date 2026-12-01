// @vitest-environment node
// (dev-server.ts runs in Node inside the Vite config, not in the browser.)
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ConfigEnv, UserConfig } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  API_PROXY_PATTERN,
  REPO_ROOT,
  createServeOptions,
  loadDevEnv,
  needsServeOptions,
  readDevServerConfig,
  stripApiPrefix,
} from './dev-server.js';
import viteConfig from './vite.config.js';

describe('readDevServerConfig', () => {
  it('defaults to web 4300 and API 4350', () => {
    expect(readDevServerConfig({})).toEqual({ webPort: 4300, apiPort: 4350 });
  });

  it('reads WEB_PORT and API_PORT', () => {
    expect(readDevServerConfig({ WEB_PORT: '44310', API_PORT: ' 44360 ' })).toEqual({
      webPort: 44310,
      apiPort: 44360,
    });
  });

  it.each(['abc', '0', '70000', '-1', '1.5'])('rejects invalid port %s', (value) => {
    expect(() => readDevServerConfig({ WEB_PORT: value })).toThrow(/WEB_PORT/);
    expect(() => readDevServerConfig({ API_PORT: value })).toThrow(/API_PORT/);
  });

  it('asks for the real server port when API_PORT=0', () => {
    expect(() => readDevServerConfig({ API_PORT: '0' })).toThrow(
      /API_PORT=0.*Set API_PORT to the port the API server actually listens on/,
    );
  });
});

describe('root .env', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'web-env-'));
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('points at the repository root', () => {
    expect(existsSync(join(REPO_ROOT, 'pnpm-workspace.yaml'))).toBe(true);
  });

  it('proxies to API_PORT from the root .env (same file the server reads)', () => {
    writeFileSync(join(root, '.env'), 'API_PORT=4351\nWEB_PORT=4301\n');
    const options = createServeOptions(loadDevEnv(root, {}));
    expect(options.port).toBe(4301);
    expect(options.proxy[API_PROXY_PATTERN]?.target).toBe('http://localhost:4351');
  });

  it('lets shell env vars win over the root .env', () => {
    writeFileSync(join(root, '.env'), 'API_PORT=4351\n');
    const options = createServeOptions(loadDevEnv(root, { API_PORT: '4352' }));
    expect(options.proxy[API_PROXY_PATTERN]?.target).toBe('http://localhost:4352');
  });

  it('falls back to defaults without a .env file', () => {
    const options = createServeOptions(loadDevEnv(root, {}));
    expect(options.port).toBe(4300);
    expect(options.proxy[API_PROXY_PATTERN]?.target).toBe('http://localhost:4350');
  });
});

describe('API proxy pattern', () => {
  // Vite turns a `^`-prefixed proxy key into `new RegExp(key)` and tests the URL.
  const pattern = new RegExp(API_PROXY_PATTERN);

  it('is the only proxy key and is in RegExp form', () => {
    expect(API_PROXY_PATTERN.startsWith('^')).toBe(true);
    expect(Object.keys(createServeOptions({}).proxy)).toEqual([API_PROXY_PATTERN]);
  });

  it.each(['/api', '/api/health', '/api?x=1', '/api/items/1?x=1'])('matches %s', (url) => {
    expect(pattern.test(url)).toBe(true);
  });

  it.each(['/apix', '/apix/health', '/', '/health', '/x/api'])('does not match %s', (url) => {
    expect(pattern.test(url)).toBe(false);
  });
});

describe('stripApiPrefix', () => {
  it.each([
    ['/api/health', '/health'],
    ['/api', '/'],
    ['/api?x=1', '/?x=1'],
    ['/api/items/1?x=1', '/items/1?x=1'],
  ])('%s -> %s', (input, expected) => {
    expect(stripApiPrefix(input)).toBe(expected);
  });
});

describe('vite config (lazy port check)', () => {
  const resolve = viteConfig as (env: ConfigEnv) => UserConfig;

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('only needs ports for dev and preview', () => {
    expect(needsServeOptions({ command: 'serve', mode: 'development' }, {})).toBe(true);
    expect(needsServeOptions({ command: 'serve', mode: 'production' }, {})).toBe(true);
    expect(needsServeOptions({ command: 'build', mode: 'production' }, {})).toBe(false);
    expect(needsServeOptions({ command: 'serve', mode: 'test' }, {})).toBe(false);
    expect(needsServeOptions({ command: 'serve', mode: 'development' }, { VITEST: 'true' })).toBe(
      false,
    );
  });

  it('builds with API_PORT=0', () => {
    vi.stubEnv('API_PORT', '0');
    const config = resolve({ command: 'build', mode: 'production' });
    expect(config.server).toBeUndefined();
  });

  it('fails dev/preview with API_PORT=0 and asks for the real port', () => {
    vi.stubEnv('API_PORT', '0');
    vi.stubEnv('VITEST', undefined);
    expect(() => resolve({ command: 'serve', mode: 'development' })).toThrow(
      /port the API server actually listens on/,
    );
  });

  it('uses API_PORT from the env for the dev proxy', () => {
    vi.stubEnv('API_PORT', '4351');
    vi.stubEnv('VITEST', undefined);
    const config = resolve({ command: 'serve', mode: 'development' });
    const proxy = config.server?.proxy as Record<string, { target: string }>;
    expect(proxy[API_PROXY_PATTERN]?.target).toBe('http://localhost:4351');
    expect(config.preview?.proxy).toBe(config.server?.proxy);
  });
});
