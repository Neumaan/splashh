import { limits } from "@saas/config/limits";
import {
  claimWebhookEvent,
  deleteWebhookEventsBefore,
  finishJobRun,
  insertJobRun,
  listStuckWebhookEvents,
  markWebhookFailed as markRowFailed,
  markWebhookProcessed,
  readSettingValue,
  upsertSettingValue,
  type PlatformDb,
  type WebhookProvider,
} from "@saas/db";
import { AppError, safeFetch } from "@saas/errors";
import { scrubSensitive } from "@saas/security";

import { billingCycle, parseSetting, SETTINGS_KEYS } from "../settings/schemas";
import { findWebhookHandler } from "../webhooks/registry";
import type { JobPorts, WebhookProcessResult } from "./functions";
import { sendOpsAlert, type OpsAlertEnv } from "./ops-alert";

/** The slice of a pino logger the job ports need; no payload is ever logged. */
export interface JobLogger {
  info(value: unknown): void;
  warn(value: unknown): void;
}

const HOURS_PER_DAY = 24;
const HOURS_TO_MS = 3_600_000;
const PERCENT = 100;

function scrubbed(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return scrubSensitive(text).slice(0, limits.ops.errorMaxChars);
}

async function purge(db: PlatformDb, nowMs: () => number): Promise<number> {
  const cutoff = new Date(
    nowMs() -
      limits.ops.retention.webhookEventsDays * HOURS_TO_MS * HOURS_PER_DAY,
  );
  return deleteWebhookEventsBefore(db, cutoff);
}

function usagePercent(body: unknown): number {
  if (
    body === null ||
    typeof body !== "object" ||
    !("compute_hours" in body) ||
    typeof body.compute_hours !== "number" ||
    !Number.isFinite(body.compute_hours)
  ) {
    throw new AppError("UPSTREAM_UNAVAILABLE", "Invalid Neon usage response");
  }
  return (body.compute_hours / limits.ops.neon.computeHoursPerMonth) * PERCENT;
}

function crossedThresholds(percent: number): string[] {
  return [
    ...(percent >= limits.ops.alerts.warnAtPercent ? ["warn"] : []),
    ...(percent >= limits.ops.alerts.criticalAtPercent ? ["critical"] : []),
  ];
}

async function firedThisCycle(
  db: PlatformDb,
  cycle: string,
): Promise<string[]> {
  const stored = await readSettingValue(db, SETTINGS_KEYS.neonAlerts);
  if (stored === undefined) {
    return [];
  }
  const setting = parseSetting(SETTINGS_KEYS.neonAlerts, stored);
  return setting.billingCycle === cycle ? [...setting.fired] : [];
}

async function persistFired(
  db: PlatformDb,
  cycle: string,
  fired: string[],
  nowMs: () => number,
): Promise<void> {
  await upsertSettingValue(
    db,
    SETTINGS_KEYS.neonAlerts,
    { billingCycle: cycle, fired },
    new Date(nowMs()),
  );
}

async function checkNeon(
  db: PlatformDb,
  env: OpsAlertEnv,
  nowMs: () => number,
  production: boolean,
  logger: JobLogger | undefined,
): Promise<void> {
  const base = env.NEON_API_BASE_URL;
  const key = env.NEON_API_KEY;
  const projectId = env.NEON_PROJECT_ID;
  if (base === undefined || key === undefined || projectId === undefined) {
    if (production) {
      throw new AppError("UPSTREAM_UNAVAILABLE", "Neon watch is unconfigured");
    }
    logger?.info({ event: "job.neon.skipped" });
    return;
  }
  const response = await safeFetch.get(
    `${base}/projects/${projectId}/consumption`,
    { headers: { authorization: `Bearer ${key}` } },
  );
  if (!response.ok) {
    throw new AppError("UPSTREAM_UNAVAILABLE", "Neon usage request failed");
  }
  const percent = usagePercent(await response.json());
  const crossed = crossedThresholds(percent);
  if (crossed.length === 0) {
    return;
  }

  const cycle = billingCycle(nowMs());
  const fired = await firedThisCycle(db, cycle);
  for (const threshold of crossed) {
    if (fired.includes(threshold)) {
      continue;
    }
    // Send first, then persist: a crash can duplicate an alert, never suppress it.
    await sendOpsAlert(
      {
        subject: `Neon usage ${threshold}`,
        text: `${String(Math.round(percent))}% of the monthly allowance used.`,
        runId: "neon",
      },
      env,
      logger,
    );
    fired.push(threshold);
  }
  await persistFired(db, cycle, fired, nowMs);
}

async function alertStuck(
  db: PlatformDb,
  env: OpsAlertEnv,
  nowMs: () => number,
  logger: JobLogger | undefined,
): Promise<void> {
  const cutoff = new Date(
    nowMs() - limits.webhooks.stuckAfterHours * HOURS_TO_MS,
  );
  const rows = await listStuckWebhookEvents(db, cutoff);
  const oldest = rows[0];
  if (oldest === undefined) {
    return;
  }
  await sendOpsAlert(
    {
      subject: "Stuck webhook events",
      text: `${String(rows.length)} events are older than ${String(limits.webhooks.stuckAfterHours)} hours; oldest ${oldest.receivedAt.toISOString()}.`,
      runId: "stuck",
    },
    env,
    logger,
  );
}

async function process(
  db: PlatformDb,
  provider: WebhookProvider,
  providerEventId: string,
  nowMs: () => number,
  logger: JobLogger | undefined,
): Promise<WebhookProcessResult> {
  const row = await claimWebhookEvent(db, provider, providerEventId);
  if (row === undefined) {
    // Already processed/failed, or the event was never stored: nothing to do.
    return { handled: true };
  }
  const handler = findWebhookHandler(provider, row.eventType);
  if (handler === undefined) {
    logger?.info({
      event: "webhook.no-handler",
      provider,
      providerEventId,
      eventType: row.eventType,
    });
    await markWebhookProcessed(db, row.id, new Date(nowMs()));
    return { handled: false };
  }
  await handler({
    id: row.id,
    provider,
    providerEventId,
    eventType: row.eventType,
    payload: row.payload,
    receivedAt: row.receivedAt.toISOString(),
  });
  await markWebhookProcessed(db, row.id, new Date(nowMs()));
  return { handled: true };
}

/**
 * Real Postgres-backed job ports: every step re-reads durable state, so a
 * restart between steps cannot duplicate a purge or re-send an alert.
 */
export function createJobPorts(
  db: PlatformDb,
  alertEnv: OpsAlertEnv,
  nowMs: () => number,
  production: boolean,
  logger?: JobLogger,
): JobPorts {
  return {
    async startRun(runId, jobName) {
      await insertJobRun(db, runId, jobName);
    },
    async finishRun(runId, status, error) {
      await finishJobRun(
        db,
        runId,
        status,
        new Date(nowMs()),
        error === undefined ? undefined : scrubbed(error),
      );
    },
    async purgeExpiredWebhooks() {
      const deleted = await purge(db, nowMs);
      logger?.info({ event: "job.purge", deleted });
      return deleted;
    },
    async checkNeonUsage() {
      await checkNeon(db, alertEnv, nowMs, production, logger);
    },
    async alertStuckWebhooks() {
      await alertStuck(db, alertEnv, nowMs, logger);
    },
    async processWebhookEvent(provider, providerEventId) {
      return process(db, provider, providerEventId, nowMs, logger);
    },
    async markWebhookFailed(provider, providerEventId, error) {
      await markRowFailed(
        db,
        provider,
        providerEventId,
        scrubbed(error),
        new Date(nowMs()),
      );
    },
    async alertFinalFailure(runId, error) {
      await sendOpsAlert(
        {
          subject: "Job failed",
          text: scrubbed(error),
          runId,
        },
        alertEnv,
        logger,
      );
    },
  };
}
