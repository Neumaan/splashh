/**
 * Seam 4: the Inngest serve endpoint handshake with INNGEST_DEV=1. This
 * exercises the real Fastify route in-process; the Compose dev server's
 * registration/retry run is tracked separately under O-S3-05.
 */
import { serve } from "inngest/fastify";
import { describe, expect, it } from "vitest";

import { createInngest } from "../../src/jobs/client";
import { createFunctions } from "../../src/jobs/functions";
import { buildApp } from "../../src/server";

describe("Inngest handshake", () => {
  it("reports the exact registered function count", async () => {
    const client = createInngest({ INNGEST_DEV: "1" });
    const functions = createFunctions(client, {
      purgeExpiredWebhooks: () => Promise.resolve(0),
      purgeExpiredReports: () => Promise.resolve(0),
      purgeDeletedAccounts: () => Promise.resolve(0),
      purgeUnconfirmedMedia: () => Promise.resolve(0),
      checkNeonUsage: () => Promise.resolve(),
      alertStuckWebhooks: () => Promise.resolve(),
      processWebhookEvent: () => Promise.resolve({ handled: true }),
      markWebhookFailed: () => Promise.resolve(),
      processAccountExport: () => Promise.resolve(),
      markExportFailed: () => Promise.resolve(),
      processPublicationAsyncStep: () => Promise.resolve({ processed: true }),
      markPublicationAsyncFailed: () => Promise.resolve(),
      advancePublication: () => Promise.resolve({ advanced: true }),
      startRun: () => Promise.resolve(),
      finishRun: () => Promise.resolve(),
      alertFinalFailure: () => Promise.resolve(),
      flushClickCounts: () => Promise.resolve({ entries: 0, clicks: 0 }),
      recheckLinkSafety: () =>
        Promise.resolve({
          checked: 0,
          blocked: 0,
          disabledLinks: 0,
          notified: 0,
        }),
      refreshSupplementalSafetyFeed: () =>
        Promise.resolve({
          ok: true,
          degraded: false,
          changed: false,
          alertSent: false,
        }),
    });
    const app = buildApp({
      db: { ping: () => Promise.resolve() },
      redis: { ping: () => Promise.resolve("PONG") },
      clock: { uptimeSeconds: () => 0, nowMs: () => 0 },
      version: "0.0.0",
      commit: "abc",
    });
    app.route({
      method: ["GET", "POST", "PUT"],
      url: "/api/inngest",
      handler: serve({ client, functions }),
    });

    const response = await app.inject({ method: "GET", url: "/api/inngest" });
    expect(response.statusCode).toBe(200);
    const body: { function_count?: number } = response.json();
    // Each of the eight registered functions also generates an Inngest
    // failure-handler function from its `onFailure` callback.
    expect(body.function_count).toBe(16);
  });
});
