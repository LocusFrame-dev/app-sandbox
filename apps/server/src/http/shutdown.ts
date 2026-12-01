import type { Server } from 'node:http';

/** How long in-flight requests may run after shutdown starts. */
export const SHUTDOWN_GRACE_MS = 5_000;

/**
 * Wraps a shutdown routine so only the first signal starts it. Later signals
 * (the same one again, or a different one) are only logged, so the grace
 * period and DB cleanup are never skipped or run twice.
 */
export function onceShutdown(
  shutdown: (signal: string) => void,
  log: (message: string) => void = console.log,
): (signal: string) => void {
  let started: string | undefined;
  return (signal) => {
    if (started !== undefined) {
      log(`[server] ${signal} received, already shutting down (${started}); ignoring`);
      return;
    }
    started = signal;
    shutdown(signal);
  };
}

/**
 * Stops accepting connections, closes idle keep-alive connections now, and
 * lets in-flight requests finish. Connections still open after `graceMs` are
 * closed forcibly. Resolves once the server has closed.
 */
export function closeGracefully(
  server: Server,
  graceMs: number = SHUTDOWN_GRACE_MS,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => server.closeAllConnections(), graceMs);
    // The open connections keep the process alive; the timer alone should not.
    timer.unref();
    server.close((err) => {
      clearTimeout(timer);
      if (err) reject(err);
      else resolve();
    });
    server.closeIdleConnections();
  });
}
