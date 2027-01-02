import { limits } from "@saas/config/limits";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { ownedBy } from "./owned-by";
import { schema } from "../schema";

type Db = NodePgDatabase<typeof schema>;
type DbReader = Pick<Db, "select" | "selectDistinct">;
type DbTransaction = Parameters<Parameters<Db["transaction"]>[0]>[0];

const MS_PER_HOUR = 3_600_000;

function escapeLike(value: string): string {
  return value.replace(/([\\%_])/gu, "\\$1");
}

export type MediaAssetRecord = typeof schema.mediaAssets.$inferSelect;
export type MediaVariantRecord = typeof schema.mediaAssetVariants.$inferSelect;
export type MediaHoldRecord = typeof schema.mediaHolds.$inferSelect;
export type MediaPlacementRecord = typeof schema.mediaPlacements.$inferSelect;

export type MediaAssetStatus = MediaAssetRecord["status"];
export type MediaHoldScopeKind = MediaHoldRecord["scopeKind"];
export type MediaHoldReleaseMode = MediaHoldRecord["releaseMode"];
export type MediaReferenceKind = MediaPlacementRecord["kind"];

export interface MediaUsageRecord {
  readonly usedBytes: number;
  readonly budgetBytes: number;
  readonly assetCount: number;
  readonly assetCeiling: number;
}

export interface MediaAssetUsageRecord {
  readonly draftCount: number;
  readonly liveCount: number;
  readonly holdCount: number;
}

export interface MediaAssetWithUsage {
  readonly asset: MediaAssetRecord;
  readonly usage: MediaAssetUsageRecord;
}

export interface MediaAssetDetailRecord extends MediaAssetWithUsage {
  readonly placements: readonly MediaPlacementRecord[];
  readonly holds: readonly MediaHoldRecord[];
  readonly variants: readonly MediaVariantRecord[];
}

export interface MediaListRecord {
  readonly assets: readonly MediaAssetWithUsage[];
  readonly nextCursor: string | null;
  readonly usage: MediaUsageRecord;
}

export interface MediaVariantInput {
  readonly width: number;
  readonly height: number;
  readonly byteLength: number;
  readonly format: string;
  readonly storageKey: string;
}

export interface MediaStorageKeys {
  readonly uploadKey: string;
  readonly originalKey: string | null;
  /** The retained sanitized WOFF2 deliverable of a font asset (T08.03). */
  readonly sanitizedKey: string | null;
  readonly variantKeys: readonly string[];
}

/** Requested bytes reserved before any upload access is handed out. */
export function mediaBudgetBytes(): number {
  return (
    limits.media.storageBudgetMib *
    limits.budgets.kibBytes *
    limits.budgets.kibBytes
  );
}

/**
 * Aggregate quota in one owner-scoped read: every retained asset row counts
 * toward the ceiling, and its original plus every retained variant byte counts
 * toward the 500 MiB allowance (D238). Byte sums use `::int` because the
 * 500 MiB allowance fits comfortably inside a signed 32-bit integer.
 */
export async function getOwnedMediaUsage(
  db: DbReader,
  userId: string,
): Promise<MediaUsageRecord> {
  const assetRows = await db
    .select({
      count: sql<number>`count(*)::int`,
      bytes: sql<number>`coalesce(sum(${schema.mediaAssets.byteLength}), 0)::int`,
    })
    .from(schema.mediaAssets)
    .where(ownedBy(schema.mediaAssets, userId));
  const variantRows = await db
    .select({
      bytes: sql<number>`coalesce(sum(${schema.mediaAssetVariants.byteLength}), 0)::int`,
    })
    .from(schema.mediaAssetVariants)
    .where(ownedBy(schema.mediaAssetVariants, userId));
  const usedBytes = (assetRows[0]?.bytes ?? 0) + (variantRows[0]?.bytes ?? 0);
  return {
    usedBytes,
    budgetBytes: mediaBudgetBytes(),
    assetCount: assetRows[0]?.count ?? 0,
    assetCeiling: limits.media.assetCeiling,
  };
}

async function readAssetUsage(
  db: DbReader,
  userId: string,
  assetId: string,
): Promise<MediaAssetUsageRecord> {
  const [placementCounts] = await db
    .select({
      draftCount: sql<number>`count(*) filter (where ${schema.mediaPlacements.kind} = 'draft')::int`,
      liveCount: sql<number>`count(*) filter (where ${schema.mediaPlacements.kind} = 'live')::int`,
    })
    .from(schema.mediaPlacements)
    .where(
      and(
        eq(schema.mediaPlacements.assetId, assetId),
        ownedBy(schema.mediaPlacements, userId),
      ),
    );
  const [holdCounts] = await db
    .select({ holdCount: sql<number>`count(*)::int` })
    .from(schema.mediaHolds)
    .where(
      and(
        eq(schema.mediaHolds.assetId, assetId),
        isNull(schema.mediaHolds.releasedAt),
        ownedBy(schema.mediaHolds, userId),
      ),
    );
  return {
    draftCount: placementCounts?.draftCount ?? 0,
    liveCount: placementCounts?.liveCount ?? 0,
    holdCount: holdCounts?.holdCount ?? 0,
  };
}

function normalizeFilename(filename: string): string {
  const trimmed = filename.trim();
  if (trimmed.length === 0 || trimmed.length > limits.media.filenameMaxChars) {
    return "image";
  }
  return trimmed;
}

async function lockOwner(tx: DbTransaction, userId: string): Promise<void> {
  await tx
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.id, userId))
    .for("update");
}

async function lockOwnedAsset(
  tx: DbTransaction,
  userId: string,
  assetId: string,
): Promise<MediaAssetRecord | undefined> {
  return tx
    .select()
    .from(schema.mediaAssets)
    .where(
      and(
        eq(schema.mediaAssets.id, assetId),
        ownedBy(schema.mediaAssets, userId),
      ),
    )
    .for("update")
    .limit(1)
    .then((rows) => rows[0]);
}

export type ReserveMediaUploadOutcome =
  | {
      readonly ok: true;
      readonly asset: MediaAssetRecord;
    }
  | { readonly ok: false; readonly reason: "quota_exceeded" | "asset_ceiling" };

/**
 * Reserves bytes and count for one upload (D238) inside a transaction that
 * locks the owner's user row, so two concurrent initialisations cannot both
 * pass the same remaining allowance.
 */
export function reserveOwnedMediaUpload(
  db: Db,
  input: {
    readonly userId: string;
    readonly filename: string;
    readonly kind?: "image" | "avatar" | "font" | undefined;
    readonly contentType: string;
    readonly byteLength: number;
    /** T08.03: a font reservation records the creator's licence acknowledgement. */
    readonly licenceAcknowledgedAt?: Date | undefined;
    /** Derives the private staging key once Postgres assigns the asset id. */
    readonly uploadKeyFor: (assetId: string) => string;
    readonly now: Date;
  },
): Promise<ReserveMediaUploadOutcome> {
  return db.transaction(async (tx) => {
    await lockOwner(tx, input.userId);
    const usage = await getOwnedMediaUsage(tx, input.userId);
    if (usage.assetCount >= usage.assetCeiling) {
      return { ok: false, reason: "asset_ceiling" as const };
    }
    if (usage.usedBytes + input.byteLength > usage.budgetBytes) {
      return { ok: false, reason: "quota_exceeded" as const };
    }
    const [inserted] = await tx
      .insert(schema.mediaAssets)
      .values({
        userId: input.userId,
        filename: normalizeFilename(input.filename),
        kind: input.kind ?? "image",
        status: "processing",
        contentType: input.contentType,
        byteLength: input.byteLength,
        ...(input.licenceAcknowledgedAt === undefined
          ? {}
          : { licenceAcknowledgedAt: input.licenceAcknowledgedAt }),
        uploadKey: "",
        createdAt: input.now,
        updatedAt: input.now,
      })
      .returning({ id: schema.mediaAssets.id });
    if (inserted === undefined) {
      return { ok: false, reason: "quota_exceeded" as const };
    }
    const [asset] = await tx
      .update(schema.mediaAssets)
      .set({ uploadKey: input.uploadKeyFor(inserted.id), updatedAt: input.now })
      .where(
        and(
          eq(schema.mediaAssets.id, inserted.id),
          ownedBy(schema.mediaAssets, input.userId),
        ),
      )
      .returning();
    if (asset === undefined) {
      throw new Error("Reserved media asset could not be initialized");
    }
    return { ok: true as const, asset };
  });
}

export function findOwnedMediaAsset(
  db: DbReader,
  input: { readonly assetId: string; readonly userId: string },
): Promise<MediaAssetRecord | undefined> {
  return db
    .select()
    .from(schema.mediaAssets)
    .where(
      and(
        eq(schema.mediaAssets.id, input.assetId),
        ownedBy(schema.mediaAssets, input.userId),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
}

export type ConfirmMediaAssetOutcome =
  | { readonly ok: true; readonly asset: MediaAssetRecord }
  | {
      readonly ok: false;
      readonly reason: "not_found" | "not_processing" | "quota_exceeded";
    };

/**
 * One confirmed asset. Image/avatar confirmations carry their retained
 * original plus config-width WebP variants; a font confirmation (T08.03)
 * carries only the sanitized rebuilt WOFF2 as its deliverable — the
 * original upload is discarded, so nothing but the validated rebuild is
 * ever stored or served.
 */
interface ConfirmMediaAssetInput {
  readonly assetId: string;
  readonly userId: string;
  readonly contentType: string;
  readonly byteLength: number;
  readonly width: number | null;
  readonly height: number | null;
  readonly suggestedAlt: string;
  readonly originalKey: string | null;
  readonly variants: readonly MediaVariantInput[];
  readonly sanitizedKey: string | null;
  readonly sanitizedByteLength: number | null;
  readonly now: Date;
}

async function insertAssetVariants(
  tx: DbTransaction,
  input: ConfirmMediaAssetInput,
): Promise<void> {
  if (input.variants.length === 0) {
    return;
  }
  await tx.insert(schema.mediaAssetVariants).values(
    input.variants.map((variant) => ({
      assetId: input.assetId,
      userId: input.userId,
      width: variant.width,
      height: variant.height,
      byteLength: variant.byteLength,
      format: variant.format,
      storageKey: variant.storageKey,
      createdAt: input.now,
    })),
  );
}

async function markAssetReady(
  tx: DbTransaction,
  input: ConfirmMediaAssetInput,
): Promise<MediaAssetRecord | undefined> {
  const [updated] = await tx
    .update(schema.mediaAssets)
    .set({
      status: "ready",
      contentType: input.contentType,
      byteLength: input.byteLength,
      width: input.width,
      height: input.height,
      suggestedAlt: input.suggestedAlt.slice(0, limits.content.imageAlt),
      originalKey: input.originalKey,
      sanitizedKey: input.sanitizedKey,
      sanitizedByteLength: input.sanitizedByteLength,
      confirmedAt: input.now,
      readyAt: input.now,
      failureReason: null,
      updatedAt: input.now,
    })
    .where(
      and(
        eq(schema.mediaAssets.id, input.assetId),
        ownedBy(schema.mediaAssets, input.userId),
      ),
    )
    .returning();
  return updated;
}

async function confirmMediaAssetInTx(
  tx: DbTransaction,
  input: ConfirmMediaAssetInput,
): Promise<ConfirmMediaAssetOutcome> {
  const existing = await lockOwnedAsset(tx, input.userId, input.assetId);
  if (existing === undefined) {
    return { ok: false, reason: "not_found" };
  }
  if (existing.status !== "processing") {
    return { ok: false, reason: "not_processing" };
  }
  if (existing.deletionClaimedAt !== null) {
    // A deletion claim won the row lock first; never transition a claimed
    // asset to ready or insert variants for a row cleanup is removing.
    return { ok: false, reason: "not_processing" };
  }
  const usage = await getOwnedMediaUsage(tx, input.userId);
  const variantBytes = input.variants.reduce(
    (total, variant) => total + variant.byteLength,
    0,
  );
  const nextUsedBytes =
    usage.usedBytes - existing.byteLength + input.byteLength + variantBytes;
  if (nextUsedBytes > usage.budgetBytes) {
    return { ok: false, reason: "quota_exceeded" };
  }
  const updated = await markAssetReady(tx, input);
  if (updated === undefined) {
    return { ok: false, reason: "not_found" };
  }
  await insertAssetVariants(tx, input);
  return { ok: true, asset: updated };
}

/**
 * Confirms a verified object: updates metadata and inserts variants atomically.
 * The resulting original plus every retained variant must fit inside the
 * owner's 500 MiB allowance (D238), so the check runs under the owner lock in
 * the same transaction that transitions the row from `processing` to `ready`.
 */
export function confirmOwnedMediaAsset(
  db: Db,
  input: {
    readonly assetId: string;
    readonly userId: string;
    readonly contentType: string;
    readonly byteLength: number;
    readonly width: number | null;
    readonly height: number | null;
    readonly suggestedAlt: string;
    readonly originalKey: string | null;
    readonly variants: readonly MediaVariantInput[];
    readonly sanitizedKey?: string | null;
    readonly sanitizedByteLength?: number | null;
    readonly now: Date;
  },
): Promise<ConfirmMediaAssetOutcome> {
  const sanitizedKey = input.sanitizedKey ?? null;
  const sanitizedByteLength =
    sanitizedKey === null ? null : (input.sanitizedByteLength ?? null);
  return confirmOwnedMediaAssetWithSanitized(db, {
    ...input,
    sanitizedKey,
    sanitizedByteLength,
  });
}

function confirmOwnedMediaAssetWithSanitized(
  db: Db,
  input: ConfirmMediaAssetInput,
): Promise<ConfirmMediaAssetOutcome> {
  return db.transaction(async (tx) => {
    await lockOwner(tx, input.userId);
    return confirmMediaAssetInTx(tx, input);
  });
}

export function failOwnedMediaAsset(
  db: Db,
  input: {
    readonly assetId: string;
    readonly userId: string;
    readonly reason: string;
    readonly now: Date;
  },
): Promise<MediaAssetRecord | undefined> {
  return db
    .update(schema.mediaAssets)
    .set({
      status: "failed",
      failureReason: input.reason.slice(0, limits.media.failureReasonMaxChars),
      updatedAt: input.now,
    })
    .where(
      and(
        eq(schema.mediaAssets.id, input.assetId),
        eq(schema.mediaAssets.status, "processing"),
        ownedBy(schema.mediaAssets, input.userId),
      ),
    )
    .returning()
    .then((rows) => rows[0]);
}

interface MediaListCursor {
  readonly createdAt: string;
  readonly id: string;
}

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(
    JSON.stringify({ createdAt: createdAt.toISOString(), id }),
    "utf8",
  ).toString("base64url");
}

function decodeCursor(cursor: string): MediaListCursor | undefined {
  try {
    const value: unknown = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf8"),
    );
    if (typeof value !== "object" || value === null) {
      return undefined;
    }
    const { createdAt, id } = value as {
      readonly createdAt?: unknown;
      readonly id?: unknown;
    };
    if (
      typeof createdAt !== "string" ||
      typeof id !== "string" ||
      Number.isNaN(new Date(createdAt).getTime())
    ) {
      return undefined;
    }
    return { createdAt, id };
  } catch {
    return undefined;
  }
}

function buildMediaListConditions(
  input: {
    readonly userId: string;
    readonly search?: string | undefined;
    readonly filter?: "all" | "images" | "unused" | "fonts" | undefined;
  },
  cursor: MediaListCursor | undefined,
): SQL[] {
  const search = input.search?.trim() ?? "";
  const conditions: SQL[] = [ownedBy(schema.mediaAssets, input.userId)];
  if (search.length > 0) {
    conditions.push(
      ilike(schema.mediaAssets.filename, `%${escapeLike(search)}%`),
    );
  }
  if (input.filter === "images") {
    conditions.push(inArray(schema.mediaAssets.kind, ["image", "avatar"]));
  }
  if (input.filter === "fonts") {
    conditions.push(eq(schema.mediaAssets.kind, "font"));
  }
  if (input.filter === "unused") {
    conditions.push(
      sql`not exists (select 1 from ${schema.mediaPlacements} where ${schema.mediaPlacements.assetId} = ${schema.mediaAssets.id} and ${ownedBy(schema.mediaPlacements, input.userId)})`,
      sql`not exists (select 1 from ${schema.mediaHolds} where ${schema.mediaHolds.assetId} = ${schema.mediaAssets.id} and ${schema.mediaHolds.releasedAt} is null and ${ownedBy(schema.mediaHolds, input.userId)})`,
    );
  }
  if (cursor !== undefined) {
    const createdAt = new Date(cursor.createdAt);
    conditions.push(
      or(
        lt(schema.mediaAssets.createdAt, createdAt),
        and(
          eq(schema.mediaAssets.createdAt, createdAt),
          lt(schema.mediaAssets.id, cursor.id),
        ),
      ) ?? sql`true`,
    );
  }
  return conditions;
}

async function readAssetsWithUsage(
  db: DbReader,
  userId: string,
  page: readonly MediaAssetRecord[],
): Promise<MediaAssetWithUsage[]> {
  const assets: MediaAssetWithUsage[] = [];
  for (const asset of page) {
    assets.push({
      asset,
      usage: await readAssetUsage(db, userId, asset.id),
    });
  }
  return assets;
}

/**
 * Owner-scoped library list (D234/D238): recent-upload ordering
 * (`created_at desc, id desc`), search on filename up to 100 characters,
 * filters, and 24-item cursor batches that reset on term/filter changes.
 */
export async function listOwnedMediaAssets(
  db: Db,
  input: {
    readonly userId: string;
    readonly search?: string | undefined;
    readonly filter?: "all" | "images" | "unused" | "fonts" | undefined;
    readonly cursor?: string | undefined;
  },
): Promise<
  | { readonly ok: true; readonly result: MediaListRecord }
  | { readonly ok: false; readonly reason: "invalid_cursor" }
> {
  let cursor: MediaListCursor | undefined;
  if (input.cursor !== undefined && input.cursor.length > 0) {
    cursor = decodeCursor(input.cursor);
    if (cursor === undefined) {
      return { ok: false, reason: "invalid_cursor" };
    }
  }
  const conditions = buildMediaListConditions(input, cursor);
  const rows = await db
    .select()
    .from(schema.mediaAssets)
    .where(and(...conditions))
    .orderBy(desc(schema.mediaAssets.createdAt), desc(schema.mediaAssets.id))
    .limit(limits.media.listBatchSize + 1);
  const hasMore = rows.length > limits.media.listBatchSize;
  const page = hasMore ? rows.slice(0, limits.media.listBatchSize) : rows;
  const assets = await readAssetsWithUsage(db, input.userId, page);
  const last = page.at(-1);
  return {
    ok: true,
    result: {
      assets,
      nextCursor:
        hasMore && last !== undefined
          ? encodeCursor(last.createdAt, last.id)
          : null,
      usage: await getOwnedMediaUsage(db, input.userId),
    },
  };
}

export async function getOwnedMediaAssetDetail(
  db: Db,
  input: { readonly assetId: string; readonly userId: string },
): Promise<MediaAssetDetailRecord | undefined> {
  const asset = await findOwnedMediaAsset(db, input);
  if (asset === undefined) {
    return undefined;
  }
  const [placements, holds, variants, usage] = await Promise.all([
    db
      .select()
      .from(schema.mediaPlacements)
      .where(
        and(
          eq(schema.mediaPlacements.assetId, asset.id),
          ownedBy(schema.mediaPlacements, input.userId),
        ),
      )
      .orderBy(asc(schema.mediaPlacements.createdAt)),
    db
      .select()
      .from(schema.mediaHolds)
      .where(
        and(
          eq(schema.mediaHolds.assetId, asset.id),
          isNull(schema.mediaHolds.releasedAt),
          ownedBy(schema.mediaHolds, input.userId),
        ),
      )
      .orderBy(asc(schema.mediaHolds.acquiredAt)),
    db
      .select()
      .from(schema.mediaAssetVariants)
      .where(
        and(
          eq(schema.mediaAssetVariants.assetId, asset.id),
          ownedBy(schema.mediaAssetVariants, input.userId),
        ),
      )
      .orderBy(asc(schema.mediaAssetVariants.width)),
    readAssetUsage(db, input.userId, asset.id),
  ]);
  return { asset, placements, holds, variants, usage };
}

export type AcquireMediaHoldOutcome =
  | { readonly ok: true; readonly hold: MediaHoldRecord }
  | {
      readonly ok: false;
      readonly reason:
        "not_found" | "deletion_claimed" | "not_ready" | "page_not_found";
    };

function findActiveHold(
  tx: DbTransaction,
  input: {
    readonly userId: string;
    readonly assetId: string;
    readonly scopeKind: MediaHoldScopeKind;
    readonly scopeId: string;
  },
): Promise<MediaHoldRecord | undefined> {
  return tx
    .select()
    .from(schema.mediaHolds)
    .where(
      and(
        eq(schema.mediaHolds.assetId, input.assetId),
        eq(schema.mediaHolds.scopeKind, input.scopeKind),
        eq(schema.mediaHolds.scopeId, input.scopeId),
        isNull(schema.mediaHolds.releasedAt),
        ownedBy(schema.mediaHolds, input.userId),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
}

async function ownedPageExists(
  tx: DbTransaction,
  input: { readonly userId: string; readonly pageId: string },
): Promise<boolean> {
  const page = await tx
    .select({ id: schema.pages.id })
    .from(schema.pages)
    .where(
      and(
        eq(schema.pages.id, input.pageId),
        ownedBy(schema.pages, input.userId),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  return page !== undefined;
}

/**
 * Acquires a durable hold inside a transaction holding the asset row lock.
 * Deletion claims take the same lock, so one always wins cleanly (D239).
 */
export function acquireOwnedMediaHold(
  db: Db,
  input: {
    readonly userId: string;
    readonly assetId: string;
    readonly scopeKind: MediaHoldScopeKind;
    readonly scopeId: string;
    readonly pageId?: string | undefined;
    readonly now: Date;
  },
): Promise<AcquireMediaHoldOutcome> {
  const pageId =
    input.pageId ?? (input.scopeKind === "page" ? input.scopeId : undefined);
  return db.transaction(async (tx) => {
    const asset = await lockOwnedAsset(tx, input.userId, input.assetId);
    if (asset === undefined) {
      return { ok: false, reason: "not_found" };
    }
    if (asset.status !== "ready") {
      return { ok: false, reason: "not_ready" };
    }
    if (asset.deletionClaimedAt !== null) {
      return { ok: false, reason: "deletion_claimed" };
    }
    if (
      pageId !== undefined &&
      !(await ownedPageExists(tx, { userId: input.userId, pageId }))
    ) {
      return { ok: false, reason: "page_not_found" };
    }
    const existing = await findActiveHold(tx, input);
    if (existing !== undefined) {
      return { ok: true, hold: existing };
    }
    const [hold] = await tx
      .insert(schema.mediaHolds)
      .values({
        userId: input.userId,
        assetId: input.assetId,
        scopeKind: input.scopeKind,
        scopeId: input.scopeId,
        pageId: pageId ?? null,
        acquiredAt: input.now,
      })
      .returning();
    if (hold === undefined) {
      return { ok: false, reason: "not_found" };
    }
    return { ok: true, hold };
  });
}

export type ReleaseMediaHoldOutcome =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason: "not_found" | "confirmation_mismatch";
    };

/**
 * Releases a hold only through an explicit reconciled/discarded mode (D239).
 * Discarded holds require the caller to echo the asset filename (explicit
 * abandonment); no inactivity timeout is applied.
 */
export function releaseOwnedMediaHold(
  db: Db,
  input: {
    readonly userId: string;
    readonly holdId: string;
    readonly mode: "reconciled" | "discarded";
    readonly confirmFilename?: string | undefined;
    readonly now: Date;
  },
): Promise<ReleaseMediaHoldOutcome> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        holdId: schema.mediaHolds.id,
        filename: schema.mediaAssets.filename,
      })
      .from(schema.mediaHolds)
      .innerJoin(
        schema.mediaAssets,
        eq(schema.mediaHolds.assetId, schema.mediaAssets.id),
      )
      .where(
        and(
          eq(schema.mediaHolds.id, input.holdId),
          isNull(schema.mediaHolds.releasedAt),
          ownedBy(schema.mediaHolds, input.userId),
          ownedBy(schema.mediaAssets, input.userId),
        ),
      )
      .limit(1);
    if (row === undefined) {
      return { ok: false, reason: "not_found" };
    }
    if (input.mode === "discarded" && input.confirmFilename !== row.filename) {
      return { ok: false, reason: "confirmation_mismatch" };
    }
    const [updated] = await tx
      .update(schema.mediaHolds)
      .set({ releasedAt: input.now, releaseMode: input.mode })
      .where(
        and(
          eq(schema.mediaHolds.id, input.holdId),
          isNull(schema.mediaHolds.releasedAt),
          ownedBy(schema.mediaHolds, input.userId),
        ),
      )
      .returning({ id: schema.mediaHolds.id });
    return updated === undefined
      ? { ok: false, reason: "not_found" }
      : { ok: true };
  });
}

export type ClaimMediaDeletionOutcome =
  | {
      readonly ok: true;
      readonly asset: MediaAssetRecord;
      readonly variants: readonly MediaVariantRecord[];
    }
  | {
      readonly ok: false;
      readonly reason: "not_found" | "referenced" | "held" | "already_claimed";
    };

/**
 * Claims deletion under the asset row lock after confirming no draft/live
 * placement and no active hold remains (D239). Holds and references always
 * block; unconfirmed or unused assets can be claimed.
 */
export function claimOwnedMediaDeletion(
  db: Db,
  input: {
    readonly userId: string;
    readonly assetId: string;
    readonly now: Date;
  },
): Promise<ClaimMediaDeletionOutcome> {
  return db.transaction(async (tx) => {
    const asset = await lockOwnedAsset(tx, input.userId, input.assetId);
    if (asset === undefined) {
      return { ok: false, reason: "not_found" };
    }
    if (asset.deletionClaimedAt !== null) {
      return { ok: false, reason: "already_claimed" };
    }
    const usage = await readAssetUsage(tx, input.userId, asset.id);
    if (usage.holdCount > 0) {
      return { ok: false, reason: "held" };
    }
    if (usage.draftCount + usage.liveCount > 0) {
      return { ok: false, reason: "referenced" };
    }
    // T08.01: a private theme snapshot reference blocks deletion too.
    const [themeReferenceCount] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.themeAssetReferences)
      .where(
        and(
          eq(schema.themeAssetReferences.assetId, asset.id),
          ownedBy(schema.themeAssetReferences, input.userId),
        ),
      );
    if ((themeReferenceCount?.count ?? 0) > 0) {
      return { ok: false, reason: "referenced" };
    }
    const variants = await tx
      .select()
      .from(schema.mediaAssetVariants)
      .where(
        and(
          eq(schema.mediaAssetVariants.assetId, asset.id),
          ownedBy(schema.mediaAssetVariants, input.userId),
        ),
      );
    const [claimed] = await tx
      .update(schema.mediaAssets)
      .set({ deletionClaimedAt: input.now, updatedAt: input.now })
      .where(
        and(
          eq(schema.mediaAssets.id, asset.id),
          ownedBy(schema.mediaAssets, input.userId),
        ),
      )
      .returning();
    if (claimed === undefined) {
      return { ok: false, reason: "not_found" };
    }
    return { ok: true, asset: claimed, variants };
  });
}

export async function releaseOwnedMediaDeletionClaim(
  db: Db,
  input: {
    readonly userId: string;
    readonly assetId: string;
    readonly now: Date;
  },
): Promise<void> {
  await db
    .update(schema.mediaAssets)
    .set({ deletionClaimedAt: null, updatedAt: input.now })
    .where(
      and(
        eq(schema.mediaAssets.id, input.assetId),
        ownedBy(schema.mediaAssets, input.userId),
      ),
    );
}

/** Removes the row only after every stored object was deleted and claimed. */
export async function finalizeOwnedMediaDeletion(
  db: Db,
  input: { readonly userId: string; readonly assetId: string },
): Promise<boolean> {
  const [removed] = await db
    .delete(schema.mediaAssets)
    .where(
      and(
        eq(schema.mediaAssets.id, input.assetId),
        isNotNull(schema.mediaAssets.deletionClaimedAt),
        ownedBy(schema.mediaAssets, input.userId),
      ),
    )
    .returning({ id: schema.mediaAssets.id });
  return removed !== undefined;
}

export type ReplaceMediaPlacementsOutcome =
  | {
      readonly ok: true;
      readonly replaced: number;
      readonly asset: MediaAssetRecord;
    }
  | {
      readonly ok: false;
      readonly reason:
        | "asset_not_ready"
        | "deletion_claimed"
        | "not_found"
        | "placements_unmatched";
    };

async function updateSelectedDraftPlacements(
  tx: DbTransaction,
  input: {
    readonly userId: string;
    readonly fromAssetId: string;
    readonly toAssetId: string;
    readonly placements: readonly {
      readonly pageId: string;
      readonly blockId: string;
    }[];
    readonly now: Date;
  },
): Promise<void> {
  for (const placement of input.placements) {
    const [updated] = await tx
      .update(schema.mediaPlacements)
      .set({ assetId: input.toAssetId, updatedAt: input.now })
      .where(
        and(
          eq(schema.mediaPlacements.pageId, placement.pageId),
          eq(schema.mediaPlacements.blockId, placement.blockId),
          eq(schema.mediaPlacements.kind, "draft"),
          eq(schema.mediaPlacements.assetId, input.fromAssetId),
          ownedBy(schema.mediaPlacements, input.userId),
        ),
      )
      .returning({ id: schema.mediaPlacements.id });
    if (updated === undefined) {
      throw new ReplacePlacementsAbort();
    }
  }
}

function dedupePlacements(
  placements: readonly {
    readonly pageId: string;
    readonly blockId: string;
  }[],
): readonly {
  readonly pageId: string;
  readonly blockId: string;
}[] {
  return [
    ...new Map(
      placements.map((placement) => [
        `${placement.pageId}:${placement.blockId}`,
        placement,
      ]),
    ).values(),
  ];
}

/**
 * Explicitly replaces only the selected draft placements (D238) with a new
 * immutable, ready asset. Live placements and other draft blocks are untouched.
 * The target asset row lock serializes replacement with deletion claims.
 */
async function executeReplacePlacements(
  tx: DbTransaction,
  input: {
    readonly userId: string;
    readonly fromAssetId: string;
    readonly toAssetId: string;
    readonly uniquePlacements: readonly {
      readonly pageId: string;
      readonly blockId: string;
    }[];
    readonly now: Date;
    readonly onBeforeCommit?: (() => Promise<void>) | undefined;
  },
): Promise<ReplaceMediaPlacementsOutcome> {
  const target = await lockOwnedAsset(tx, input.userId, input.toAssetId);
  if (target === undefined) {
    return { ok: false, reason: "not_found" } as const;
  }
  if (target.status !== "ready") {
    return { ok: false, reason: "asset_not_ready" } as const;
  }
  if (target.deletionClaimedAt !== null) {
    return { ok: false, reason: "deletion_claimed" } as const;
  }
  const source = await tx
    .select({ id: schema.mediaAssets.id })
    .from(schema.mediaAssets)
    .where(
      and(
        eq(schema.mediaAssets.id, input.fromAssetId),
        ownedBy(schema.mediaAssets, input.userId),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (source === undefined) {
    return { ok: false, reason: "not_found" } as const;
  }
  await updateSelectedDraftPlacements(tx, {
    ...input,
    placements: input.uniquePlacements,
  });
  // Allow the API layer to rewrite conditional R2 backups after DB validation
  // passes; any R2 failure rolls back the DB update.
  if (input.onBeforeCommit !== undefined) {
    await input.onBeforeCommit();
  }
  return {
    ok: true,
    replaced: input.uniquePlacements.length,
    asset: target,
  } as const;
}

export function replaceOwnedMediaPlacements(
  db: Db,
  input: {
    readonly userId: string;
    readonly fromAssetId: string;
    readonly toAssetId: string;
    readonly placements: readonly {
      readonly pageId: string;
      readonly blockId: string;
    }[];
    readonly now: Date;
    readonly onBeforeCommit?: (() => Promise<void>) | undefined;
  },
): Promise<ReplaceMediaPlacementsOutcome> {
  const uniquePlacements = dedupePlacements(input.placements);
  return db
    .transaction((tx) =>
      executeReplacePlacements(tx, { ...input, uniquePlacements }),
    )
    .catch((error: unknown) => {
      if (error instanceof ReplacePlacementsAbort) {
        return { ok: false, reason: "placements_unmatched" } as const;
      }
      throw error;
    });
}

class ReplacePlacementsAbort extends Error {}

export type AttachDraftPlacementOutcome =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason:
        "not_found" | "not_ready" | "deletion_claimed" | "page_not_found";
    };

/**
 * Records one draft placement for publish readiness/preview seams. The asset
 * row lock serializes attachment with deletion claims, so an attachment can
 * never succeed after a deletion has been claimed (Spec 6 §6.2).
 */
export function upsertDraftMediaPlacement(
  db: Db,
  input: {
    readonly userId: string;
    readonly assetId: string;
    readonly pageId: string;
    readonly blockId: string;
    readonly now: Date;
  },
): Promise<AttachDraftPlacementOutcome> {
  return db.transaction(async (tx) => {
    const asset = await lockOwnedAsset(tx, input.userId, input.assetId);
    if (asset === undefined) {
      return { ok: false, reason: "not_found" };
    }
    if (asset.deletionClaimedAt !== null) {
      return { ok: false, reason: "deletion_claimed" };
    }
    if (asset.status !== "ready") {
      return { ok: false, reason: "not_ready" };
    }
    if (
      !(await ownedPageExists(tx, {
        userId: input.userId,
        pageId: input.pageId,
      }))
    ) {
      return { ok: false, reason: "page_not_found" };
    }
    await tx
      .insert(schema.mediaPlacements)
      .values({
        userId: input.userId,
        assetId: input.assetId,
        pageId: input.pageId,
        blockId: input.blockId,
        kind: "draft",
        createdAt: input.now,
        updatedAt: input.now,
      })
      .onConflictDoUpdate({
        target: [
          schema.mediaPlacements.pageId,
          schema.mediaPlacements.blockId,
          schema.mediaPlacements.kind,
        ],
        set: { assetId: input.assetId, updatedAt: input.now },
      });
    return { ok: true };
  });
}

export interface MediaPlacementReference {
  readonly assetId: string;
  readonly blockId: string;
}

async function upsertPromotedPlacement(
  tx: DbTransaction,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
  placement: MediaPlacementReference,
): Promise<void> {
  await tx
    .insert(schema.mediaPlacements)
    .values({
      userId: input.userId,
      assetId: placement.assetId,
      pageId: input.pageId,
      blockId: placement.blockId,
      kind: "live",
      createdAt: input.now,
      updatedAt: input.now,
    })
    .onConflictDoUpdate({
      target: [
        schema.mediaPlacements.pageId,
        schema.mediaPlacements.blockId,
        schema.mediaPlacements.kind,
      ],
      set: { assetId: placement.assetId, updatedAt: input.now },
    });
}

/**
 * Transaction-bound promotion used by publication activation so live media
 * authorization changes atomically with the published revision (T07.02). When
 * the immutable revision's image placements are supplied they are authoritative,
 * so concurrent draft edits cannot change what goes live.
 */
export async function promotePageMediaPlacementsInTransaction(
  tx: DbTransaction,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
    readonly placements?: readonly MediaPlacementReference[] | undefined;
  },
): Promise<number> {
  const placements =
    input.placements ??
    (await tx
      .select({
        assetId: schema.mediaPlacements.assetId,
        blockId: schema.mediaPlacements.blockId,
      })
      .from(schema.mediaPlacements)
      .where(
        and(
          eq(schema.mediaPlacements.pageId, input.pageId),
          eq(schema.mediaPlacements.kind, "draft"),
          ownedBy(schema.mediaPlacements, input.userId),
        ),
      ));
  const blockIds = placements.map((placement) => placement.blockId);
  if (blockIds.length === 0) {
    await tx
      .delete(schema.mediaPlacements)
      .where(
        and(
          eq(schema.mediaPlacements.pageId, input.pageId),
          eq(schema.mediaPlacements.kind, "live"),
          ownedBy(schema.mediaPlacements, input.userId),
        ),
      );
    return 0;
  }
  await tx
    .delete(schema.mediaPlacements)
    .where(
      and(
        eq(schema.mediaPlacements.pageId, input.pageId),
        eq(schema.mediaPlacements.kind, "live"),
        ownedBy(schema.mediaPlacements, input.userId),
        notInArray(schema.mediaPlacements.blockId, blockIds),
      ),
    );
  for (const placement of placements) {
    await upsertPromotedPlacement(tx, input, placement);
  }
  return placements.length;
}

/**
 * Synchronizes a page's live placements to its current draft placements when
 * it publishes (Spec 7/8 seam). Live rows for blocks no longer carrying an
 * image are removed, so their last live reference can be purged; every draft
 * placement is promoted atomically.
 */
export function promotePageMediaPlacements(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
): Promise<number> {
  return db.transaction((tx) =>
    promotePageMediaPlacementsInTransaction(tx, input),
  );
}

/**
 * Asset IDs whose last live reference will disappear when this page promotes
 * its draft placements: currently live on this page, absent from the resulting
 * live set, and not live on another page. Used to purge media caches before
 * the reference is removed so a retry can always repeat the purge.
 */
export async function findPagePromotionLostMediaAssetIds(
  db: DbReader,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly placements?: readonly MediaPlacementReference[] | undefined;
  },
): Promise<readonly string[]> {
  const drafts =
    input.placements === undefined
      ? await db
          .selectDistinct({ assetId: schema.mediaPlacements.assetId })
          .from(schema.mediaPlacements)
          .where(
            and(
              eq(schema.mediaPlacements.pageId, input.pageId),
              eq(schema.mediaPlacements.kind, "draft"),
              ownedBy(schema.mediaPlacements, input.userId),
            ),
          )
      : input.placements.map((placement) => ({ assetId: placement.assetId }));
  const live = await db
    .selectDistinct({ assetId: schema.mediaPlacements.assetId })
    .from(schema.mediaPlacements)
    .where(
      and(
        eq(schema.mediaPlacements.pageId, input.pageId),
        eq(schema.mediaPlacements.kind, "live"),
        ownedBy(schema.mediaPlacements, input.userId),
      ),
    );
  const nextAssets = new Set(drafts.map((row) => row.assetId));
  const candidates = live
    .map((row) => row.assetId)
    .filter((assetId) => !nextAssets.has(assetId));
  if (candidates.length === 0) {
    return [];
  }
  const otherPages = await db
    .select({
      assetId: schema.mediaPlacements.assetId,
      pageId: schema.mediaPlacements.pageId,
    })
    .from(schema.mediaPlacements)
    .where(
      and(
        eq(schema.mediaPlacements.kind, "live"),
        inArray(schema.mediaPlacements.assetId, candidates),
        ownedBy(schema.mediaPlacements, input.userId),
      ),
    );
  const stillLiveElsewhere = new Set(
    otherPages
      .filter((row) => row.pageId !== input.pageId)
      .map((row) => row.assetId),
  );
  return candidates.filter((assetId) => !stillLiveElsewhere.has(assetId));
}

/**
 * Page deletion ends recovery for that page (D239), so every active hold
 * scoped to the page — whether page-scoped or the page's working copy — is
 * released explicitly as discarded.
 */
export async function releasePageMediaHolds(
  db: Pick<Db, "update">,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
): Promise<number> {
  const released = await db
    .update(schema.mediaHolds)
    .set({ releasedAt: input.now, releaseMode: "discarded" })
    .where(
      and(
        or(
          eq(schema.mediaHolds.pageId, input.pageId),
          eq(schema.mediaHolds.scopeId, input.pageId),
        ),
        isNull(schema.mediaHolds.releasedAt),
        ownedBy(schema.mediaHolds, input.userId),
      ),
    )
    .returning({ id: schema.mediaHolds.id });
  return released.length;
}

/** Every asset with a live placement owned by one creator (purge seam). */
export async function listOwnerLiveMediaAssetIds(
  db: Db,
  userId: string,
): Promise<readonly string[]> {
  const rows = await db
    .selectDistinct({ assetId: schema.mediaPlacements.assetId })
    .from(schema.mediaPlacements)
    .where(
      and(
        eq(schema.mediaPlacements.kind, "live"),
        ownedBy(schema.mediaPlacements, userId),
      ),
    );
  return rows.map((row) => row.assetId);
}

/** Asset IDs with a live placement on one owned page (purge seam). */
export async function listPageLiveMediaAssetIds(
  db: Db,
  input: { readonly userId: string; readonly pageId: string },
): Promise<readonly string[]> {
  const rows = await db
    .selectDistinct({ assetId: schema.mediaPlacements.assetId })
    .from(schema.mediaPlacements)
    .where(
      and(
        eq(schema.mediaPlacements.pageId, input.pageId),
        eq(schema.mediaPlacements.kind, "live"),
        ownedBy(schema.mediaPlacements, input.userId),
      ),
    );
  return rows.map((row) => row.assetId);
}

/** Removes live placements for a page and reports whether any live ref remains. */
export async function clearPageLiveMediaPlacements(
  db: Db,
  input: { readonly userId: string; readonly pageId: string },
): Promise<void> {
  await db
    .delete(schema.mediaPlacements)
    .where(
      and(
        eq(schema.mediaPlacements.pageId, input.pageId),
        eq(schema.mediaPlacements.kind, "live"),
        ownedBy(schema.mediaPlacements, input.userId),
      ),
    );
}

export async function hasLiveMediaReference(
  db: DbReader,
  input: { readonly assetId: string; readonly userId: string },
): Promise<boolean> {
  const row = await db
    .select({ id: schema.mediaPlacements.id })
    .from(schema.mediaPlacements)
    .where(
      and(
        eq(schema.mediaPlacements.assetId, input.assetId),
        eq(schema.mediaPlacements.kind, "live"),
        ownedBy(schema.mediaPlacements, input.userId),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  return row !== undefined;
}

/** Live media authorization seam: ready asset with a live placement only. */
export async function findLiveMediaAsset(
  db: Db,
  input: { readonly assetId: string; readonly userId: string },
): Promise<MediaAssetRecord | undefined> {
  const asset = await findOwnedMediaAsset(db, input);
  if (asset === undefined || asset.status !== "ready") {
    return undefined;
  }
  return (await hasLiveMediaReference(db, input)) ? asset : undefined;
}

/** Unconfirmed uploads older than the 24h window are claimed for cleanup. */
export function cleanupExpiredUnconfirmedMedia(
  db: Db,
  input: { readonly now: Date },
): Promise<readonly MediaAssetRecord[]> {
  const cutoff = new Date(
    input.now.getTime() - limits.media.unconfirmedCleanupHours * MS_PER_HOUR,
  );
  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(schema.mediaAssets)
      .where(
        and(
          isNull(schema.mediaAssets.confirmedAt),
          lt(schema.mediaAssets.createdAt, cutoff),
          gt(schema.mediaAssets.byteLength, 0),
          // Fresh claims belong to an in-flight purge; only stale claims
          // (crashed after claiming) are re-claimed on a later run.
          or(
            isNull(schema.mediaAssets.deletionClaimedAt),
            lt(schema.mediaAssets.deletionClaimedAt, cutoff),
          ),
        ),
      )
      .for("update", { skipLocked: true });
    for (const row of rows) {
      await tx
        .update(schema.mediaAssets)
        .set({ deletionClaimedAt: input.now, updatedAt: input.now })
        .where(
          and(
            eq(schema.mediaAssets.id, row.id),
            ownedBy(schema.mediaAssets, row.userId),
          ),
        );
    }
    return rows;
  });
}

async function listAssetVariantKeys(
  db: DbReader,
  userId: string,
  assetId: string,
): Promise<readonly string[]> {
  const variants = await db
    .select({ storageKey: schema.mediaAssetVariants.storageKey })
    .from(schema.mediaAssetVariants)
    .where(
      and(
        eq(schema.mediaAssetVariants.assetId, assetId),
        ownedBy(schema.mediaAssetVariants, userId),
      ),
    );
  return variants.map((variant) => variant.storageKey);
}

/** Every stored key for one owned asset, for cleanup of unconfirmed uploads. */
export async function listMediaAssetStorageKeys(
  db: Db,
  input: { readonly userId: string; readonly assetId: string },
): Promise<MediaStorageKeys | undefined> {
  const asset = await findOwnedMediaAsset(db, input);
  if (asset === undefined) {
    return undefined;
  }
  return {
    uploadKey: asset.uploadKey,
    originalKey: asset.originalKey,
    sanitizedKey: asset.sanitizedKey,
    variantKeys: await listAssetVariantKeys(db, input.userId, asset.id),
  };
}

/** Every stored key an owner still holds, for account-deletion purge (D239). */
export async function listOwnerMediaStorageKeys(
  db: Db,
  userId: string,
): Promise<readonly MediaStorageKeys[]> {
  const assets = await db
    .select()
    .from(schema.mediaAssets)
    .where(ownedBy(schema.mediaAssets, userId));
  const result: MediaStorageKeys[] = [];
  for (const asset of assets) {
    result.push({
      uploadKey: asset.uploadKey,
      originalKey: asset.originalKey,
      sanitizedKey: asset.sanitizedKey,
      variantKeys: await listAssetVariantKeys(db, userId, asset.id),
    });
  }
  return result;
}
