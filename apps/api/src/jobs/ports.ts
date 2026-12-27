import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import {
  addClickCounts,
  claimExpiredDeletions,
  claimWebhookEvent,
  deleteWebhookEventsBefore,
  findClerkIdByUserId,
  finishJobRun,
  getExportBundleData,
  hardDeleteClaimedUser,
  insertJobRun,
  listStuckWebhookEvents,
  markDataExportStatus,
  markWebhookFailed as markRowFailed,
  markWebhookProcessed,
  purgeExpiredAbuseReports,
  readSettingValue,
  upsertSettingValue,
  type PlatformDb,
  type WebhookProvider,
} from "@saas/db";
import { AppError, safeFetch } from "@saas/errors";
import { scrubSensitive } from "@saas/security";

import type { ClickAggregate } from "../short-links/click-buffer";
import { sendPlainEmail } from "../email/resend-rest";
import {
  markOwnedPublicationAsyncFailed,
  processOwnedPublicationAsyncStep,
  type PublicationAsyncJobInput,
} from "../publish/async-job";
import type { PublicationAsyncExecutors } from "../publish/ports";
import { billingCycle, parseSetting, SETTINGS_KEYS } from "../settings/schemas";
import { buildExportZipBytes, type ExportStorage } from "../storage/r2-exports";
import { findWebhookHandler } from "../webhooks/registry";
import type {
  JobPorts,
  LinkSafetyRecheckResult,
  PublicationAdvanceJobPayload,
  PublicationAdvanceJobResult,
  PublicationAsyncJobPayload,
  SupplementalSafetyRefreshResult,
  WebhookProcessResult,
} from "./functions";
import { sendOpsAlert, type OpsAlertEnv } from "./ops-alert";

/** The slice of a pino logger the job ports need; no payload is ever logged. */
export interface JobLogger {
  info(value: unknown): void;
  warn(value: unknown): void;
}

export interface AccountCleanupPorts {
  purgeCreatorMedia(userId: string): Promise<void>;
  cancelBilling?: ((userId: string) => Promise<void>) | undefined;
  deleteAuthUser?: ((clerkUserId: string) => Promise<void>) | undefined;
}

export interface MediaMaintenancePorts {
  purgeUnconfirmedMedia(now: Date): Promise<number>;
}

/** The Upstash tier of the click buffer, drained and cleared in one MULTI. */
export interface ClickFlushPorts {
  drain(): Promise<readonly ClickAggregate[]>;
}

export interface LinkSafetyJobPorts {
  recheckDueShortLinks(now: Date): Promise<LinkSafetyRecheckResult>;
  refreshSupplementalFeed(now: Date): Promise<SupplementalSafetyRefreshResult>;
}

const DEFAULT_LINK_SAFETY_PORTS: LinkSafetyJobPorts = {
  recheckDueShortLinks: () =>
    Promise.reject(
      new AppError("INTERNAL", "Link safety job ports not configured"),
    ),
  refreshSupplementalFeed: () =>
    Promise.reject(
      new AppError("INTERNAL", "Link safety job ports not configured"),
    ),
};

const DEFAULT_CLEANUP_PORTS: AccountCleanupPorts = {
  purgeCreatorMedia: () => Promise.resolve(),
  cancelBilling: () => Promise.resolve(),
};

const DEFAULT_MEDIA_MAINTENANCE_PORTS: MediaMaintenancePorts = {
  purgeUnconfirmedMedia: () => Promise.resolve(0),
};

const DEFAULT_CLICK_FLUSH_PORTS: ClickFlushPorts = {
  drain: () => Promise.resolve([]),
};

const HOURS_PER_DAY = 24;
const SECONDS_PER_HOUR = 3600;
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

async function purgeAccounts(
  db: PlatformDb,
  nowMs: () => number,
  cleanup: AccountCleanupPorts,
  logger: JobLogger | undefined,
): Promise<number> {
  const now = new Date(nowMs());
  const claimedIds = await claimExpiredDeletions(db, now);
  for (const userId of claimedIds) {
    await cleanup.cancelBilling?.(userId);
    await cleanup.purgeCreatorMedia(userId);
    const clerkUserId = await findClerkIdByUserId(db, userId);
    if (clerkUserId !== null) {
      await cleanup.deleteAuthUser?.(clerkUserId);
    }
    await hardDeleteClaimedUser(db, {
      userId,
      cooldownDays: limits.auth.slugCooldownDays,
      now,
    });
  }
  logger?.info({ event: "job.accounts.purged", count: claimedIds.length });
  return claimedIds.length;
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

async function flushClicks(
  db: PlatformDb,
  clickStore: ClickFlushPorts,
  logger: JobLogger | undefined,
) {
  const entries = await clickStore.drain();
  let dropped = 0;
  const applied = await addClickCounts(
    db,
    entries.flatMap((entry) => {
      const period = new Date(entry.period);
      if (Number.isNaN(period.getTime())) {
        dropped += 1;
        return [];
      }
      return [
        {
          linkId: entry.linkId,
          period,
          source: entry.source,
          count: entry.count,
        },
      ];
    }),
  );
  if (dropped > 0) {
    logger?.warn({ event: "job.click_counts.malformed_period", dropped });
  }
  logger?.info({
    event: "job.click_counts.flushed",
    entries: applied.entries,
    clicks: applied.clicks,
  });
  return applied;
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

interface RunExportInput {
  readonly db: PlatformDb;
  readonly env: OpsAlertEnv;
  readonly storage: ExportStorage | undefined;
  readonly exportId: string;
  readonly userId: string;
  readonly nowMs: () => number;
  readonly logger: JobLogger | undefined;
}

async function runExport(input: RunExportInput): Promise<void> {
  if (input.storage === undefined || !input.storage.isConfigured()) {
    throw new AppError("UPSTREAM_UNAVAILABLE", "Export storage unconfigured");
  }
  await markDataExportStatus(input.db, {
    exportId: input.exportId,
    userId: input.userId,
    status: "processing",
  });
  const bundle = await getExportBundleData(input.db, input.userId);
  if (bundle === undefined) {
    return;
  }
  const zipBytes = buildExportZipBytes(bundle);
  const expiresInSeconds =
    limits.auth.exportDownloadLinkHours * SECONDS_PER_HOUR;
  const { r2Key, downloadUrl } = await input.storage.uploadAndSign({
    userId: input.userId,
    exportId: input.exportId,
    zipBytes,
    expiresInSeconds,
  });
  const completedAt = new Date(input.nowMs());
  const expiresAt = new Date(
    input.nowMs() + limits.auth.exportDownloadLinkHours * HOURS_TO_MS,
  );
  await markDataExportStatus(input.db, {
    exportId: input.exportId,
    userId: input.userId,
    status: "ready",
    r2Key,
    expiresAt,
    completedAt,
  });
  await sendPlainEmail(
    {
      to: bundle.user.email,
      subject: `${site.name} data export ready`,
      text: `Your ${site.name} data export is ready. This link expires in ${String(limits.auth.exportDownloadLinkHours)} hours:\n${downloadUrl}`,
    },
    input.env,
    input.logger,
  );
}

function buildMaintenanceJobPorts(
  db: PlatformDb,
  alertEnv: OpsAlertEnv,
  nowMs: () => number,
  production: boolean,
  logger: JobLogger | undefined,
  cleanup: AccountCleanupPorts,
  mediaMaintenance: MediaMaintenancePorts,
) {
  return {
    async startRun(runId: string, jobName: string) {
      await insertJobRun(db, runId, jobName);
    },
    async finishRun(
      runId: string,
      status: "succeeded" | "failed",
      error?: string,
    ) {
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
    async purgeExpiredReports() {
      const { redactedCount } = await purgeExpiredAbuseReports(
        db,
        new Date(nowMs()),
      );
      logger?.info({ event: "job.purge_reports", redacted: redactedCount });
      return redactedCount;
    },
    purgeDeletedAccounts() {
      return purgeAccounts(db, nowMs, cleanup, logger);
    },
    purgeUnconfirmedMedia() {
      return mediaMaintenance.purgeUnconfirmedMedia(new Date(nowMs()));
    },
    async checkNeonUsage() {
      await checkNeon(db, alertEnv, nowMs, production, logger);
    },
    async alertStuckWebhooks() {
      await alertStuck(db, alertEnv, nowMs, logger);
    },
  };
}

function buildWebhookAndExportJobPorts(
  db: PlatformDb,
  alertEnv: OpsAlertEnv,
  nowMs: () => number,
  logger: JobLogger | undefined,
  exportStorage: ExportStorage | undefined,
  clickStore: ClickFlushPorts,
) {
  return {
    processWebhookEvent(provider: WebhookProvider, providerEventId: string) {
      return process(db, provider, providerEventId, nowMs, logger);
    },
    async markWebhookFailed(
      provider: WebhookProvider,
      providerEventId: string,
      error: unknown,
    ) {
      await markRowFailed(
        db,
        provider,
        providerEventId,
        scrubbed(error),
        new Date(nowMs()),
      );
    },
    async processAccountExport(exportId: string, userId: string) {
      await runExport({
        db,
        env: alertEnv,
        storage: exportStorage,
        exportId,
        userId,
        nowMs,
        logger,
      });
    },
    async markExportFailed(exportId: string, userId: string, error: unknown) {
      await markDataExportStatus(db, {
        exportId,
        userId,
        status: "failed",
        error: scrubbed(error),
      });
    },
    async alertFinalFailure(runId: string, error: unknown) {
      await sendOpsAlert(
        { subject: "Job failed", text: scrubbed(error), runId },
        alertEnv,
        logger,
      );
    },
    flushClickCounts() {
      return flushClicks(db, clickStore, logger);
    },
  };
}

function buildPublicationAdvanceJobPorts(
  nowMs: () => number,
  advance:
    | ((input: {
        readonly userId: string;
        readonly pageId: string;
        readonly now: Date;
      }) => Promise<PublicationAdvanceJobResult>)
    | undefined,
) {
  return {
    advancePublication(input: PublicationAdvanceJobPayload) {
      if (advance === undefined) {
        return Promise.resolve({ advanced: false });
      }
      return advance({ ...input, now: new Date(nowMs()) });
    },
  };
}

function buildPublicationAsyncJobPorts(
  db: PlatformDb,
  nowMs: () => number,
  asyncPublication: PublicationAsyncExecutors | undefined,
) {
  return {
    processPublicationAsyncStep(input: PublicationAsyncJobPayload) {
      const job: PublicationAsyncJobInput = {
        ...input,
        now: new Date(nowMs()),
      };
      return processOwnedPublicationAsyncStep({ db, asyncPublication }, job);
    },
    async markPublicationAsyncFailed(
      input: PublicationAsyncJobPayload,
      error: unknown,
    ) {
      const job: PublicationAsyncJobInput = {
        ...input,
        now: new Date(nowMs()),
      };
      await markOwnedPublicationAsyncFailed(db, job, error);
    },
  };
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
  options?: {
    readonly exportStorage?: ExportStorage;
    readonly cleanup?: AccountCleanupPorts;
    readonly mediaMaintenance?: MediaMaintenancePorts;
    readonly asyncPublication?: PublicationAsyncExecutors;
    readonly advancePublication?: (input: {
      readonly userId: string;
      readonly pageId: string;
      readonly now: Date;
    }) => Promise<PublicationAdvanceJobResult>;
    readonly clickStore?: ClickFlushPorts;
    readonly linkSafety?: LinkSafetyJobPorts;
  },
): JobPorts {
  const cleanup = options?.cleanup ?? DEFAULT_CLEANUP_PORTS;
  const mediaMaintenance =
    options?.mediaMaintenance ?? DEFAULT_MEDIA_MAINTENANCE_PORTS;
  const clickStore = options?.clickStore ?? DEFAULT_CLICK_FLUSH_PORTS;
  const linkSafety = options?.linkSafety ?? DEFAULT_LINK_SAFETY_PORTS;
  return {
    ...buildMaintenanceJobPorts(
      db,
      alertEnv,
      nowMs,
      production,
      logger,
      cleanup,
      mediaMaintenance,
    ),
    ...buildWebhookAndExportJobPorts(
      db,
      alertEnv,
      nowMs,
      logger,
      options?.exportStorage,
      clickStore,
    ),
    ...buildPublicationAdvanceJobPorts(nowMs, options?.advancePublication),
    ...buildPublicationAsyncJobPorts(db, nowMs, options?.asyncPublication),
    recheckLinkSafety: () => linkSafety.recheckDueShortLinks(new Date(nowMs())),
    refreshSupplementalSafetyFeed: () =>
      linkSafety.refreshSupplementalFeed(new Date(nowMs())),
  };
}
