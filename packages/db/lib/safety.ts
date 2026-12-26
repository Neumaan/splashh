import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { limits } from "@saas/config/limits";
import { pgCode } from "@saas/errors";
import { ownedBy } from "./owned-by";
import { schema } from "../schema";

type Db = NodePgDatabase<typeof schema>;
type DbTx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | DbTx;

export type LinkSafetyStatus =
  (typeof schema.linkSafetyStatus.enumValues)[number];
export type SafetyAppealStatus =
  (typeof schema.safetyAppealStatus.enumValues)[number];
export type SafetyFeedKind = (typeof schema.safetyFeedKind.enumValues)[number];

export type DestinationSafetyVerdictRecord =
  typeof schema.destinationSafetyVerdicts.$inferSelect;
export type LinkSafetyAppealRecord =
  typeof schema.linkSafetyAppeals.$inferSelect;
export type SafetyFeedStateRecord = typeof schema.safetyFeedState.$inferSelect;
export type SafetyFeedEntryRecord =
  typeof schema.safetyFeedEntries.$inferSelect;

export interface DisabledShortLinkSummary {
  readonly linkId: string;
  readonly blockId: string;
  readonly wasPreviouslySafe: boolean;
}

export interface LinkSafetyAppealQueueItem {
  readonly appeal: LinkSafetyAppealRecord;
  readonly pageSlug: string;
  readonly pageStatus: (typeof schema.pageLifecycleStatus.enumValues)[number];
  readonly currentVerdictStatus: LinkSafetyStatus;
  readonly currentFlagId: string | null;
  readonly currentTargetUrl: string;
}

export interface ShortLinkRecheckCandidate {
  readonly linkId: string;
  readonly userId: string;
  readonly pageId: string;
  readonly blockId: string;
  readonly code: string;
  readonly targetUrl: string;
  readonly safetyStatus: LinkSafetyStatus;
  readonly safetyCheckedAt: Date | null;
  readonly safetyExpiresAt: Date | null;
  readonly ownerEmail: string;
  readonly pageSlug: string;
}

function truncatedError(error: string): string {
  return error.slice(0, limits.ops.errorMaxChars);
}

function isPgUniqueViolation(error: unknown): boolean {
  return pgCode(error) === "23505";
}

export async function verifyOwnedPageExists(
  tx: Executor,
  userId: string,
  pageId: string,
): Promise<boolean> {
  const [page] = await tx
    .select({ id: schema.pages.id })
    .from(schema.pages)
    .where(and(eq(schema.pages.id, pageId), ownedBy(schema.pages, userId)))
    .limit(1);
  return page !== undefined;
}

export async function findOwnedDestinationSafetyVerdicts(
  db: Executor,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly targetUrls: readonly string[];
  },
): Promise<DestinationSafetyVerdictRecord[]> {
  const unique = [...new Set(input.targetUrls)];
  if (unique.length === 0) {
    return [];
  }
  return db
    .select()
    .from(schema.destinationSafetyVerdicts)
    .where(
      and(
        eq(schema.destinationSafetyVerdicts.pageId, input.pageId),
        ownedBy(schema.destinationSafetyVerdicts, input.userId),
        inArray(schema.destinationSafetyVerdicts.targetUrl, unique),
      ),
    );
}

export async function listOwnedPageDestinationSafetyVerdicts(
  db: Executor,
  input: {
    readonly userId: string;
    readonly pageId: string;
  },
): Promise<DestinationSafetyVerdictRecord[]> {
  return db
    .select()
    .from(schema.destinationSafetyVerdicts)
    .where(
      and(
        eq(schema.destinationSafetyVerdicts.pageId, input.pageId),
        ownedBy(schema.destinationSafetyVerdicts, input.userId),
      ),
    )
    .orderBy(asc(schema.destinationSafetyVerdicts.createdAt));
}

export async function invalidateOwnedDestinationSafetyVerdicts(
  db: Executor,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly keepTargetUrls: readonly string[];
  },
): Promise<number> {
  const keep = [...new Set(input.keepTargetUrls)];
  const existing = await listOwnedPageDestinationSafetyVerdicts(db, {
    userId: input.userId,
    pageId: input.pageId,
  });
  const staleIds = existing
    .filter((row) => !keep.includes(row.targetUrl))
    .map((row) => row.id);
  if (staleIds.length === 0) {
    return 0;
  }
  const deleted = await db
    .delete(schema.destinationSafetyVerdicts)
    .where(
      and(
        ownedBy(schema.destinationSafetyVerdicts, input.userId),
        eq(schema.destinationSafetyVerdicts.pageId, input.pageId),
        inArray(schema.destinationSafetyVerdicts.id, staleIds),
      ),
    )
    .returning({ id: schema.destinationSafetyVerdicts.id });
  return deleted.length;
}

async function lockOwnedVerdictRow(
  tx: DbTx,
  userId: string,
  pageId: string,
  targetUrl: string,
): Promise<DestinationSafetyVerdictRecord | undefined> {
  const [row] = await tx
    .select()
    .from(schema.destinationSafetyVerdicts)
    .where(
      and(
        ownedBy(schema.destinationSafetyVerdicts, userId),
        eq(schema.destinationSafetyVerdicts.pageId, pageId),
        eq(schema.destinationSafetyVerdicts.targetUrl, targetUrl),
      ),
    )
    .for("update")
    .limit(1);
  return row;
}

function staleOrFreshGuard(checkedAt: Date) {
  return or(
    isNull(schema.shortLink.safetyCheckedAt),
    lte(schema.shortLink.safetyCheckedAt, checkedAt),
  );
}

async function applyShortLinkAllowPatch(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly targetUrl: string;
    readonly checkedAt: Date;
    readonly expiresAt: Date;
  },
  options: {
    readonly onlyBlocked: boolean;
    readonly activateBlockIds?: readonly string[] | undefined;
  },
): Promise<readonly string[]> {
  const statusCond = options.onlyBlocked
    ? eq(schema.shortLink.safetyStatus, "blocked")
    : ne(schema.shortLink.safetyStatus, "blocked");
  const baseCond = and(
    ownedBy(schema.shortLink, input.userId),
    eq(schema.shortLink.pageId, input.pageId),
    eq(schema.shortLink.targetUrl, input.targetUrl),
    statusCond,
    staleOrFreshGuard(input.checkedAt),
  );
  const activateIds = [...new Set(options.activateBlockIds ?? [])];
  if (activateIds.length > 0) {
    const restored = await tx
      .update(schema.shortLink)
      .set({
        status: "active",
        safetyStatus: "allow",
        safetyCheckedUrl: input.targetUrl,
        safetyCheckedAt: input.checkedAt,
        safetyExpiresAt: input.expiresAt,
      })
      .where(and(baseCond, inArray(schema.shortLink.blockId, activateIds)))
      .returning({ id: schema.shortLink.id });
    return restored.map((row) => row.id);
  }
  await tx
    .update(schema.shortLink)
    .set({
      safetyStatus: "allow",
      safetyCheckedUrl: input.targetUrl,
      safetyCheckedAt: input.checkedAt,
      safetyExpiresAt: input.expiresAt,
    })
    .where(baseCond);
  return [];
}

async function syncShortLinksToAllow(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly targetUrl: string;
    readonly checkedAt: Date;
    readonly expiresAt: Date;
    readonly clearBlock: boolean;
    readonly restoreBlockIds?: readonly string[] | undefined;
  },
): Promise<readonly string[]> {
  if (!input.clearBlock) {
    await applyShortLinkAllowPatch(tx, input, { onlyBlocked: false });
    return [];
  }
  const restoreIds = [...new Set(input.restoreBlockIds ?? [])];
  const restored =
    restoreIds.length > 0
      ? await applyShortLinkAllowPatch(tx, input, {
          onlyBlocked: true,
          activateBlockIds: restoreIds,
        })
      : [];
  await applyShortLinkAllowPatch(tx, input, { onlyBlocked: true });
  return restored;
}

export type RecordDestinationAllowResult =
  | { readonly ok: true; readonly verdict: DestinationSafetyVerdictRecord }
  | {
      readonly ok: false;
      readonly reason:
        "not_found" | "blocked" | "stale" | "flag_mismatch_or_stale";
    };

function canRecordAllow(
  existing: DestinationSafetyVerdictRecord | undefined,
  input: {
    readonly checkedAt: Date;
    readonly clearBlock?: boolean;
    readonly expectedFlagId?: string;
  },
): "blocked" | "stale" | "flag_mismatch_or_stale" | undefined {
  if (input.clearBlock === true) {
    const mismatch =
      existing === undefined ||
      existing.status !== "blocked" ||
      existing.flagId !== input.expectedFlagId ||
      (existing.checkedAt !== null &&
        existing.checkedAt.getTime() > input.checkedAt.getTime());
    return mismatch ? "flag_mismatch_or_stale" : undefined;
  }
  if (existing === undefined) {
    return undefined;
  }
  if (existing.status === "blocked") {
    return "blocked";
  }
  if (
    existing.checkedAt !== null &&
    existing.checkedAt.getTime() > input.checkedAt.getTime()
  ) {
    return "stale";
  }
  return undefined;
}

async function upsertAllowVerdictRow(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly targetUrl: string;
    readonly checkedAt: Date;
    readonly expiresAt: Date;
    readonly observedUrls: readonly string[];
  },
): Promise<DestinationSafetyVerdictRecord> {
  const [verdict] = await tx
    .insert(schema.destinationSafetyVerdicts)
    .values({
      userId: input.userId,
      pageId: input.pageId,
      targetUrl: input.targetUrl,
      status: "allow",
      flagId: null,
      reasonCode: null,
      checkedAt: input.checkedAt,
      expiresAt: input.expiresAt,
      observedUrls: [...input.observedUrls],
      lastAttemptAt: input.checkedAt,
      lastAttemptError: null,
      createdAt: input.checkedAt,
      updatedAt: input.checkedAt,
    })
    .onConflictDoUpdate({
      target: [
        schema.destinationSafetyVerdicts.pageId,
        schema.destinationSafetyVerdicts.targetUrl,
      ],
      set: {
        status: "allow",
        flagId: null,
        reasonCode: null,
        checkedAt: input.checkedAt,
        expiresAt: input.expiresAt,
        observedUrls: [...input.observedUrls],
        lastAttemptAt: input.checkedAt,
        lastAttemptError: null,
        updatedAt: input.checkedAt,
      },
    })
    .returning();
  if (verdict === undefined) {
    throw new Error("Expected destination_safety_verdicts upsert");
  }
  return verdict;
}

export async function recordOwnedDestinationSafetyAllow(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly targetUrl: string;
    readonly checkedAt: Date;
    readonly expiresAt: Date;
    readonly observedUrls: readonly string[];
    readonly clearBlock?: boolean;
    readonly expectedFlagId?: string;
    readonly restoreBlockIds?: readonly string[];
  },
): Promise<RecordDestinationAllowResult> {
  return db.transaction(async (tx) => {
    if (!(await verifyOwnedPageExists(tx, input.userId, input.pageId))) {
      return { ok: false, reason: "not_found" };
    }
    const existing = await lockOwnedVerdictRow(
      tx,
      input.userId,
      input.pageId,
      input.targetUrl,
    );
    const rejected = canRecordAllow(existing, input);
    if (rejected !== undefined) {
      return { ok: false, reason: rejected };
    }
    const verdict = await upsertAllowVerdictRow(tx, input);
    await syncShortLinksToAllow(tx, {
      userId: input.userId,
      pageId: input.pageId,
      targetUrl: input.targetUrl,
      checkedAt: input.checkedAt,
      expiresAt: input.expiresAt,
      clearBlock: input.clearBlock === true,
      restoreBlockIds: input.restoreBlockIds,
    });
    return { ok: true, verdict };
  });
}

export type RecordDestinationBlockedResult =
  | {
      readonly ok: true;
      readonly verdict: DestinationSafetyVerdictRecord;
      readonly disabledLinks: readonly DisabledShortLinkSummary[];
    }
  | { readonly ok: false; readonly reason: "not_found" | "stale" };

async function upsertBlockedVerdictRow(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly targetUrl: string;
    readonly reasonCode: string;
    readonly checkedAt: Date;
    readonly observedUrls: readonly string[];
  },
  preservedFlagId: string | null,
): Promise<DestinationSafetyVerdictRecord> {
  const nextFlagId = preservedFlagId ?? sql`uuidv7()`;
  const reasonCode = input.reasonCode.slice(
    0,
    limits.safety.reasonCodeMaxChars,
  );
  const [verdict] = await tx
    .insert(schema.destinationSafetyVerdicts)
    .values({
      userId: input.userId,
      pageId: input.pageId,
      targetUrl: input.targetUrl,
      status: "blocked",
      flagId: sql`uuidv7()`,
      reasonCode,
      checkedAt: input.checkedAt,
      expiresAt: null,
      observedUrls: [...input.observedUrls],
      lastAttemptAt: input.checkedAt,
      lastAttemptError: null,
      createdAt: input.checkedAt,
      updatedAt: input.checkedAt,
    })
    .onConflictDoUpdate({
      target: [
        schema.destinationSafetyVerdicts.pageId,
        schema.destinationSafetyVerdicts.targetUrl,
      ],
      set: {
        status: "blocked",
        flagId: nextFlagId,
        reasonCode,
        checkedAt: input.checkedAt,
        expiresAt: null,
        observedUrls: [...input.observedUrls],
        lastAttemptAt: input.checkedAt,
        lastAttemptError: null,
        updatedAt: input.checkedAt,
      },
    })
    .returning();
  if (verdict === undefined) {
    throw new Error("Expected destination_safety_verdicts block upsert");
  }
  return verdict;
}

async function syncShortLinksToBlocked(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly targetUrl: string;
    readonly checkedAt: Date;
    readonly disableShortLinks: boolean;
  },
): Promise<readonly DisabledShortLinkSummary[]> {
  const matchingLinks = await tx
    .select({
      id: schema.shortLink.id,
      blockId: schema.shortLink.blockId,
      status: schema.shortLink.status,
      safetyStatus: schema.shortLink.safetyStatus,
    })
    .from(schema.shortLink)
    .where(
      and(
        ownedBy(schema.shortLink, input.userId),
        eq(schema.shortLink.pageId, input.pageId),
        eq(schema.shortLink.targetUrl, input.targetUrl),
        staleOrFreshGuard(input.checkedAt),
      ),
    )
    .for("update");
  if (matchingLinks.length === 0) {
    return [];
  }
  await tx
    .update(schema.shortLink)
    .set({
      ...(input.disableShortLinks ? { status: "disabled" } : {}),
      safetyStatus: "blocked",
      safetyCheckedUrl: input.targetUrl,
      safetyCheckedAt: input.checkedAt,
      safetyExpiresAt: null,
    })
    .where(
      and(
        ownedBy(schema.shortLink, input.userId),
        inArray(
          schema.shortLink.id,
          matchingLinks.map((row) => row.id),
        ),
      ),
    );
  if (!input.disableShortLinks) {
    return [];
  }
  return matchingLinks
    .filter((link) => link.status === "active")
    .map((link) => ({
      linkId: link.id,
      blockId: link.blockId,
      wasPreviouslySafe: link.safetyStatus === "allow",
    }));
}

export async function recordOwnedDestinationSafetyBlocked(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly targetUrl: string;
    readonly reasonCode: string;
    readonly checkedAt: Date;
    readonly observedUrls: readonly string[];
    readonly disableShortLinks?: boolean;
    readonly newFlag?: boolean;
  },
): Promise<RecordDestinationBlockedResult> {
  return db.transaction(async (tx) => {
    if (!(await verifyOwnedPageExists(tx, input.userId, input.pageId))) {
      return { ok: false, reason: "not_found" };
    }
    const existing = await lockOwnedVerdictRow(
      tx,
      input.userId,
      input.pageId,
      input.targetUrl,
    );
    if (
      existing !== undefined &&
      existing.checkedAt !== null &&
      existing.checkedAt.getTime() > input.checkedAt.getTime()
    ) {
      return { ok: false, reason: "stale" };
    }
    const preservedFlagId =
      existing !== undefined &&
      existing.status === "blocked" &&
      input.newFlag !== true
        ? existing.flagId
        : null;
    const verdict = await upsertBlockedVerdictRow(tx, input, preservedFlagId);
    const disabledLinks = await syncShortLinksToBlocked(tx, {
      userId: input.userId,
      pageId: input.pageId,
      targetUrl: input.targetUrl,
      checkedAt: input.checkedAt,
      disableShortLinks: input.disableShortLinks === true,
    });
    return { ok: true, verdict, disabledLinks };
  });
}

export async function recordOwnedDestinationSafetyAttemptFailure(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly targetUrl: string;
    readonly attemptedAt: Date;
    readonly error: string;
  },
): Promise<boolean> {
  if (!(await verifyOwnedPageExists(db, input.userId, input.pageId))) {
    return false;
  }
  const message = truncatedError(input.error);
  await db
    .insert(schema.destinationSafetyVerdicts)
    .values({
      userId: input.userId,
      pageId: input.pageId,
      targetUrl: input.targetUrl,
      status: "unknown",
      flagId: null,
      reasonCode: null,
      checkedAt: null,
      expiresAt: null,
      observedUrls: [],
      lastAttemptAt: input.attemptedAt,
      lastAttemptError: message,
      createdAt: input.attemptedAt,
      updatedAt: input.attemptedAt,
    })
    .onConflictDoUpdate({
      target: [
        schema.destinationSafetyVerdicts.pageId,
        schema.destinationSafetyVerdicts.targetUrl,
      ],
      set: {
        lastAttemptAt: input.attemptedAt,
        lastAttemptError: message,
        updatedAt: input.attemptedAt,
      },
    });
  return true;
}

export type SubmitAppealResult =
  | { readonly ok: true; readonly appeal: LinkSafetyAppealRecord }
  | {
      readonly ok: false;
      readonly reason: "flag_not_active" | "already_pending";
    };

export async function submitOwnedLinkSafetyAppeal(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly blockId?: string | null;
    readonly targetUrl: string;
    readonly flagId: string;
    readonly creatorNote: string;
    readonly now: Date;
  },
): Promise<SubmitAppealResult> {
  return db.transaction(async (tx) => {
    const verdict = await lockOwnedVerdictRow(
      tx,
      input.userId,
      input.pageId,
      input.targetUrl,
    );
    if (
      verdict === undefined ||
      verdict.status !== "blocked" ||
      verdict.flagId !== input.flagId ||
      verdict.reasonCode === null
    ) {
      return { ok: false, reason: "flag_not_active" };
    }
    return insertPendingAppeal(tx, verdict.id, verdict.reasonCode, input);
  });
}

async function insertPendingAppeal(
  tx: DbTx,
  verdictId: string,
  flagReasonCode: string,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly blockId?: string | null;
    readonly targetUrl: string;
    readonly flagId: string;
    readonly creatorNote: string;
    readonly now: Date;
  },
): Promise<SubmitAppealResult> {
  try {
    const [appeal] = await tx
      .insert(schema.linkSafetyAppeals)
      .values({
        userId: input.userId,
        pageId: input.pageId,
        verdictId,
        blockId: input.blockId ?? null,
        targetUrl: input.targetUrl,
        flagId: input.flagId,
        flagReasonCode,
        creatorNote: input.creatorNote,
        status: "pending",
        createdAt: input.now,
        updatedAt: input.now,
      })
      .returning();
    if (appeal === undefined) {
      throw new Error("Expected link_safety_appeals insert");
    }
    return { ok: true, appeal };
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      return { ok: false, reason: "already_pending" };
    }
    throw error;
  }
}

function encodeAppealCursor(createdAt: Date, id: string): string {
  return `${createdAt.toISOString()}|${id}`;
}

function decodeAppealCursor(
  cursor: string,
): { readonly createdAt: Date; readonly id: string } | undefined {
  const sep = cursor.indexOf("|");
  if (sep <= 0) {
    return undefined;
  }
  const iso = cursor.slice(0, sep);
  const id = cursor.slice(sep + 1);
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime()) || id.length === 0) {
    return undefined;
  }
  return { createdAt: parsed, id };
}

export async function listLinkSafetyAppeals(
  db: Executor,
  input: {
    readonly status?: SafetyAppealStatus | undefined;
    readonly cursor?: string | undefined;
    readonly limit: number;
  },
): Promise<
  | {
      readonly ok: true;
      readonly appeals: readonly LinkSafetyAppealRecord[];
      readonly nextCursor: string | null;
    }
  | { readonly ok: false; readonly reason: "invalid_cursor" }
> {
  const conditions = [];
  if (input.status !== undefined) {
    conditions.push(eq(schema.linkSafetyAppeals.status, input.status));
  }
  if (input.cursor !== undefined) {
    const decoded = decodeAppealCursor(input.cursor);
    if (decoded === undefined) {
      return { ok: false, reason: "invalid_cursor" };
    }
    conditions.push(
      or(
        lt(schema.linkSafetyAppeals.createdAt, decoded.createdAt),
        and(
          eq(schema.linkSafetyAppeals.createdAt, decoded.createdAt),
          lt(schema.linkSafetyAppeals.id, decoded.id),
        ),
      ),
    );
  }
  const rows = await db
    .select()
    .from(schema.linkSafetyAppeals)
    .where(conditions.length === 0 ? undefined : and(...conditions))
    .orderBy(
      desc(schema.linkSafetyAppeals.createdAt),
      desc(schema.linkSafetyAppeals.id),
    )
    .limit(input.limit + 1);
  const hasMore = rows.length > input.limit;
  const page = hasMore ? rows.slice(0, input.limit) : rows;
  const last = page.at(-1);
  return {
    ok: true,
    appeals: page,
    nextCursor:
      hasMore && last !== undefined
        ? encodeAppealCursor(last.createdAt, last.id)
        : null,
  };
}

export async function listOwnedLinkSafetyAppeals(
  db: Executor,
  input: {
    readonly userId: string;
    readonly pageId: string;
  },
): Promise<LinkSafetyAppealRecord[]> {
  return db
    .select()
    .from(schema.linkSafetyAppeals)
    .where(
      and(
        ownedBy(schema.linkSafetyAppeals, input.userId),
        eq(schema.linkSafetyAppeals.pageId, input.pageId),
      ),
    )
    .orderBy(desc(schema.linkSafetyAppeals.createdAt));
}

export async function findLinkSafetyAppealById(
  db: Executor,
  appealId: string,
): Promise<LinkSafetyAppealQueueItem | undefined> {
  const [row] = await db
    .select({
      appeal: schema.linkSafetyAppeals,
      pageSlug: schema.pages.slug,
      pageStatus: schema.pages.status,
      currentVerdictStatus: schema.destinationSafetyVerdicts.status,
      currentFlagId: schema.destinationSafetyVerdicts.flagId,
      currentTargetUrl: schema.destinationSafetyVerdicts.targetUrl,
    })
    .from(schema.linkSafetyAppeals)
    .innerJoin(
      schema.pages,
      eq(schema.pages.id, schema.linkSafetyAppeals.pageId),
    )
    .innerJoin(
      schema.destinationSafetyVerdicts,
      eq(
        schema.destinationSafetyVerdicts.id,
        schema.linkSafetyAppeals.verdictId,
      ),
    )
    .where(eq(schema.linkSafetyAppeals.id, appealId))
    .limit(1);
  return row;
}

export type ResolveAppealResult =
  | {
      readonly ok: true;
      readonly appeal: LinkSafetyAppealRecord;
      readonly restoredLinkIds: readonly string[];
    }
  | {
      readonly ok: false;
      readonly reason: "not_found" | "stale_or_superseded";
    };

interface ResolveAppealInput {
  readonly appealId: string;
  readonly reviewerUserId: string;
  readonly decision: "approved" | "rejected";
  readonly decisionReason: string;
  readonly expectedFlagId: string;
  readonly expectedTargetUrl: string;
  readonly checkedAt?: Date | undefined;
  readonly expiresAt?: Date | undefined;
  readonly observedUrls?: readonly string[] | undefined;
  readonly restoreBlockIds?: readonly string[] | undefined;
  readonly now: Date;
}

async function lockPendingAppealAndVerdict(
  tx: DbTx,
  input: ResolveAppealInput,
): Promise<
  | {
      readonly ok: true;
      readonly appeal: LinkSafetyAppealRecord;
      readonly verdict: DestinationSafetyVerdictRecord;
    }
  | { readonly ok: false; readonly reason: "not_found" | "stale_or_superseded" }
> {
  const [appeal] = await tx
    .select()
    .from(schema.linkSafetyAppeals)
    .where(eq(schema.linkSafetyAppeals.id, input.appealId))
    .for("update")
    .limit(1);
  if (appeal === undefined) {
    return { ok: false, reason: "not_found" };
  }
  const appealMatches =
    appeal.status === "pending" &&
    appeal.flagId === input.expectedFlagId &&
    appeal.targetUrl === input.expectedTargetUrl;
  if (!appealMatches) {
    return { ok: false, reason: "stale_or_superseded" };
  }
  const [verdict] = await tx
    .select()
    .from(schema.destinationSafetyVerdicts)
    .where(
      and(
        eq(schema.destinationSafetyVerdicts.id, appeal.verdictId),
        ownedBy(schema.destinationSafetyVerdicts, appeal.userId),
      ),
    )
    .for("update")
    .limit(1);
  const verdictMatches =
    verdict !== undefined &&
    verdict.status === "blocked" &&
    verdict.flagId === input.expectedFlagId &&
    verdict.targetUrl === input.expectedTargetUrl;
  if (!verdictMatches) {
    return { ok: false, reason: "stale_or_superseded" };
  }
  return { ok: true, appeal, verdict };
}

async function applyApprovedAppealVerdict(
  tx: DbTx,
  appeal: LinkSafetyAppealRecord,
  verdict: DestinationSafetyVerdictRecord,
  input: ResolveAppealInput,
): Promise<readonly string[] | undefined> {
  if (
    input.checkedAt === undefined ||
    input.expiresAt === undefined ||
    input.expiresAt.getTime() <= input.checkedAt.getTime() ||
    (verdict.checkedAt !== null &&
      verdict.checkedAt.getTime() > input.checkedAt.getTime())
  ) {
    return undefined;
  }
  await tx
    .update(schema.destinationSafetyVerdicts)
    .set({
      status: "allow",
      flagId: null,
      reasonCode: null,
      checkedAt: input.checkedAt,
      expiresAt: input.expiresAt,
      observedUrls: [...(input.observedUrls ?? [])],
      lastAttemptAt: input.checkedAt,
      lastAttemptError: null,
      updatedAt: input.now,
    })
    .where(
      and(
        eq(schema.destinationSafetyVerdicts.id, verdict.id),
        ownedBy(schema.destinationSafetyVerdicts, appeal.userId),
        eq(schema.destinationSafetyVerdicts.flagId, input.expectedFlagId),
        eq(schema.destinationSafetyVerdicts.targetUrl, input.expectedTargetUrl),
      ),
    );
  return syncShortLinksToAllow(tx, {
    userId: appeal.userId,
    pageId: appeal.pageId,
    targetUrl: input.expectedTargetUrl,
    checkedAt: input.checkedAt,
    expiresAt: input.expiresAt,
    clearBlock: true,
    restoreBlockIds: input.restoreBlockIds,
  });
}

export async function resolveLinkSafetyAppeal(
  db: Db,
  input: ResolveAppealInput,
): Promise<ResolveAppealResult> {
  return db.transaction(async (tx) => {
    const locked = await lockPendingAppealAndVerdict(tx, input);
    if (!locked.ok) {
      return locked;
    }
    let restoredLinkIds: readonly string[] = [];
    if (input.decision === "approved") {
      const restored = await applyApprovedAppealVerdict(
        tx,
        locked.appeal,
        locked.verdict,
        input,
      );
      if (restored === undefined) {
        return { ok: false, reason: "stale_or_superseded" };
      }
      restoredLinkIds = restored;
    }
    const [updatedAppeal] = await tx
      .update(schema.linkSafetyAppeals)
      .set({
        status: input.decision,
        reviewedByUserId: input.reviewerUserId,
        reviewedAt: input.now,
        decisionReason: input.decisionReason.slice(
          0,
          limits.safety.appealDecisionReasonMaxChars,
        ),
        updatedAt: input.now,
      })
      .where(
        and(
          eq(schema.linkSafetyAppeals.id, locked.appeal.id),
          ownedBy(schema.linkSafetyAppeals, locked.appeal.userId),
          eq(schema.linkSafetyAppeals.status, "pending"),
        ),
      )
      .returning();
    if (updatedAppeal === undefined) {
      return { ok: false, reason: "stale_or_superseded" };
    }
    return { ok: true, appeal: updatedAppeal, restoredLinkIds };
  });
}

export async function readSafetyFeedState(
  db: Executor,
  feedKey: string,
): Promise<SafetyFeedStateRecord | undefined> {
  const [row] = await db
    .select()
    .from(schema.safetyFeedState)
    .where(eq(schema.safetyFeedState.feedKey, feedKey))
    .limit(1);
  return row;
}

export async function listSafetyFeedStatesByKind(
  db: Executor,
  kind: SafetyFeedKind,
): Promise<SafetyFeedStateRecord[]> {
  return db
    .select()
    .from(schema.safetyFeedState)
    .where(eq(schema.safetyFeedState.kind, kind))
    .orderBy(asc(schema.safetyFeedState.feedKey));
}

export async function upsertSafetyFeedVerified(
  db: Executor,
  input: {
    readonly feedKey: string;
    readonly kind: SafetyFeedKind;
    readonly versionToken: string | null;
    readonly verifiedAt: Date;
    readonly validUntil: Date | null;
    readonly now: Date;
  },
): Promise<SafetyFeedStateRecord> {
  const [row] = await db
    .insert(schema.safetyFeedState)
    .values({
      feedKey: input.feedKey,
      kind: input.kind,
      versionToken: input.versionToken,
      lastVerifiedAt: input.verifiedAt,
      validUntil: input.validUntil,
      lastAttemptAt: input.now,
      lastError: null,
      degraded: false,
      degradedAlertedAt: null,
      updatedAt: input.now,
    })
    .onConflictDoUpdate({
      target: schema.safetyFeedState.feedKey,
      set: {
        versionToken: input.versionToken,
        lastVerifiedAt: input.verifiedAt,
        validUntil: input.validUntil,
        lastAttemptAt: input.now,
        lastError: null,
        degraded: false,
        degradedAlertedAt: null,
        updatedAt: input.now,
      },
    })
    .returning();
  if (row === undefined) {
    throw new Error("Expected safety_feed_state upsert");
  }
  return row;
}

export async function recordSafetyFeedFailure(
  db: Executor,
  input: {
    readonly feedKey: string;
    readonly kind: SafetyFeedKind;
    readonly attemptedAt: Date;
    readonly error: string;
    readonly degraded: boolean;
    readonly alertSentAt?: Date | undefined;
    readonly now: Date;
  },
): Promise<SafetyFeedStateRecord> {
  const message = truncatedError(input.error);
  const [row] = await db
    .insert(schema.safetyFeedState)
    .values({
      feedKey: input.feedKey,
      kind: input.kind,
      versionToken: null,
      lastVerifiedAt: null,
      validUntil: null,
      lastAttemptAt: input.attemptedAt,
      lastError: message,
      degraded: input.degraded,
      degradedAlertedAt: input.alertSentAt ?? null,
      updatedAt: input.now,
    })
    .onConflictDoUpdate({
      target: schema.safetyFeedState.feedKey,
      set: {
        lastAttemptAt: input.attemptedAt,
        lastError: message,
        degraded: input.degraded,
        ...(input.alertSentAt === undefined
          ? {}
          : { degradedAlertedAt: input.alertSentAt }),
        updatedAt: input.now,
      },
    })
    .returning();
  if (row === undefined) {
    throw new Error("Expected safety_feed_state failure upsert");
  }
  return row;
}

async function removePrimaryFeedIndices(
  tx: DbTx,
  feedKey: string,
  removals: readonly number[],
): Promise<void> {
  if (removals.length === 0) {
    return;
  }
  const current = await tx
    .select({
      id: schema.safetyFeedEntries.id,
      entryKey: schema.safetyFeedEntries.entryKey,
    })
    .from(schema.safetyFeedEntries)
    .where(eq(schema.safetyFeedEntries.feedKey, feedKey))
    .orderBy(asc(schema.safetyFeedEntries.entryKey));
  const removeIds = removals
    .map((index) => current[index]?.id)
    .filter((id): id is string => id !== undefined);
  if (removeIds.length > 0) {
    await tx
      .delete(schema.safetyFeedEntries)
      .where(inArray(schema.safetyFeedEntries.id, removeIds));
  }
}

export async function applyPrimaryFeedDiff(
  db: Db,
  input: {
    readonly feedKey: string;
    readonly versionToken: string;
    readonly verifiedAt: Date;
    readonly validUntil: Date;
    readonly reset: boolean;
    readonly removals: readonly number[];
    readonly additions: readonly string[];
    readonly threatType: string;
    readonly now: Date;
  },
): Promise<SafetyFeedStateRecord> {
  return db.transaction(async (tx) => {
    const state = await upsertSafetyFeedVerified(tx, {
      feedKey: input.feedKey,
      kind: "primary",
      versionToken: input.versionToken,
      verifiedAt: input.verifiedAt,
      validUntil: input.validUntil,
      now: input.now,
    });
    if (input.reset) {
      await tx
        .delete(schema.safetyFeedEntries)
        .where(eq(schema.safetyFeedEntries.feedKey, input.feedKey));
    } else {
      await removePrimaryFeedIndices(tx, input.feedKey, input.removals);
    }
    const uniqueAdditions = [...new Set(input.additions)];
    if (uniqueAdditions.length > 0) {
      await tx
        .insert(schema.safetyFeedEntries)
        .values(
          uniqueAdditions.map((entryKey) => ({
            feedKey: input.feedKey,
            entryKey,
            threatType: input.threatType,
            createdAt: input.now,
          })),
        )
        .onConflictDoUpdate({
          target: [
            schema.safetyFeedEntries.feedKey,
            schema.safetyFeedEntries.entryKey,
          ],
          set: { threatType: input.threatType },
        });
    }
    return state;
  });
}

export async function replaceSupplementalFeedEntries(
  db: Db,
  input: {
    readonly feedKey: string;
    readonly versionToken: string | null;
    readonly verifiedAt: Date;
    readonly entries: readonly {
      readonly entryKey: string;
      readonly threatType: string;
    }[];
    readonly now: Date;
  },
): Promise<SafetyFeedStateRecord> {
  return db.transaction(async (tx) => {
    const state = await upsertSafetyFeedVerified(tx, {
      feedKey: input.feedKey,
      kind: "supplemental",
      versionToken: input.versionToken,
      verifiedAt: input.verifiedAt,
      validUntil: null,
      now: input.now,
    });
    await tx
      .delete(schema.safetyFeedEntries)
      .where(eq(schema.safetyFeedEntries.feedKey, input.feedKey));
    const deduped = new Map<string, string>();
    for (const entry of input.entries) {
      deduped.set(entry.entryKey, entry.threatType);
    }
    if (deduped.size > 0) {
      await tx.insert(schema.safetyFeedEntries).values(
        [...deduped.entries()].map(([entryKey, threatType]) => ({
          feedKey: input.feedKey,
          entryKey,
          threatType,
          createdAt: input.now,
        })),
      );
    }
    return state;
  });
}

export async function findMatchingSafetyFeedEntries(
  db: Executor,
  input: {
    readonly feedKeys?: readonly string[] | undefined;
    readonly entryKeys: readonly string[];
  },
): Promise<SafetyFeedEntryRecord[]> {
  const uniqueKeys = [...new Set(input.entryKeys)];
  if (uniqueKeys.length === 0) {
    return [];
  }
  const conditions = [inArray(schema.safetyFeedEntries.entryKey, uniqueKeys)];
  if (input.feedKeys !== undefined) {
    const uniqueFeeds = [...new Set(input.feedKeys)];
    if (uniqueFeeds.length === 0) {
      return [];
    }
    conditions.push(inArray(schema.safetyFeedEntries.feedKey, uniqueFeeds));
  }
  return db
    .select()
    .from(schema.safetyFeedEntries)
    .where(and(...conditions));
}

/**
 * Lists active short links on live, non-banned pages due for the 6-hourly
 * destination safety recheck (or missing/expired safety evidence).
 */
export async function listShortLinksDueForSafetyRecheck(
  db: Executor,
  input: {
    readonly recheckBefore: Date;
    readonly now: Date;
    readonly limit: number;
  },
): Promise<ShortLinkRecheckCandidate[]> {
  return db
    .select({
      linkId: schema.shortLink.id,
      userId: schema.shortLink.userId,
      pageId: schema.shortLink.pageId,
      blockId: schema.shortLink.blockId,
      code: schema.shortLink.code,
      targetUrl: schema.shortLink.targetUrl,
      safetyStatus: schema.shortLink.safetyStatus,
      safetyCheckedAt: schema.shortLink.safetyCheckedAt,
      safetyExpiresAt: schema.shortLink.safetyExpiresAt,
      ownerEmail: schema.user.email,
      pageSlug: schema.pages.slug,
    })
    .from(schema.shortLink)
    .innerJoin(schema.pages, eq(schema.pages.id, schema.shortLink.pageId))
    .innerJoin(schema.user, eq(schema.user.id, schema.shortLink.userId))
    .where(
      and(
        eq(schema.shortLink.status, "active"),
        eq(schema.pages.status, "live"),
        eq(schema.user.banned, false),
        ne(schema.shortLink.safetyStatus, "blocked"),
        or(
          isNull(schema.shortLink.safetyCheckedAt),
          lte(schema.shortLink.safetyCheckedAt, input.recheckBefore),
          isNull(schema.shortLink.safetyExpiresAt),
          lte(schema.shortLink.safetyExpiresAt, input.now),
        ),
      ),
    )
    .orderBy(
      sql`${schema.shortLink.safetyCheckedAt} asc nulls first`,
      asc(schema.shortLink.createdAt),
    )
    .limit(input.limit);
}
