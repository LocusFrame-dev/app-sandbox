// `pnpm --filter @app-template/server db:migrate`: apply migrations without
// starting the server (the server also applies them on start).
import { readConfig } from '../config.js';
import { openMigratedDb } from './client.js';

const { dbPath } = readConfig();
openMigratedDb(dbPath).close();
console.log(`[db] migrations applied (db: ${dbPath})`);
