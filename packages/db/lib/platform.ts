import { and, asc, eq, lt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { schema } from "../schema";

/**
 * The platform tables are ownerless by design, so these helpers carry no
 * `ownedBy` predicate. They exist because D139 bans raw Drizzle under
 * `apps/**`: the API orchestrates, this package owns every statement.
 */

type Db = NodePgDatabase<typeof schema>;

/** The runtime client the API injects; never constructed in this package. */
export type PlatformDb = Db;

/** A zero-query liveness/readiness probe; no user data and no owner scope. */
export async function pingDb(db: Db): Promise<void> {
  await db.execute(sql`select 1`);
}

export type WebhookProvider =
  (typeof schema.webhookProvider.enumValues)[number];
export type WebhookStatus = (typeof schema.webhookStatus.enumValues)[number];
export type WebhookEventRow = typeof schema.webhookEvents.$inferSelect;
export type JobRunStatus = (typeof schema.jobRunStatus.enumValues)[number];

export interface NewWebhookEvent {
  provider: WebhookProvider;
  providerEventId: string;
  eventType: string;
  payload: unknown;
}

/** `undefined` means the unique `(provider, provider_event_id)` already exists. */
export async function insertWebhookEvent(
  db: Db,
  input: NewWebhookEvent,
): Promise<{ id: string; status: WebhookStatus } | undefined> {
  const rows = await db
    .insert(schema.webhookEvents)
    .values({
      provider: input.provider,
      providerEventId: input.providerEventId,
      eventType: input.eventType,
      payload: input.payload,
    })
    .onConflictDoNothing()
    .returning({
      id: schema.webhookEvents.id,
      status: schema.webhookEvents.status,
    });
  return rows[0];
}

export async function findWebhookEventStatus(
  db: Db,
  provider: WebhookProvider,
  providerEventId: string,
): Promise<{ id: string; status: WebhookStatus } | undefined> {
  const rows = await db
    .select({
      id: schema.webhookEvents.id,
      status: schema.webhookEvents.status,
    })
    .from(schema.webhookEvents)
    .where(
      and(
        eq(schema.webhookEvents.provider, provider),
        eq(schema.webhookEvents.providerEventId, providerEventId),
      ),
    )
    .limit(1);
  return rows[0];
}

/**
 * Moves a `received`/`processing` row to `processing` and increments
 * `attempts` in one statement. `undefined` means it was already terminal.
 */
export async function claimWebhookEvent(
  db: Db,
  provider: WebhookProvider,
  providerEventId: string,
): Promise<WebhookEventRow | undefined> {
  const rows = await db
    .update(schema.webhookEvents)
    .set({
      status: "processing",
      attempts: sql`${schema.webhookEvents.attempts} + 1`,
    })
    .where(
      and(
        eq(schema.webhookEvents.provider, provider),
        eq(schema.webhookEvents.providerEventId, providerEventId),
        sql`${schema.webhookEvents.status} in ('received', 'processing')`,
      ),
    )
    .returning();
  return rows[0];
}

export async function markWebhookProcessed(
  db: Db,
  id: string,
  processedAt: Date,
): Promise<void> {
  await db
    .update(schema.webhookEvents)
    .set({ status: "processed", processedAt })
    .where(eq(schema.webhookEvents.id, id));
}

/** `attempts` was already incremented by the last attempt; do not add again. */
export async function markWebhookFailed(
  db: Db,
  provider: WebhookProvider,
  providerEventId: string,
  lastError: string,
  processedAt: Date,
): Promise<void> {
  await db
    .update(schema.webhookEvents)
    .set({ status: "failed", processedAt, lastError })
    .where(
      and(
        eq(schema.webhookEvents.provider, provider),
        eq(schema.webhookEvents.providerEventId, providerEventId),
        sql`${schema.webhookEvents.status} in ('received', 'processing')`,
      ),
    );
}

/** Hard delete by retention (D140); returns the number of removed rows. */
export async function deleteWebhookEventsBefore(
  db: Db,
  cutoff: Date,
): Promise<number> {
  const deleted = await db
    .delete(schema.webhookEvents)
    .where(lt(schema.webhookEvents.receivedAt, cutoff))
    .returning({ id: schema.webhookEvents.id });
  return deleted.length;
}

export interface StuckWebhookEvent {
  id: string;
  receivedAt: Date;
}

export async function listStuckWebhookEvents(
  db: Db,
  cutoff: Date,
): Promise<StuckWebhookEvent[]> {
  return db
    .select({
      id: schema.webhookEvents.id,
      receivedAt: schema.webhookEvents.receivedAt,
    })
    .from(schema.webhookEvents)
    .where(
      and(
        sql`${schema.webhookEvents.status} in ('received', 'processing')`,
        lt(schema.webhookEvents.receivedAt, cutoff),
      ),
    )
    .orderBy(asc(schema.webhookEvents.receivedAt));
}

export async function insertJobRun(
  db: Db,
  runId: string,
  jobName: string,
): Promise<void> {
  await db
    .insert(schema.jobRuns)
    .values({ runId, jobName })
    .onConflictDoNothing();
}

export async function finishJobRun(
  db: Db,
  runId: string,
  status: Extract<JobRunStatus, "succeeded" | "failed">,
  finishedAt: Date,
  error?: string,
): Promise<void> {
  await db
    .update(schema.jobRuns)
    .set({
      status,
      finishedAt,
      ...(error === undefined ? {} : { error }),
    })
    .where(eq(schema.jobRuns.runId, runId));
}

export async function readSettingValue(db: Db, key: string): Promise<unknown> {
  const rows = await db
    .select({ value: schema.settings.value })
    .from(schema.settings)
    .where(eq(schema.settings.key, key))
    .limit(1);
  return rows[0]?.value;
}

export async function upsertSettingValue(
  db: Db,
  key: string,
  value: unknown,
  updatedAt: Date,
): Promise<void> {
  await db
    .insert(schema.settings)
    .values({ key, value, updatedAt })
    .onConflictDoUpdate({
      target: schema.settings.key,
      set: { value, updatedAt },
    });
}
