// Test support: stop something, then always clean up after it.

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Runs `stop`, then always runs `clean`. If only one of them fails, that
 * error is thrown as-is. If both fail, an AggregateError carrying both is
 * thrown, and its message names both, so a cleanup failure (e.g. a DB file
 * still locked on Windows) never hides why the stop failed.
 */
export async function stopThenClean(stop: () => Promise<void>, clean: () => void): Promise<void> {
  let stopFailed = false;
  let stopError: unknown;
  try {
    await stop();
  } catch (err) {
    stopFailed = true;
    stopError = err;
  }

  try {
    clean();
  } catch (cleanError) {
    if (stopFailed) {
      throw new AggregateError(
        [stopError, cleanError],
        `${messageOf(stopError)}; cleanup also failed: ${messageOf(cleanError)}`,
        { cause: cleanError },
      );
    }
    throw cleanError;
  }

  if (stopFailed) throw stopError;
}
