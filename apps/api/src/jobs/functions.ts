import { limits } from "@saas/config/limits";
import type { Inngest } from "inngest";
import { z } from "zod";

import { APP_ID } from "./client";
import { WEBHOOK_PROVIDERS, type WebhookProvider } from "../webhooks/registry";

export const WEBHOOK_EVENT_NAME = "webhook/received";

/** Whether a stored event had a registered handler; `false` is not an error. */
export interface WebhookProcessResult {
  handled: boolean;
}

export interface JobPorts {
  purgeExpiredWebhooks(): Promise<number>;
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
  startRun(runId: string, jobName: string): Promise<void>;
  finishRun(
    runId: string,
    status: "succeeded" | "failed",
    error?: string,
  ): Promise<void>;
  alertFinalFailure(runId: string, error: unknown): Promise<void>;
}

const webhookEventData = z.object({
  provider: z.enum(WEBHOOK_PROVIDERS),
  providerEventId: z.string(),
});

/**
 * Exactly two functions at M0 (D146): the daily maintenance heartbeat and the
 * webhook processor. Every step re-reads durable state; no module-level state
 * survives a restart, and step outputs are JSON-safe strings and numbers.
 */
export function createFunctions(client: Inngest, ports: JobPorts) {
  const maintenance = client.createFunction(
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
      await step.run("check-neon-usage", () => ports.checkNeonUsage());
      await step.run("alert-stuck-webhooks", () => ports.alertStuckWebhooks());
      await ports.finishRun(runId, "succeeded");
      return { deleted };
    },
  );

  const processWebhookEvent = client.createFunction(
    {
      id: `${APP_ID}-process-webhook-event`,
      name: "Process webhook event",
      triggers: [{ event: WEBHOOK_EVENT_NAME }],
      retries: limits.ops.jobs.retries,
      onFailure: async ({ error, event, runId }) => {
        await ports.finishRun(runId, "failed", String(error));
        // The original event is nested in the failure payload; a row that
        // cannot be identified still gets the ops alert below.
        const original = webhookEventData.safeParse(event.data.event.data);
        if (original.success) {
          await ports.markWebhookFailed(
            original.data.provider,
            original.data.providerEventId,
            error,
          );
        }
        await ports.alertFinalFailure(runId, error);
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

  return [maintenance, processWebhookEvent];
}
