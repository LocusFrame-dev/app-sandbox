import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from './schema.js';

/** apps/server/drizzle (this file is apps/server/src/db/client.ts). */
export const MIGRATIONS_DIR = fileURLToPath(new URL('../../drizzle/', import.meta.url));

/** How long a statement waits for another connection's lock before SQLITE_BUSY. */
export const BUSY_TIMEOUT_MS = 5_000;

export type Db = BetterSQLite3Database<typeof schema>;

export interface DbHandle {
  db: Db;
  sqlite: Database.Database;
  close(): void;
}

/** Opens (and creates if needed) the SQLite file. Use `:memory:` for tests. */
export function openDb(dbPath: string): DbHandle {
  if (dbPath !== ':memory:') {
    mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const sqlite = new Database(dbPath);
  try {
    sqlite.pragma(`busy_timeout = ${BUSY_TIMEOUT_MS}`);
    if (dbPath !== ':memory:') sqlite.pragma('journal_mode = WAL');
    sqlite.pragma('foreign_keys = ON');
  } catch (err) {
    sqlite.close();
    throw err;
  }
  const db = drizzle(sqlite, { schema });
  return { db, sqlite, close: () => sqlite.close() };
}

/** Applies pending migrations from apps/server/drizzle. Safe to run repeatedly. */
export function runMigrations(db: Db, migrationsFolder: string = MIGRATIONS_DIR): void {
  migrate(db, { migrationsFolder });
}

export interface OpenMigratedDbOptions {
  migrationsFolder?: string;
  /** Opens the handle; tests pass a wrapper to observe it. */
  open?: (dbPath: string) => DbHandle;
}

/**
 * Opens the DB and applies migrations. If migrating fails, the handle is
 * closed before the error is rethrown, so nothing keeps the file open.
 */
export function openMigratedDb(dbPath: string, options: OpenMigratedDbOptions = {}): DbHandle {
  const handle = (options.open ?? openDb)(dbPath);
  try {
    runMigrations(handle.db, options.migrationsFolder);
  } catch (err) {
    handle.close();
    throw err;
  }
  return handle;
}
