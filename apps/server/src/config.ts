import { fileURLToPath } from 'node:url';
import path from 'node:path';

/** Repository root (this file is apps/server/src/config.ts). */
export const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

export const DEFAULT_API_PORT = 4350;
/** Under /data/, which .gitignore excludes. */
export const DEFAULT_DB_PATH = path.join(REPO_ROOT, 'data', 'app.db');

export interface ServerConfig {
  /** HTTP port. 0 asks the OS for a free port. */
  port: number;
  /** SQLite file path, or `:memory:`. */
  dbPath: string;
}

/**
 * Reads server settings from env:
 * - `API_PORT` (default 4350)
 * - `DB_PATH` (default `<repo>/data/app.db`; relative paths resolve from the
 *   repository root, so every script and working directory gets the same file;
 *   Windows drive-relative paths such as `D:app.db` are rejected)
 */
export function readConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return {
    port: parsePort(env['API_PORT']),
    dbPath: parseDbPath(env['DB_PATH']),
  };
}

function parsePort(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_API_PORT;
  const value = raw.trim();
  const port = Number(value);
  if (!/^\d+$/.test(value) || !Number.isInteger(port) || port > 65535) {
    throw new Error(`API_PORT must be an integer from 0 to 65535 (got "${raw}")`);
  }
  return port;
}

function parseDbPath(raw: string | undefined): string {
  if (raw === undefined || raw.trim() === '') return DEFAULT_DB_PATH;
  const value = raw.trim();
  if (value === ':memory:') return value;
  // `D:app.db` is relative to drive D's current directory on Windows, which
  // depends on process state, so it is rejected. `D:\app.db` is fine.
  if (/^[A-Za-z]:(?![\\/])/.test(value)) {
    throw new Error(
      `DB_PATH must not be a drive-relative path (got "${raw}"); use "X:\\..." or a relative path`,
    );
  }
  return path.resolve(REPO_ROOT, value);
}
