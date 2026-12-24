/**
 * Seam 4: the real Inngest dev server handshake. Requires INNGEST_DEV=1 and
 * the local dev server; it is never run by the offline `pnpm verify`.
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
      startRun: () => Promise.resolve(),
      finishRun: () => Promise.resolve(),
      alertFinalFailure: () => Promise.resolve(),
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
    const body: { functionsFound?: number } = response.json();
    expect(body.functionsFound).toBe(4);
  });
});
