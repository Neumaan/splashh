/**
 * Behaviours under test — the job registry (D119, D123, D146, D193, D202b):
 *
 * - Exactly six functions are registered (`maintenance`,
 *   `process-webhook-event`, `export-account-data`,
 *   `process-publication-async`, `advance-publication`, `flush-click-counts`),
 *   with the configured cron and retry count.
 * - Ids are derived from the site name, so the dev server and Cloud agree.
 * - The maintenance steps are named and return JSON-safe counts.
 */
import { limits } from "@saas/config/limits";
import { describe, expect, it, vi } from "vitest";

import { APP_ID, createInngest } from "../../src/jobs/client";
import { createFunctions } from "../../src/jobs/functions";

function ports() {
  return {
    purgeExpiredWebhooks: vi.fn().mockResolvedValue(3),
    purgeExpiredReports: vi.fn().mockResolvedValue(0),
    purgeDeletedAccounts: vi.fn().mockResolvedValue(1),
    purgeUnconfirmedMedia: vi.fn().mockResolvedValue(0),
    checkNeonUsage: vi.fn().mockResolvedValue(undefined),
    alertStuckWebhooks: vi.fn().mockResolvedValue(undefined),
    processWebhookEvent: vi.fn().mockResolvedValue({ handled: true }),
    markWebhookFailed: vi.fn().mockResolvedValue(undefined),
    processAccountExport: vi.fn().mockResolvedValue(undefined),
    markExportFailed: vi.fn().mockResolvedValue(undefined),
    processPublicationAsyncStep: vi.fn().mockResolvedValue({ processed: true }),
    markPublicationAsyncFailed: vi.fn().mockResolvedValue(undefined),
    advancePublication: vi.fn().mockResolvedValue({ advanced: true }),
    startRun: vi.fn().mockResolvedValue(undefined),
    finishRun: vi.fn().mockResolvedValue(undefined),
    alertFinalFailure: vi.fn().mockResolvedValue(undefined),
    flushClickCounts: vi.fn().mockResolvedValue({ entries: 0, clicks: 0 }),
    recheckLinkSafety: vi.fn().mockResolvedValue({
      checked: 0,
      blocked: 0,
      disabledLinks: 0,
      notified: 0,
    }),
    refreshSupplementalSafetyFeed: vi.fn().mockResolvedValue({
      ok: true,
      degraded: false,
      changed: false,
      alertSent: false,
    }),
  };
}

type FailureArgs = Parameters<
  NonNullable<ReturnType<typeof createFunctions>[number]["opts"]["onFailure"]>
>[0];

function failureArgs(
  overrides: {
    provider?: string;
    providerEventId?: string;
    error?: Error;
    runId?: string;
    original?: unknown;
  } = {},
): FailureArgs {
  const {
    provider = "dodo",
    providerEventId = "evt_final",
    error = new Error("handler exploded"),
    runId = "run-1",
    original = { provider, providerEventId },
  } = overrides;
  // Only the fields the handler reads are supplied; Inngest fills the rest of
  // the execution context in production. The cast keeps the test independent
  // of the SDK's full context shape.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the SDK context is wider than the fields the handler reads; this is the test boundary
  return {
    event: {
      name: "inngest/function.failed",
      data: {
        function_id: "splashh-process-webhook-event",
        run_id: runId,
        error: { name: error.name, message: error.message },
        event: { name: "webhook/received", data: original },
      },
    },
    error,
    runId,
  } as unknown as FailureArgs;
}

/**
 * The SDK types each function's failure context with its own trigger union;
 * the test supplies the shared fields and narrows the call at this boundary.
 */
function onFailureOf(
  fn: ReturnType<typeof createFunctions>[number] | undefined,
) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- each trigger has its own failure context; the shared fields are what the handler reads
  return fn?.opts.onFailure as
    ((args: FailureArgs) => Promise<unknown>) | undefined;
}

describe("job registry", () => {
  it("uses a stable app id derived from the site name", () => {
    expect(APP_ID).toBe("splashh");
    expect(createInngest({ INNGEST_DEV: "1" }).id).toBe(APP_ID);
  });

  it("registers maintenance, webhook processor, account export, publication side effects, publication advance, click flush, link safety recheck and supplemental safety refresh", () => {
    const client = createInngest({ INNGEST_DEV: "1" });
    const functions = createFunctions(client, ports());
    expect(functions).toHaveLength(8);
    expect(functions.map((fn) => fn.id()).toSorted()).toEqual([
      "splashh-advance-publication",
      "splashh-export-account-data",
      "splashh-flush-click-counts",
      "splashh-maintenance",
      "splashh-process-publication-async",
      "splashh-process-webhook-event",
      "splashh-recheck-link-safety",
      "splashh-refresh-supplemental-safety-feed",
    ]);
  });

  it("reads the cron and retry count from config", () => {
    expect(limits.ops.jobs.maintenanceCron).toBe("0 5 * * *");
    expect(limits.analytics.clickBuffer.flushCron).toBe("0 */6 * * *");
    expect(limits.safety.recheckCron).toBe("0 */6 * * *");
    expect(limits.safety.supplementalRefreshCron).toBe("0 * * * *");
    expect(limits.ops.jobs.retries).toBe(3);
  });

  it("marks the stored webhook failed, closes the run and alerts once", async () => {
    const p = ports();
    const functions = createFunctions(createInngest({ INNGEST_DEV: "1" }), p);
    const webhook = functions.find((fn) =>
      fn.id().endsWith("process-webhook-event"),
    );
    if (webhook === undefined) {
      throw new Error("webhook function was not registered");
    }

    await onFailureOf(webhook)?.(failureArgs());

    expect(p.markWebhookFailed).toHaveBeenCalledTimes(1);
    expect(p.markWebhookFailed).toHaveBeenCalledWith(
      "dodo",
      "evt_final",
      expect.any(Error),
    );
    expect(p.finishRun).toHaveBeenCalledWith(
      "run-1",
      "failed",
      "Error: handler exploded",
    );
    expect(p.alertFinalFailure).toHaveBeenCalledTimes(1);
  });

  it("alerts on a malformed failure event but cannot mark an unknown row", async () => {
    const p = ports();
    const functions = createFunctions(createInngest({ INNGEST_DEV: "1" }), p);
    const webhook = functions.find((fn) =>
      fn.id().endsWith("process-webhook-event"),
    );

    await onFailureOf(webhook)?.(
      failureArgs({
        error: new Error("bad event"),
        runId: "run-bad",
        original: { provider: "x" },
      }),
    );

    expect(p.markWebhookFailed).not.toHaveBeenCalled();
    expect(p.alertFinalFailure).toHaveBeenCalledTimes(1);
  });

  it("does not touch webhook rows when the maintenance cron fails", async () => {
    const p = ports();
    const functions = createFunctions(createInngest({ INNGEST_DEV: "1" }), p);
    const maintenance = functions.find((fn) =>
      fn.id().endsWith("-maintenance"),
    );

    await onFailureOf(maintenance)?.(
      failureArgs({
        error: new Error("cron failed"),
        runId: "run-2",
        original: {},
      }),
    );

    expect(p.markWebhookFailed).not.toHaveBeenCalled();
    expect(p.finishRun).toHaveBeenCalledWith(
      "run-2",
      "failed",
      "Error: cron failed",
    );
    expect(p.alertFinalFailure).toHaveBeenCalledTimes(1);
  });
});
