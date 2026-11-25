import * as Sentry from "@sentry/node";
import type { FastifyInstance } from "fastify";

/** Sentry buffers events; a process exit without a flush loses the last 5xx. */
async function flushSentry(): Promise<void> {
  await Sentry.flush(FORCE_EXIT_MS);
}

/** Ten seconds is the ceiling; a second signal exits immediately. */
const FORCE_EXIT_MS = 10_000;
const FAILURE_EXIT_CODE = 1;
const SUCCESS_EXIT_CODE = 0;

/**
 * Drains in-flight requests, closes the pool and flushes Sentry. A hung close
 * cannot keep a Free Render instance alive past the deploy window.
 */
export function installShutdown(
  app: FastifyInstance,
  closePorts: () => Promise<void>,
): void {
  let closing = false;
  const stop = (): void => {
    if (closing) {
      process.exit(FAILURE_EXIT_CODE);
    }
    closing = true;
    const force = setTimeout(
      () => process.exit(FAILURE_EXIT_CODE),
      FORCE_EXIT_MS,
    );
    void (async () => {
      await app.close();
      await closePorts();
      await flushSentry();
      clearTimeout(force);
      process.exit(SUCCESS_EXIT_CODE);
    })();
  };

  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}
