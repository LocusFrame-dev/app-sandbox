import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_API_PORT, DEFAULT_DB_PATH, REPO_ROOT, readConfig } from './config.js';

describe('readConfig', () => {
  it('uses defaults when env is empty', () => {
    expect(readConfig({})).toEqual({ port: DEFAULT_API_PORT, dbPath: DEFAULT_DB_PATH });
    expect(DEFAULT_API_PORT).toBe(4350);
    expect(DEFAULT_DB_PATH).toBe(path.join(REPO_ROOT, 'data', 'app.db'));
  });

  it('reads API_PORT and DB_PATH', () => {
    const config = readConfig({ API_PORT: '44360', DB_PATH: 'tmp/x.db' });
    expect(config.port).toBe(44360);
    expect(config.dbPath).toBe(path.join(REPO_ROOT, 'tmp', 'x.db'));
    expect(readConfig({ DB_PATH: ':memory:' }).dbPath).toBe(':memory:');
    expect(readConfig({ API_PORT: '0' }).port).toBe(0);
  });

  it('resolves a relative DB_PATH from the repo root, not the working directory', () => {
    const before = process.cwd();
    process.chdir(path.join(REPO_ROOT, 'apps', 'server'));
    try {
      expect(readConfig({ DB_PATH: 'data/app.db' }).dbPath).toBe(DEFAULT_DB_PATH);
      expect(readConfig({ DB_PATH: './data/../data/app.db' }).dbPath).toBe(DEFAULT_DB_PATH);
    } finally {
      process.chdir(before);
    }
  });

  it('keeps an absolute DB_PATH as is', () => {
    const absolute = path.resolve(REPO_ROOT, '..', 'elsewhere', 'app.db');
    expect(readConfig({ DB_PATH: absolute }).dbPath).toBe(absolute);
  });

  it.each(['D:app.db', 'd:data\\app.db', 'C:', ' D:app.db '])(
    'rejects the drive-relative DB_PATH %j',
    (value) => {
      expect(() => readConfig({ DB_PATH: value })).toThrow(/DB_PATH.*drive-relative/);
    },
  );

  it.each(['D:\\app.db', 'D:/app.db'])('accepts the drive-absolute DB_PATH %j', (value) => {
    const { dbPath } = readConfig({ DB_PATH: value });
    if (process.platform === 'win32') expect(dbPath).toBe(path.win32.resolve(value));
  });

  it('still accepts plain relative DB_PATHs', () => {
    expect(readConfig({ DB_PATH: 'app.db' }).dbPath).toBe(path.join(REPO_ROOT, 'app.db'));
    expect(readConfig({ DB_PATH: 'data:x/app.db' }).dbPath).toBe(
      path.join(REPO_ROOT, 'data:x', 'app.db'),
    );
  });

  it.each(['abc', '-1', '1.5', '65536', '4350x'])('rejects API_PORT=%s', (value) => {
    expect(() => readConfig({ API_PORT: value })).toThrow(/API_PORT/);
  });
});
