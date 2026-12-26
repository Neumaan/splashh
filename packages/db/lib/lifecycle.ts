import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { limits } from "@saas/config/limits";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { eraseAbuseReportsForOwnerInTransaction } from "./abuse-reports";
import { addDays, addHours } from "./dates";
import { ownedBy } from "./owned-by";
import { findUserSessionState, type UserSessionState } from "./users";
import { schema } from "../schema";

type Db = NodePgDatabase<typeof schema>;
type DbTx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type ExportStatus = (typeof schema.exportStatus.enumValues)[number];

export interface DataExportRow {
  readonly id: string;
  readonly userId: string;
  readonly status: ExportStatus;
  readonly r2Key: string | null;
  readonly expiresAt: Date | null;
  readonly error: string | null;
  readonly requestedAt: Date;
  readonly completedAt: Date | null;
}

async function scheduleAccountDeletion(
  tx: DbTx,
  input: { readonly userId: string; readonly now: Date },
  deletionScheduledFor: Date,
): Promise<void> {
  await tx
    .update(schema.user)
    .set({
      deletionRequestedAt: input.now,
      deletionScheduledFor,
      updatedAt: input.now,
    })
    .where(eq(schema.user.id, input.userId));
}

/**
 * T07.06/D192: every report submission for the creator's pages expires no
 * later than the applicable creator hard-deletion deadline. Tightening only —
 * reactivation, retries, merges and reopening never extend a deadline.
 */
async function tightenAccountReportDeadlines(
  tx: DbTx,
  userId: string,
  deletionScheduledFor: Date,
): Promise<void> {
  const userPages = tx
    .select({ id: schema.pages.id })
    .from(schema.pages)
    .where(ownedBy(schema.pages, userId));
  await tx
    .update(schema.abuseReports)
    .set({
      expiresAt: sql`least(${schema.abuseReports.expiresAt}, ${deletionScheduledFor})`,
    })
    .where(
      or(
        inArray(schema.abuseReports.pageId, userPages),
        eq(schema.abuseReports.ownerUserId, userId),
      ),
    );
}

async function supersedeAccountPublications(
  tx: DbTx,
  input: { readonly userId: string; readonly now: Date },
): Promise<void> {
  await tx
    .update(schema.pagePublications)
    .set({ status: "superseded", updatedAt: input.now })
    .where(
      and(
        ownedBy(schema.pagePublications, input.userId),
        inArray(schema.pagePublications.status, [
          "queued",
          "publishing",
          "failed",
        ]),
      ),
    );
}

async function releaseAccountLivePlacements(
  tx: DbTx,
  userId: string,
): Promise<readonly string[]> {
  const released = await tx
    .delete(schema.mediaPlacements)
    .where(
      and(
        ownedBy(schema.mediaPlacements, userId),
        eq(schema.mediaPlacements.kind, "live"),
      ),
    )
    .returning({ assetId: schema.mediaPlacements.assetId });
  return [...new Set(released.map((row) => row.assetId))];
}

async function unpublishAccountPages(
  tx: DbTx,
  input: { readonly userId: string; readonly now: Date },
): Promise<readonly string[]> {
  const unpublished = await tx
    .update(schema.pages)
    .set({
      status: "unpublished",
      publishedVersionId: null,
      publishedAt: null,
      updatedAt: input.now,
    })
    .where(
      and(
        ownedBy(schema.pages, input.userId),
        or(
          isNotNull(schema.pages.publishedAt),
          eq(schema.pages.status, "live"),
          isNotNull(schema.pages.publishedVersionId),
        ),
      ),
    )
    .returning({ slug: schema.pages.slug });
  return unpublished.map((row) => row.slug);
}

export function requestAccountDeletion(
  db: Db,
  input: {
    readonly userId: string;
    readonly graceDays: number;
    readonly now: Date;
  },
): Promise<{
  readonly deletionScheduledFor: Date;
  readonly unpublishedSlugs: readonly string[];
  readonly unpublishedMediaAssetIds: readonly string[];
}> {
  const deletionScheduledFor = addDays(input.now, input.graceDays);
  return db.transaction(async (tx) => {
    await scheduleAccountDeletion(tx, input, deletionScheduledFor);
    await tightenAccountReportDeadlines(tx, input.userId, deletionScheduledFor);
    await supersedeAccountPublications(tx, input);
    const unpublishedMediaAssetIds = await releaseAccountLivePlacements(
      tx,
      input.userId,
    );
    const unpublishedSlugs = await unpublishAccountPages(tx, input);
    return {
      deletionScheduledFor,
      unpublishedSlugs,
      unpublishedMediaAssetIds,
    };
  });
}

/**
 * Explicit reactivation succeeds only while `deletion_claimed_at` is null and
 * `deletion_scheduled_for` has not passed (D202a).
 */
export async function reactivateAccount(
  db: Db,
  input: { readonly userId: string; readonly now: Date },
): Promise<UserSessionState | undefined> {
  const [updated] = await db
    .update(schema.user)
    .set({
      deletionRequestedAt: null,
      deletionScheduledFor: null,
      updatedAt: input.now,
    })
    .where(
      and(
        eq(schema.user.id, input.userId),
        isNotNull(schema.user.deletionRequestedAt),
        isNull(schema.user.deletionClaimedAt),
        sql`${schema.user.deletionScheduledFor} > ${input.now}`,
      ),
    )
    .returning({ id: schema.user.id });
  if (updated === undefined) {
    return undefined;
  }
  return findUserSessionState(db, updated.id);
}

/**
 * Atomically locks expired accounts for hard deletion so concurrent
 * reactivation cannot win once physical cleanup starts (D202b). Also returns
 * previously claimed rows so a retried Inngest job finishes safely.
 */
export async function claimExpiredDeletions(
  db: Db,
  now: Date,
): Promise<string[]> {
  await db
    .update(schema.user)
    .set({ deletionClaimedAt: now, updatedAt: now })
    .where(
      and(
        lte(schema.user.deletionScheduledFor, now),
        isNull(schema.user.deletionClaimedAt),
      ),
    );
  const rows = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(isNotNull(schema.user.deletionClaimedAt));
  return rows.map((row) => row.id);
}

export async function hardDeleteClaimedUser(
  db: Db,
  input: {
    readonly userId: string;
    readonly cooldownDays: number;
    readonly now: Date;
  },
): Promise<void> {
  const reusableAt = addDays(input.now, input.cooldownDays);
  await db.transaction(async (tx) => {
    await tx
      .update(schema.slugClaims)
      .set({
        status: "cooldown",
        pageId: null,
        userId: null,
        reusableAt,
      })
      .where(ownedBy(schema.slugClaims, input.userId));

    // D192: erase identifying unresolved report/evidence copies before the
    // user row cascades away; minimal decision audit stays non-identifying.
    await eraseAbuseReportsForOwnerInTransaction(tx, {
      userId: input.userId,
      reason: limits.abuseReports.accountErasureReason,
      now: input.now,
    });

    await tx
      .delete(schema.user)
      .where(
        and(
          eq(schema.user.id, input.userId),
          isNotNull(schema.user.deletionClaimedAt),
        ),
      );
  });
}

export function createDataExportWithThrottle(
  db: Db,
  input: {
    readonly userId: string;
    readonly throttleHours: number;
    readonly now: Date;
  },
): Promise<
  | { readonly ok: true; readonly exportRow: DataExportRow }
  | { readonly ok: false; readonly reason: "throttled" }
> {
  const windowStart = addHours(input.now, -input.throttleHours);
  return db.transaction(async (tx) => {
    const [recent] = await tx
      .select({ id: schema.dataExports.id })
      .from(schema.dataExports)
      .where(
        and(
          ownedBy(schema.dataExports, input.userId),
          gte(schema.dataExports.requestedAt, windowStart),
        ),
      )
      .limit(1);
    if (recent !== undefined) {
      return { ok: false, reason: "throttled" };
    }
    const [created] = await tx
      .insert(schema.dataExports)
      .values({
        userId: input.userId,
        status: "pending",
        requestedAt: input.now,
      })
      .returning();
    if (created === undefined) {
      throw new Error("Expected data_exports insert to return row");
    }
    return { ok: true, exportRow: created };
  });
}

export async function getLatestDataExport(
  db: Db,
  userId: string,
): Promise<DataExportRow | undefined> {
  const [row] = await db
    .select()
    .from(schema.dataExports)
    .where(ownedBy(schema.dataExports, userId))
    .orderBy(desc(schema.dataExports.requestedAt))
    .limit(1);
  return row;
}

export async function markDataExportStatus(
  db: Db,
  input: {
    readonly exportId: string;
    readonly userId: string;
    readonly status: ExportStatus;
    readonly r2Key?: string;
    readonly expiresAt?: Date;
    readonly completedAt?: Date;
    readonly error?: string;
  },
): Promise<void> {
  await db
    .update(schema.dataExports)
    .set({
      status: input.status,
      ...(input.r2Key === undefined ? {} : { r2Key: input.r2Key }),
      ...(input.expiresAt === undefined ? {} : { expiresAt: input.expiresAt }),
      ...(input.completedAt === undefined
        ? {}
        : { completedAt: input.completedAt }),
      ...(input.error === undefined ? {} : { error: input.error }),
    })
    .where(
      and(
        eq(schema.dataExports.id, input.exportId),
        ownedBy(schema.dataExports, input.userId),
      ),
    );
}

export interface ExportBundleData {
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly name: string;
    readonly role: string;
    readonly timezone: string;
    readonly onboardingStep: string;
    readonly termsVersion: string | null;
    readonly createdAt: string;
  };
  readonly pages: readonly {
    readonly id: string;
    readonly slug: string;
    readonly publishedAt: string | null;
    readonly createdAt: string;
  }[];
  readonly accounts: readonly {
    readonly providerId: string;
    readonly createdAt: string;
  }[];
}

export async function getExportBundleData(
  db: Db,
  userId: string,
): Promise<ExportBundleData | undefined> {
  const [u] = await db
    .select({
      id: schema.user.id,
      email: schema.user.email,
      name: schema.user.name,
      role: schema.user.role,
      timezone: schema.user.timezone,
      onboardingStep: schema.user.onboardingStep,
      termsVersion: schema.user.termsVersion,
      createdAt: schema.user.createdAt,
    })
    .from(schema.user)
    .where(eq(schema.user.id, userId))
    .limit(1);
  if (u === undefined) {
    return undefined;
  }
  const pageRows = await db
    .select({
      id: schema.pages.id,
      slug: schema.pages.slug,
      publishedAt: schema.pages.publishedAt,
      createdAt: schema.pages.createdAt,
    })
    .from(schema.pages)
    .where(ownedBy(schema.pages, userId));
  const accountRows = await db
    .select({
      providerId: schema.account.providerId,
      createdAt: schema.account.createdAt,
    })
    .from(schema.account)
    .where(ownedBy(schema.account, userId));

  return {
    user: { ...u, createdAt: u.createdAt.toISOString() },
    pages: pageRows.map((p) => ({
      id: p.id,
      slug: p.slug,
      publishedAt: p.publishedAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
    })),
    accounts: accountRows.map((a) => ({
      providerId: a.providerId,
      createdAt: a.createdAt.toISOString(),
    })),
  };
}

export async function createReauthChallenge(
  db: Db,
  input: {
    readonly userId: string;
    readonly codeHash: string;
    readonly expiresAt: Date;
    readonly now: Date;
  },
): Promise<void> {
  await db.insert(schema.reauthChallenges).values({
    userId: input.userId,
    codeHash: input.codeHash,
    expiresAt: input.expiresAt,
    createdAt: input.now,
  });
}

export function verifyAndConsumeReauthChallenge(
  db: Db,
  input: {
    readonly userId: string;
    readonly codeHash: string;
    readonly maxAttempts: number;
    readonly now: Date;
  },
): Promise<"verified" | "invalid"> {
  return db.transaction(async (tx) => {
    const [latest] = await tx
      .select()
      .from(schema.reauthChallenges)
      .where(
        and(
          ownedBy(schema.reauthChallenges, input.userId),
          isNull(schema.reauthChallenges.consumedAt),
          sql`${schema.reauthChallenges.expiresAt} > ${input.now}`,
        ),
      )
      .orderBy(desc(schema.reauthChallenges.createdAt))
      .limit(1);
    if (latest === undefined || latest.attempts >= input.maxAttempts) {
      return "invalid";
    }
    if (latest.codeHash !== input.codeHash) {
      await tx
        .update(schema.reauthChallenges)
        .set({ attempts: latest.attempts + 1 })
        .where(eq(schema.reauthChallenges.id, latest.id));
      return "invalid";
    }
    await tx
      .update(schema.reauthChallenges)
      .set({ consumedAt: input.now })
      .where(eq(schema.reauthChallenges.id, latest.id));
    return "verified";
  });
}
