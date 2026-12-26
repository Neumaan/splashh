import {
  and,
  eq,
  inArray,
  isNull,
  lte,
  ne,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { PgTransaction } from "drizzle-orm/pg-core";

import { limits } from "@saas/config/limits";
import type { ShortLinkSourceCategory } from "@saas/config/short-links";
import { AppError } from "@saas/errors";
import { ownedBy } from "./owned-by";
import { verifyOwnedPageExists } from "./safety";
import { schema } from "../schema";

type Db = NodePgDatabase<typeof schema>;
type DbTx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | DbTx;

const FIRST_ATTEMPT = 1;

class ShortLinkAllocationExhaustedError extends AppError {
  constructor() {
    super("CONFLICT", "Short link code allocation exhausted");
  }
}

function isRootDb(executor: Executor): executor is Db {
  return !(executor instanceof PgTransaction);
}

export type ShortLinkStatus =
  (typeof schema.shortLinkStatus.enumValues)[number];
export type LinkSafetyStatus =
  (typeof schema.linkSafetyStatus.enumValues)[number];
export type PageLifecycleStatus =
  (typeof schema.pageLifecycleStatus.enumValues)[number];

/** Everything the redirect path needs, joined from the current page row. */
export interface ShortLinkRedirectRecord {
  readonly id: string;
  readonly userId: string;
  readonly pageId: string;
  readonly blockId: string;
  readonly code: string;
  readonly targetUrl: string;
  readonly status: ShortLinkStatus;
  readonly safetyStatus: LinkSafetyStatus;
  readonly safetyCheckedUrl: string | null;
  readonly safetyCheckedAt: Date | null;
  readonly safetyExpiresAt: Date | null;
  readonly pageStatus: PageLifecycleStatus;
  readonly pagePublishedAt: Date | null;
  /** D105: a banned creator's public surfaces look exactly like a missing one. */
  readonly ownerBanned: boolean;
  /** Active T07.06 operator page suspension also looks missing. */
  readonly pageSuspended: boolean;
}

export interface PublishedShortLinkInput {
  readonly blockId: string;
  readonly targetUrl: string;
  readonly enabled: boolean;
}

export interface SyncPublishedShortLinksInput {
  readonly userId: string;
  readonly pageId: string;
  readonly links: readonly PublishedShortLinkInput[];
  readonly generateCode: () => string;
  readonly now: Date;
  readonly maxAllocationAttempts?: number;
}

export interface SyncedShortLink {
  readonly blockId: string;
  readonly code: string;
  readonly targetUrl: string;
  readonly status: ShortLinkStatus;
}

/** Owner-scoped active short link for one page block (T07.07 QR export). */
export interface OwnedShortLinkForBlock {
  readonly id: string;
  readonly userId: string;
  readonly pageId: string;
  readonly blockId: string;
  readonly code: string;
  readonly targetUrl: string;
  readonly status: ShortLinkStatus;
}

export interface FindOwnedShortLinkForBlockInput {
  readonly userId: string;
  readonly pageId: string;
  readonly blockId: string;
}

export type SyncPublishedShortLinksResult =
  | { readonly ok: true; readonly links: readonly SyncedShortLink[] }
  | {
      readonly ok: false;
      readonly reason: "not_found" | "allocation_exhausted";
    };

const redirectColumns = {
  id: schema.shortLink.id,
  userId: schema.shortLink.userId,
  pageId: schema.shortLink.pageId,
  blockId: schema.shortLink.blockId,
  code: schema.shortLink.code,
  targetUrl: schema.shortLink.targetUrl,
  status: schema.shortLink.status,
  safetyStatus: schema.shortLink.safetyStatus,
  safetyCheckedUrl: schema.shortLink.safetyCheckedUrl,
  safetyCheckedAt: schema.shortLink.safetyCheckedAt,
  safetyExpiresAt: schema.shortLink.safetyExpiresAt,
  pageStatus: schema.pages.status,
  pagePublishedAt: schema.pages.publishedAt,
  ownerBanned: schema.user.banned,
  pageSuspended: sql<boolean>`exists (select 1 from ${schema.pageSuspensions} where ${schema.pageSuspensions.pageId} = ${schema.pages.id} and ${schema.pageSuspensions.liftedAt} is null)`,
};

/**
 * Public resolution lookup by code: the code is the public identifier, so this
 * read is intentionally not owner-scoped. Every returned row carries the
 * current page status and safety evidence; callers never trust a cache alone.
 */
function selectRedirectRecords(db: Executor) {
  return db
    .select(redirectColumns)
    .from(schema.shortLink)
    .innerJoin(schema.pages, eq(schema.pages.id, schema.shortLink.pageId))
    .innerJoin(schema.user, eq(schema.user.id, schema.shortLink.userId));
}

export async function findShortLinkForRedirectByCode(
  db: Executor,
  code: string,
): Promise<ShortLinkRedirectRecord | undefined> {
  const [row] = await selectRedirectRecords(db)
    .where(eq(schema.shortLink.code, code))
    .limit(1);
  return row;
}

/** Identity-cache follow-up: verify the link still exists and matches code. */
export async function findShortLinkForRedirectById(
  db: Executor,
  id: string,
  code: string,
): Promise<ShortLinkRedirectRecord | undefined> {
  const [row] = await selectRedirectRecords(db)
    .where(and(eq(schema.shortLink.id, id), eq(schema.shortLink.code, code)))
    .limit(1);
  return row;
}

/**
 * Owner-scoped lookup of the active short link for a page block (T07.07).
 * Draft-only links have no row until publication syncs live targets; hidden
 * or expired links carry a disabled row and yield no downloadable QR code.
 */
export async function findOwnedShortLinkForBlock(
  db: Executor,
  input: FindOwnedShortLinkForBlockInput,
): Promise<OwnedShortLinkForBlock | undefined> {
  const [row] = await db
    .select({
      id: schema.shortLink.id,
      userId: schema.shortLink.userId,
      pageId: schema.shortLink.pageId,
      blockId: schema.shortLink.blockId,
      code: schema.shortLink.code,
      targetUrl: schema.shortLink.targetUrl,
      status: schema.shortLink.status,
    })
    .from(schema.shortLink)
    .where(
      and(
        eq(schema.shortLink.pageId, input.pageId),
        eq(schema.shortLink.blockId, input.blockId),
        eq(schema.shortLink.status, "active"),
        ownedBy(schema.shortLink, input.userId),
      ),
    )
    .limit(1);
  return row;
}

async function reserveCode(
  tx: DbTx,
  input: {
    readonly generateCode: () => string;
    readonly attempts: number;
    readonly now: Date;
  },
): Promise<string | undefined> {
  for (let attempt = FIRST_ATTEMPT; attempt <= input.attempts; attempt += 1) {
    const candidate = input.generateCode();
    const [reserved] = await tx
      .insert(schema.shortCodeReservations)
      .values({ code: candidate, reservedAt: input.now })
      .onConflictDoNothing()
      .returning({ code: schema.shortCodeReservations.code });
    if (reserved !== undefined) {
      return reserved.code;
    }
  }
  return undefined;
}

function resetSafetyEvidence() {
  return {
    safetyStatus: "unknown" as const,
    safetyCheckedUrl: null,
    safetyCheckedAt: null,
    safetyExpiresAt: null,
  };
}

interface ValidAllowVerdict {
  readonly checkedAt: Date;
  readonly expiresAt: Date;
}

async function loadAllowVerdictsByUrl(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
): Promise<Map<string, ValidAllowVerdict>> {
  const rows = await tx
    .select({
      targetUrl: schema.destinationSafetyVerdicts.targetUrl,
      checkedAt: schema.destinationSafetyVerdicts.checkedAt,
      expiresAt: schema.destinationSafetyVerdicts.expiresAt,
    })
    .from(schema.destinationSafetyVerdicts)
    .where(
      and(
        eq(schema.destinationSafetyVerdicts.pageId, input.pageId),
        ownedBy(schema.destinationSafetyVerdicts, input.userId),
        eq(schema.destinationSafetyVerdicts.status, "allow"),
      ),
    );
  const byUrl = new Map<string, ValidAllowVerdict>();
  for (const row of rows) {
    if (
      row.checkedAt !== null &&
      row.expiresAt !== null &&
      row.expiresAt.getTime() > input.now.getTime()
    ) {
      byUrl.set(row.targetUrl, {
        checkedAt: row.checkedAt,
        expiresAt: row.expiresAt,
      });
    }
  }
  return byUrl;
}

function safetyColumnsForTarget(
  targetUrl: string,
  allowVerdict: ValidAllowVerdict | undefined,
) {
  if (allowVerdict === undefined) {
    return resetSafetyEvidence();
  }
  return {
    safetyStatus: "allow" as const,
    safetyCheckedUrl: targetUrl,
    safetyCheckedAt: allowVerdict.checkedAt,
    safetyExpiresAt: allowVerdict.expiresAt,
  };
}

const syncedColumns = {
  blockId: schema.shortLink.blockId,
  code: schema.shortLink.code,
  targetUrl: schema.shortLink.targetUrl,
  status: schema.shortLink.status,
};

async function createPublishedLink(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly blockId: string;
    readonly targetUrl: string;
    readonly generateCode: () => string;
    readonly attempts: number;
    readonly now: Date;
    readonly allowVerdict: ValidAllowVerdict | undefined;
  },
): Promise<SyncedShortLink> {
  const code = await reserveCode(tx, {
    generateCode: input.generateCode,
    attempts: input.attempts,
    now: input.now,
  });
  if (code === undefined) {
    throw new ShortLinkAllocationExhaustedError();
  }
  const createdRows = await tx
    .insert(schema.shortLink)
    .values({
      userId: input.userId,
      pageId: input.pageId,
      blockId: input.blockId,
      code,
      targetUrl: input.targetUrl,
      status: "active",
      ...safetyColumnsForTarget(input.targetUrl, input.allowVerdict),
      createdAt: input.now,
    })
    .returning(syncedColumns);
  const created = createdRows[0];
  if (created === undefined) {
    throw new AppError("INTERNAL", "Expected inserted short link");
  }
  return created;
}

async function updatePublishedLink(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly existing: typeof schema.shortLink.$inferSelect;
    readonly link: PublishedShortLinkInput;
    readonly allowVerdict: ValidAllowVerdict | undefined;
  },
): Promise<SyncedShortLink | undefined> {
  const { existing, link } = input;
  const changed = existing.targetUrl !== link.targetUrl;
  const adoptUnverifiedAllow =
    !changed &&
    existing.safetyStatus === "unknown" &&
    input.allowVerdict !== undefined;
  const [updated] = await tx
    .update(schema.shortLink)
    .set({
      targetUrl: link.targetUrl,
      status: link.enabled ? "active" : "disabled",
      ...(changed || adoptUnverifiedAllow
        ? safetyColumnsForTarget(link.targetUrl, input.allowVerdict)
        : {}),
    })
    .where(
      and(
        eq(schema.shortLink.id, existing.id),
        ownedBy(schema.shortLink, input.userId),
      ),
    )
    .returning(syncedColumns);
  return updated;
}

async function upsertPublishedLink(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly link: PublishedShortLinkInput;
    readonly existing: typeof schema.shortLink.$inferSelect | undefined;
    readonly generateCode: () => string;
    readonly attempts: number;
    readonly now: Date;
    readonly allowVerdict: ValidAllowVerdict | undefined;
  },
): Promise<SyncedShortLink | undefined> {
  const { link, existing } = input;
  if (existing === undefined) {
    if (!link.enabled) {
      return undefined;
    }
    return createPublishedLink(tx, {
      userId: input.userId,
      pageId: input.pageId,
      blockId: link.blockId,
      targetUrl: link.targetUrl,
      generateCode: input.generateCode,
      attempts: input.attempts,
      now: input.now,
      allowVerdict: input.allowVerdict,
    });
  }
  return updatePublishedLink(tx, {
    userId: input.userId,
    existing,
    link,
    allowVerdict: input.allowVerdict,
  });
}

async function disableAbsentLinks(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly keptBlockIds: ReadonlySet<string>;
  },
): Promise<void> {
  const scope = and(
    eq(schema.shortLink.pageId, input.pageId),
    ownedBy(schema.shortLink, input.userId),
    ne(schema.shortLink.status, "disabled"),
  );
  const where =
    input.keptBlockIds.size === 0
      ? scope
      : and(
          scope,
          notInArray(schema.shortLink.blockId, [...input.keptBlockIds]),
        );
  await tx.update(schema.shortLink).set({ status: "disabled" }).where(where);
}

/**
 * Publish-time target sync seam (T07.03; called by T07.02/T08.09 when a
 * publication activates). Draft edits never call this helper. Existing links
 * keep their code, a changed exact destination resets safety evidence, an
 * unchanged destination keeps it, an absent or disabled link is disabled, and
 * a re-enabled link reuses its original row/code. New codes are reserved and
 * collision-retried in the same transaction as the link insert.
 */
async function syncInExecutor(
  tx: DbTx,
  input: SyncPublishedShortLinksInput,
): Promise<SyncPublishedShortLinksResult> {
  const attempts =
    input.maxAllocationAttempts ?? limits.shortLinks.maxAllocationAttempts;
  if (!(await verifyOwnedPageExists(tx, input.userId, input.pageId))) {
    return { ok: false, reason: "not_found" };
  }

  const existingRows = await tx
    .select()
    .from(schema.shortLink)
    .where(
      and(
        eq(schema.shortLink.pageId, input.pageId),
        ownedBy(schema.shortLink, input.userId),
      ),
    );
  const byBlock = new Map(
    existingRows.map((row) => [row.blockId, row] as const),
  );
  const allowVerdicts = await loadAllowVerdictsByUrl(tx, {
    userId: input.userId,
    pageId: input.pageId,
    now: input.now,
  });
  const synced: SyncedShortLink[] = [];
  const kept = new Set<string>();
  for (const link of input.links) {
    kept.add(link.blockId);
    const result = await upsertPublishedLink(tx, {
      userId: input.userId,
      pageId: input.pageId,
      link,
      existing: byBlock.get(link.blockId),
      generateCode: input.generateCode,
      attempts,
      now: input.now,
      allowVerdict: allowVerdicts.get(link.targetUrl),
    });
    if (result !== undefined) {
      synced.push(result);
    }
  }
  await disableAbsentLinks(tx, {
    userId: input.userId,
    pageId: input.pageId,
    keptBlockIds: kept,
  });
  return { ok: true, links: synced };
}

/**
 * Publish-time target sync seam. Pass a caller transaction to keep the page
 * update and link sync atomic; a root database opens its own transaction.
 * Exhausting code allocation throws inside a caller transaction so the whole
 * publication rolls back, while a root call reports the reason to its caller.
 */
export async function syncPublishedShortLinks(
  executor: Executor,
  input: SyncPublishedShortLinksInput,
): Promise<SyncPublishedShortLinksResult> {
  if (!isRootDb(executor)) {
    return syncInExecutor(executor, input);
  }
  try {
    return await executor.transaction((tx) => syncInExecutor(tx, input));
  } catch (error) {
    if (error instanceof ShortLinkAllocationExhaustedError) {
      return { ok: false, reason: "allocation_exhausted" };
    }
    throw error;
  }
}

export interface RecordSafetyVerdictInput {
  readonly linkId: string;
  readonly verdict: "allow" | "blocked";
  readonly checkedUrl: string;
  readonly checkedAt: Date;
  /**
   * Set only by an authorized, audited T07.05 appeal resolution after a fresh
   * passing exact-destination check. The evidence guards still reject a late
   * decision against a newer flag or an edited destination.
   */
  readonly clearBlock?: boolean;
}

const MILLISECONDS_PER_HOUR = 3_600_000;

function allowVerdictExpiry(checkedAt: Date): Date {
  return new Date(
    checkedAt.getTime() +
      limits.shortLinks.safetyAllowVerdictHours * MILLISECONDS_PER_HOUR,
  );
}

function acceptableEvidence(input: RecordSafetyVerdictInput) {
  return [
    eq(schema.shortLink.id, input.linkId),
    eq(schema.shortLink.targetUrl, input.checkedUrl),
    or(
      isNull(schema.shortLink.safetyCheckedAt),
      lte(schema.shortLink.safetyCheckedAt, input.checkedAt),
    ),
  ];
}

export async function recordShortLinkSafetyVerdict(
  db: Executor,
  input: RecordSafetyVerdictInput,
): Promise<boolean> {
  if (input.verdict === "blocked") {
    const updated = await db
      .update(schema.shortLink)
      .set({
        safetyStatus: "blocked",
        safetyCheckedUrl: input.checkedUrl,
        safetyCheckedAt: input.checkedAt,
        safetyExpiresAt: null,
      })
      .where(and(...acceptableEvidence(input)))
      .returning({ id: schema.shortLink.id });
    return updated.length > 0;
  }
  const conditions = acceptableEvidence(input);
  if (input.clearBlock !== true) {
    conditions.push(ne(schema.shortLink.safetyStatus, "blocked"));
  }
  const updated = await db
    .update(schema.shortLink)
    .set({
      safetyStatus: "allow",
      safetyCheckedUrl: input.checkedUrl,
      safetyCheckedAt: input.checkedAt,
      safetyExpiresAt: allowVerdictExpiry(input.checkedAt),
    })
    .where(and(...conditions))
    .returning({ id: schema.shortLink.id });
  return updated.length > 0;
}

export interface ClickCountInput {
  readonly linkId: string;
  readonly period: Date;
  readonly source: ShortLinkSourceCategory;
  readonly count: number;
}

export interface AppliedClickCounts {
  readonly entries: number;
  readonly clicks: number;
}

interface NormalizedClickCount {
  readonly linkId: string;
  readonly period: Date;
  readonly source: ShortLinkSourceCategory;
  readonly count: number;
}

function aggregateClickCounts(
  entries: readonly ClickCountInput[],
): NormalizedClickCount[] {
  const merged = new Map<string, NormalizedClickCount>();
  for (const entry of entries) {
    if (
      !Number.isInteger(entry.count) ||
      entry.count <= 0 ||
      Number.isNaN(entry.period.getTime())
    ) {
      continue;
    }
    const key = `${entry.linkId}|${entry.period.toISOString()}|${entry.source}`;
    const existing = merged.get(key);
    merged.set(key, {
      linkId: entry.linkId,
      period: entry.period,
      source: entry.source,
      count: (existing?.count ?? 0) + entry.count,
    });
  }
  return [...merged.values()];
}

/**
 * Adds drained Upstash click totals to PostgreSQL, filtering out links that
 * were hard-deleted before the flush and merging duplicate buckets so one
 * upsert statement never touches a row twice.
 */
export async function addClickCounts(
  db: Executor,
  entries: readonly ClickCountInput[],
): Promise<AppliedClickCounts> {
  const normalized = aggregateClickCounts(entries);
  if (normalized.length === 0) {
    return { entries: 0, clicks: 0 };
  }
  const ids = [...new Set(normalized.map((entry) => entry.linkId))];
  const existing = await db
    .select({ id: schema.shortLink.id })
    .from(schema.shortLink)
    .where(inArray(schema.shortLink.id, ids));
  const existingIds = new Set(existing.map((row) => row.id));
  const applicable = normalized.filter((entry) =>
    existingIds.has(entry.linkId),
  );
  if (applicable.length === 0) {
    return { entries: 0, clicks: 0 };
  }
  await db
    .insert(schema.clickCount)
    .values(applicable)
    .onConflictDoUpdate({
      target: [
        schema.clickCount.linkId,
        schema.clickCount.period,
        schema.clickCount.source,
      ],
      set: {
        count: sql`${schema.clickCount.count} + excluded.count`,
      },
    });
  const clicks = applicable.reduce((sum, entry) => sum + entry.count, 0);
  return { entries: applicable.length, clicks };
}
