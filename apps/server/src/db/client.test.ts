import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { appMeta } from './schema.js';
import { BUSY_TIMEOUT_MS, openDb, openMigratedDb, runMigrations, type DbHandle } from './client.js';

const opened: DbHandle[] = [];
const tempDirs: string[] = [];

afterEach(() => {
  for (const h of opened.splice(0)) h.close();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tableNames(h: DbHandle): string[] {
  const rows = h.sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all() as { name: string }[];
  return rows.map((r) => r.name);
}

describe('openDb', () => {
  it('sets busy_timeout to 5000ms on file and in-memory DBs', () => {
    expect(BUSY_TIMEOUT_MS).toBe(5000);
    const dir = mkdtempSync(path.join(tmpdir(), 'app-template-db-'));
    tempDirs.push(dir);
    for (const dbPath of [path.join(dir, 'busy.db'), ':memory:']) {
      const h = openDb(dbPath);
      opened.push(h);
      expect(h.sqlite.pragma('busy_timeout', { simple: true })).toBe(5000);
    }
  });
});

describe('openMigratedDb', () => {
  it('returns an open, migrated handle', () => {
    const h = openMigratedDb(':memory:');
    opened.push(h);
    expect(tableNames(h)).toContain('app_meta');
  });

  it('closes the handle and rethrows when a migration fails', () => {
    let seen: DbHandle | undefined;
    const open = (dbPath: string) => {
      seen = openDb(dbPath);
      // A table the first migration also creates makes it fail.
      seen.sqlite.exec('CREATE TABLE app_meta (x INTEGER)');
      return seen;
    };

    expect(() => openMigratedDb(':memory:', { open })).toThrow(/app_meta/);
    expect(seen?.sqlite.open).toBe(false);
  });
});

describe('migrations', () => {
  it('apply to an empty file DB (created in a new nested directory)', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'app-template-db-'));
    tempDirs.push(dir);
    const dbPath = path.join(dir, 'nested', 'test.db');

    const h = openDb(dbPath);
    opened.push(h);
    expect(tableNames(h)).toEqual([]);

    runMigrations(h.db);

    expect(tableNames(h)).toContain('app_meta');
    const applied = h.sqlite.prepare('SELECT COUNT(*) AS n FROM __drizzle_migrations').get() as {
      n: number;
    };
    expect(applied.n).toBeGreaterThan(0);

    h.db.insert(appMeta).values({ key: 'k', value: 'v' }).run();
    expect(h.db.select().from(appMeta).all()).toEqual([{ key: 'k', value: 'v' }]);
  });

  it('are idempotent and keep data on re-run', () => {
    const h = openDb(':memory:');
    opened.push(h);
    runMigrations(h.db);
    h.db.insert(appMeta).values({ key: 'k', value: 'v' }).run();
    const countBefore = h.sqlite.prepare('SELECT COUNT(*) AS n FROM __drizzle_migrations').get();

    runMigrations(h.db);

    expect(h.sqlite.prepare('SELECT COUNT(*) AS n FROM __drizzle_migrations').get()).toEqual(
      countBefore,
    );
    expect(h.db.select().from(appMeta).all()).toEqual([{ key: 'k', value: 'v' }]);
  });
});
