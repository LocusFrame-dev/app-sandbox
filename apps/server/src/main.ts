// Server process entry: read env, open the DB, apply migrations, listen.
import { readConfig } from './config.js';
import { openMigratedDb, type DbHandle } from './db/client.js';
import { createApp } from './http/app.js';
import { closeGracefully, onceShutdown } from './http/shutdown.js';

const config = readConfig();

let handle: DbHandle | undefined;
try {
  // Closes the DB itself if a migration fails.
  handle = openMigratedDb(config.dbPath);
} catch (err) {
  console.error(`[server] startup failed: could not migrate ${config.dbPath}:`, err);
  process.exitCode = 1;
}

if (handle) start(handle);

function start(db: DbHandle) {
  const server = createApp({ db: db.db });
  server.listen(config.port, () => {
    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : config.port;
    console.log(`[server] listening on http://localhost:${port} (db: ${config.dbPath})`);
  });

  const shutdown = onceShutdown((signal) => {
    console.log(`[server] ${signal} received, shutting down`);
    closeGracefully(server)
      .catch((err: unknown) => {
        console.error('[server] error while closing:', err);
        process.exitCode = 1;
      })
      .finally(() => {
        db.close();
        console.log('[server] shutdown complete');
        process.exit();
      });
  });

  // `on`, not `once`: a repeated signal must reach the guard instead of the
  // default handler, which would kill the process mid-shutdown.
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
