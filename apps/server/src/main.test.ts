import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import type { ErrorResponse, HealthResponse } from '@app-template/contracts';
import { stopThenClean } from './testing/stop-then-clean.js';

const SERVER_DIR = fileURLToPath(new URL('../', import.meta.url));

let child: ChildProcess | undefined;
let tempDir: string | undefined;

const EXIT_WAIT_MS = 5_000;

function hasExited(proc: ChildProcess): boolean {
  return proc.exitCode !== null || proc.signalCode !== null;
}

/** Resolves true once `proc` exits, or false after `ms` without an exit. */
function waitForExit(proc: ChildProcess, ms: number): Promise<boolean> {
  if (hasExited(proc)) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      proc.off('exit', onExit);
      resolve(hasExited(proc));
    }, ms);
    const onExit = () => {
      clearTimeout(timer);
      resolve(true);
    };
    proc.once('exit', onExit);
  });
}

afterEach(async () => {
  const proc = child;
  const dir = tempDir;
  child = undefined;
  tempDir = undefined;
  // Cleanup runs even when the process could not be stopped; if both fail,
  // both errors are reported.
  await stopThenClean(
    async () => {
      if (!proc || hasExited(proc)) return;
      proc.kill('SIGTERM');
      if (await waitForExit(proc, EXIT_WAIT_MS)) return;
      proc.kill('SIGKILL');
      if (await waitForExit(proc, EXIT_WAIT_MS)) return;
      throw new Error(
        `server process (pid ${proc.pid}) did not exit within ${EXIT_WAIT_MS}ms after SIGKILL`,
      );
    },
    () => {
      if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  );
}, 15_000);

/** Spawns `src/main.ts` the same way `pnpm start` does. */
function spawnServer(env: Record<string, string>): ChildProcess {
  const proc = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
    cwd: SERVER_DIR,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child = proc;
  return proc;
}

/** Starts the server and waits for its URL. */
function startServer(env: Record<string, string>): Promise<string> {
  const proc = spawnServer(env);
  return new Promise((resolve, reject) => {
    let output = '';
    const onData = (chunk: Buffer) => {
      output += chunk.toString();
      const match = /listening on (http:\/\/localhost:\d+)/.exec(output);
      if (match?.[1]) resolve(match[1].replace('localhost', '127.0.0.1'));
    };
    proc.stdout?.on('data', onData);
    proc.stderr?.on('data', onData);
    // `close`, not `exit`: the output streams are fully read by then.
    proc.once('close', (code) => reject(new Error(`server exited (${code}):\n${output}`)));
    proc.once('error', reject);
  });
}

describe('server process (src/main.ts)', () => {
  it('starts, applies migrations to an empty DB file, and serves /health', async () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'app-template-main-'));
    const dbPath = path.join(tempDir, 'app.db');

    const baseUrl = await startServer({ API_PORT: '0', DB_PATH: dbPath });
    const health = await fetch(`${baseUrl}/health`);
    expect(health.status).toBe(200);
    expect((await health.json()) as HealthResponse).toEqual({ status: 'ok' });

    const missing = await fetch(`${baseUrl}/nope`);
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as ErrorResponse).error.code).toBe('not_found');

    const db = new Database(dbPath, { readonly: true });
    try {
      const table = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'app_meta'")
        .get();
      expect(table).toEqual({ name: 'app_meta' });
    } finally {
      db.close();
    }
  }, 30_000);

  // Signal handling (onceShutdown guard, grace period) is covered in-process
  // by http/shutdown.test.ts; a POSIX child-process signal test is follow-up F9.

  it('exits non-zero without listening when a migration fails', async () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'app-template-main-'));
    const dbPath = path.join(tempDir, 'app.db');
    // A table the first migration also creates makes it fail.
    const seed = new Database(dbPath);
    seed.exec('CREATE TABLE app_meta (x INTEGER)');
    seed.close();

    const proc = spawnServer({ API_PORT: '0', DB_PATH: dbPath });
    let output = '';
    proc.stdout?.on('data', (chunk: Buffer) => (output += chunk.toString()));
    proc.stderr?.on('data', (chunk: Buffer) => (output += chunk.toString()));
    const code = await new Promise<number | null>((resolve) => proc.once('close', resolve));

    expect(code).not.toBe(0);
    expect(code).not.toBeNull();
    expect(output).toContain('startup failed');
    expect(output).not.toContain('listening on');
  }, 30_000);
});
