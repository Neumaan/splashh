import { limits } from "@saas/config/limits";
import type { Inngest } from "inngest";
import { z } from "zod";

import { APP_ID } from "./client";
import { WEBHOOK_PROVIDERS, type WebhookProvider } from "../webhooks/registry";

export const WEBHOOK_EVENT_NAME = "webhook/received";
export const EXPORT_EVENT_NAME = "account/export.requested";
export const PUBLICATION_ASYNC_EVENT_NAME = "publication/side-effect.requested";
export const PUBLICATION_ADVANCE_EVENT_NAME = "publication/advance.requested";

export interface PublicationAdvanceJobPayload {
  readonly userId: string;
  readonly pageId: string;
}

export interface PublicationAdvanceJobResult {
  readonly advanced: boolean;
}

export interface PublicationAsyncJobPayload {
  readonly userId: string;
  readonly pageId: string;
  readonly publicationId: string;
  readonly kind: "share_image" | "sitemap";
}

export interface ClickFlushResult {
  readonly entries: number;
  readonly clicks: number;
}

export interface LinkSafetyRecheckResult {
  readonly checked: number;
  readonly blocked: number;
  readonly disabledLinks: number;
  readonly notified: number;
}

export interface SupplementalSafetyRefreshResult {
  readonly ok: boolean;
  readonly degraded: boolean;
  readonly changed: boolean;
  readonly alertSent: boolean;
}

/** Whether a stored event had a registered handler; `false` is not an error. */
export interface WebhookProcessResult {
  handled: boolean;
}

export interface JobPorts {
  purgeExpiredWebhooks(): Promise<number>;
  purgeExpiredReports(): Promise<number>;
  purgeDeletedAccounts(): Promise<number>;
  purgeUnconfirmedMedia(): Promise<number>;
  checkNeonUsage(): Promise<void>;
  alertStuckWebhooks(): Promise<void>;
  processWebhookEvent(
    provider: WebhookProvider,
    providerEventId: string,
  ): Promise<WebhookProcessResult>;
  /** Terminal transition after Inngest has exhausted its retries (D149). */
  markWebhookFailed(
    provider: WebhookProvider,
    providerEventId: string,
    error: unknown,
  ): Promise<void>;
  processAccountExport(exportId: string, userId: string): Promise<void>;
  markExportFailed(
    exportId: string,
    userId: string,
    error: unknown,
  ): Promise<void>;
  processPublicationAsyncStep(
    input: PublicationAsyncJobPayload,
  ): Promise<{ readonly processed: boolean }>;
  markPublicationAsyncFailed(
    input: PublicationAsyncJobPayload,
    error: unknown,
  ): Promise<void>;
  advancePublication(
    input: PublicationAdvanceJobPayload,
  ): Promise<PublicationAdvanceJobResult>;
  startRun(runId: string, jobName: string): Promise<void>;
  finishRun(
    runId: string,
    status: "succeeded" | "failed",
    error?: string,
  ): Promise<void>;
  alertFinalFailure(runId: string, error: unknown): Promise<void>;
  /** D112-D113 six-hourly drain of the Upstash click buffer into Postgres. */
  flushClickCounts(): Promise<ClickFlushResult>;
  /** T07.05 six-hourly destination safety recheck across active short links. */
  recheckLinkSafety(): Promise<LinkSafetyRecheckResult>;
  /** T07.05 hourly supplemental blocklist & primary threat-list refresh. */
  refreshSupplementalSafetyFeed(): Promise<SupplementalSafetyRefreshResult>;
}

const webhookEventData = z.object({
  provider: z.enum(WEBHOOK_PROVIDERS),
  providerEventId: z.string(),
});

const exportEventData = z.object({
  exportId: z.string(),
  userId: z.string(),
});

const publicationAsyncEventData = z.object({
  userId: z.string(),
  pageId: z.string(),
  publicationId: z.string(),
  kind: z.enum(["share_image", "sitemap"]),
});

const publicationAdvanceEventData = z.object({
  userId: z.string(),
  pageId: z.string(),
});

function createMaintenanceFunction(client: Inngest, ports: JobPorts) {
  return client.createFunction(
    {
      id: `${APP_ID}-maintenance`,
      name: "Platform maintenance",
      triggers: [{ cron: limits.ops.jobs.maintenanceCron }],
      retries: limits.ops.jobs.retries,
      onFailure: async ({ error, runId }) => {
        await ports.finishRun(runId, "failed", String(error));
        await ports.alertFinalFailure(runId, error);
      },
    },
    async ({ step, runId }) => {
      await ports.startRun(runId, "maintenance");
      const deleted = await step.run("purge-webhook-events", () =>
        ports.purgeExpiredWebhooks(),
      );
      const purgedAccounts = await step.run("purge-deleted-accounts", () =>
        ports.purgeDeletedAccounts(),
      );
      const purgedMedia = await step.run("purge-unconfirmed-media", () =>
        ports.purgeUnconfirmedMedia(),
      );
      const redactedReports = await step.run("purge-expired-reports", () =>
        ports.purgeExpiredReports(),
      );
      await step.run("check-neon-usage", () => ports.checkNeonUsage());
      await step.run("alert-stuck-webhooks", () => ports.alertStuckWebhooks());
      await ports.finishRun(runId, "succeeded");
      return { deleted, purgedAccounts, purgedMedia, redactedReports };
    },
  );
}

async function handleFinalFailure(
  ports: JobPorts,
  runId: string,
  error: unknown,
  onParsed?: () => Promise<void>,
): Promise<void> {
  await ports.finishRun(runId, "failed", String(error));
  await onParsed?.();
  await ports.alertFinalFailure(runId, error);
}

function createWebhookFunction(client: Inngest, ports: JobPorts) {
  return client.createFunction(
    {
      id: `${APP_ID}-process-webhook-event`,
      name: "Process webhook event",
      triggers: [{ event: WEBHOOK_EVENT_NAME }],
      retries: limits.ops.jobs.retries,
      onFailure: ({ error, event, runId }) => {
        const original = webhookEventData.safeParse(event.data.event.data);
        return handleFinalFailure(
          ports,
          runId,
          error,
          original.success
            ? () =>
                ports.markWebhookFailed(
                  original.data.provider,
                  original.data.providerEventId,
                  error,
                )
            : undefined,
        );
      },
    },
    async ({ event, step, runId }) => {
      await ports.startRun(runId, "processWebhookEvent");
      const data = webhookEventData.parse(event.data);
      await step.run("dispatch-webhook", () =>
        ports.processWebhookEvent(data.provider, data.providerEventId),
      );
      await ports.finishRun(runId, "succeeded");
      return { processed: true };
    },
  );
}

function createExportFunction(client: Inngest, ports: JobPorts) {
  return client.createFunction(
    {
      id: `${APP_ID}-export-account-data`,
      name: "Export creator data",
      triggers: [{ event: EXPORT_EVENT_NAME }],
      retries: limits.ops.jobs.retries,
      onFailure: ({ error, event, runId }) => {
        const original = exportEventData.safeParse(event.data.event.data);
        return handleFinalFailure(
          ports,
          runId,
          error,
          original.success
            ? () =>
                ports.markExportFailed(
                  original.data.exportId,
                  original.data.userId,
                  error,
                )
            : undefined,
        );
      },
    },
    async ({ event, step, runId }) => {
      await ports.startRun(runId, "exportAccountData");
      const data = exportEventData.parse(event.data);
      await step.run("build-and-upload-export", () =>
        ports.processAccountExport(data.exportId, data.userId),
      );
      await ports.finishRun(runId, "succeeded");
      return { exported: true };
    },
  );
}

function createPublicationAsyncFunction(client: Inngest, ports: JobPorts) {
  return client.createFunction(
    {
      id: `${APP_ID}-process-publication-async`,
      name: "Process publication side effect",
      triggers: [{ event: PUBLICATION_ASYNC_EVENT_NAME }],
      retries: limits.ops.jobs.retries,
      onFailure: ({ error, event, runId }) => {
        const original = publicationAsyncEventData.safeParse(
          event.data.event.data,
        );
        return handleFinalFailure(
          ports,
          runId,
          error,
          original.success
            ? () => ports.markPublicationAsyncFailed(original.data, error)
            : undefined,
        );
      },
    },
    async ({ event, step, runId }) => {
      await ports.startRun(runId, "processPublicationAsync");
      const data = publicationAsyncEventData.parse(event.data);
      const result = await step.run("process-publication-side-effect", () =>
        ports.processPublicationAsyncStep(data),
      );
      await ports.finishRun(runId, "succeeded");
      return { processed: result.processed };
    },
  );
}

function createPublicationAdvanceFunction(client: Inngest, ports: JobPorts) {
  return client.createFunction(
    {
      id: `${APP_ID}-advance-publication`,
      name: "Advance publication pipeline",
      triggers: [{ event: PUBLICATION_ADVANCE_EVENT_NAME }],
      retries: limits.ops.jobs.retries,
      onFailure: async ({ error, runId }) => {
        await handleFinalFailure(ports, runId, error);
      },
    },
    async ({ event, step, runId }) => {
      await ports.startRun(runId, "advancePublication");
      const data = publicationAdvanceEventData.parse(event.data);
      const result = await step.run("advance-publication", () =>
        ports.advancePublication(data),
      );
      await ports.finishRun(runId, "succeeded");
      return result;
    },
  );
}

function createClickFlushFunction(client: Inngest, ports: JobPorts) {
  return client.createFunction(
    {
      id: `${APP_ID}-flush-click-counts`,
      name: "Flush click counts",
      triggers: [{ cron: limits.analytics.clickBuffer.flushCron }],
      retries: limits.ops.jobs.retries,
      onFailure: async ({ error, runId }) => {
        await handleFinalFailure(ports, runId, error);
      },
    },
    async ({ step, runId }) => {
      await ports.startRun(runId, "flushClickCounts");
      const result = await step.run("drain-upstash-to-postgres", () =>
        ports.flushClickCounts(),
      );
      await ports.finishRun(runId, "succeeded");
      return result;
    },
  );
}

function createLinkSafetyRecheckFunction(client: Inngest, ports: JobPorts) {
  return client.createFunction(
    {
      id: `${APP_ID}-recheck-link-safety`,
      name: "Recheck link safety",
      triggers: [{ cron: limits.safety.recheckCron }],
      retries: limits.ops.jobs.retries,
      onFailure: async ({ error, runId }) => {
        await handleFinalFailure(ports, runId, error);
      },
    },
    async ({ step, runId }) => {
      await ports.startRun(runId, "recheckLinkSafety");
      const result = await step.run("recheck-due-short-links", () =>
        ports.recheckLinkSafety(),
      );
      await ports.finishRun(runId, "succeeded");
      return result;
    },
  );
}

function createSupplementalSafetyRefreshFunction(
  client: Inngest,
  ports: JobPorts,
) {
  return client.createFunction(
    {
      id: `${APP_ID}-refresh-supplemental-safety-feed`,
      name: "Refresh supplemental safety feed",
      triggers: [{ cron: limits.safety.supplementalRefreshCron }],
      retries: limits.ops.jobs.retries,
      onFailure: async ({ error, runId }) => {
        await handleFinalFailure(ports, runId, error);
      },
    },
    async ({ step, runId }) => {
      await ports.startRun(runId, "refreshSupplementalSafetyFeed");
      const result = await step.run("refresh-safety-feeds", () =>
        ports.refreshSupplementalSafetyFeed(),
      );
      await ports.finishRun(runId, "succeeded");
      return result;
    },
  );
}

/**
 * Eight registered functions (Specs 3-4, 7): daily maintenance (webhooks,
 * expired account hard-deletes, media cleanup, Neon watch), webhook processor,
 * async creator data export (D146, D193, D202b), delayed publication retry and
 * queue advancement, async publication metadata work (share image, sitemap),
 * the six-hour click-buffer drain (D112-D113), the six-hour link safety
 * recheck, and the hourly supplemental feed refresh. Payloads carry IDs only.
 * Six registered functions (Specs 3-4, 7): daily maintenance (webhooks,
 * expired account hard-deletes, media cleanup, expired report redaction,
 * Neon watch), webhook processor, async creator data export (D146, D193,
 * D202b), delayed publication retry and queue advancement, async publication
 * metadata work (share image, sitemap) and the six-hour click-buffer drain
 * (D112-D113). Payloads carry IDs only; click totals carry link ids and
 * categories.
 */
export function createFunctions(client: Inngest, ports: JobPorts) {
  return [
    createMaintenanceFunction(client, ports),
    createWebhookFunction(client, ports),
    createExportFunction(client, ports),
    createPublicationAsyncFunction(client, ports),
    createPublicationAdvanceFunction(client, ports),
    createClickFlushFunction(client, ports),
    createLinkSafetyRecheckFunction(client, ports),
    createSupplementalSafetyRefreshFunction(client, ports),
  ];
}
