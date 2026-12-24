import { limits } from "@saas/config/limits";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  max,
  sql,
} from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { ownedBy } from "./owned-by";
import {
  promotePageMediaPlacementsInTransaction,
  type MediaPlacementReference,
} from "./media";
import { schema } from "../schema";

type Db = NodePgDatabase<typeof schema>;
type DbTx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type PagePublicationStatus =
  (typeof schema.pagePublicationStatus.enumValues)[number];
export type PagePublicationStepKind =
  (typeof schema.pagePublicationStepKind.enumValues)[number];
export type PagePublicationStepStatus =
  (typeof schema.pagePublicationStepStatus.enumValues)[number];

export const REQUIRED_PUBLICATION_STEPS = [
  "short_links",
  "origin_activation",
  "cache_purge",
] as const satisfies readonly PagePublicationStepKind[];
export const ASYNC_PUBLICATION_STEPS = [
  "share_image",
  "sitemap",
] as const satisfies readonly PagePublicationStepKind[];

const STEP_REQUIRED: Readonly<Record<PagePublicationStepKind, boolean>> = {
  short_links: true,
  origin_activation: true,
  cache_purge: true,
  share_image: false,
  sitemap: false,
};

const MS_PER_SECOND = 1000;
const BUDGET_MS = limits.publish.automaticBudgetSeconds * MS_PER_SECOND;

export interface PagePublicationStepRecord {
  readonly id: string;
  readonly publicationId: string;
  readonly kind: PagePublicationStepKind;
  readonly required: boolean;
  readonly status: PagePublicationStepStatus;
  readonly attempts: number;
  readonly lastError: string | null;
  readonly startedAt: Date | null;
  readonly completedAt: Date | null;
  readonly updatedAt: Date;
}

export interface PagePublicationOperationRecord {
  readonly id: string;
  readonly pageId: string;
  readonly userId: string;
  readonly revisionId: string;
  readonly revisionNumber: number;
  readonly status: PagePublicationStatus;
  readonly attemptStartedAt: Date | null;
  readonly attemptDeadlineAt: Date | null;
  readonly lastAttemptAt: Date | null;
  readonly completedAt: Date | null;
  readonly failureReason: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface PagePublicationRevisionRecord {
  readonly id: string;
  readonly revisionNumber: number;
  readonly contentHash: string;
  readonly document: unknown;
  readonly createdAt: Date;
}

export interface PagePublicationPageRecord {
  readonly id: string;
  readonly slug: string;
  readonly title: string | null;
  readonly status: "unpublished" | "live";
  readonly publishedVersionId: string | null;
  readonly publishedAt: Date | null;
}

export interface PagePublicationSnapshot {
  readonly publication: PagePublicationOperationRecord;
  readonly revision: PagePublicationRevisionRecord;
  readonly page: PagePublicationPageRecord;
  readonly steps: readonly PagePublicationStepRecord[];
}

export type SubmitOwnedPagePublicationResult =
  | { readonly ok: false; readonly reason: "not_found" }
  | {
      readonly ok: true;
      readonly outcome: "noop";
      readonly pageId: string;
      readonly publicationId: string | null;
    }
  | {
      readonly ok: true;
      readonly outcome: "created";
      readonly pageId: string;
      readonly publicationId: string;
      readonly revisionId: string;
      readonly status: "publishing" | "queued";
      readonly queuedBehind: string | null;
    };

export interface SubmitOwnedPagePublicationInput {
  readonly userId: string;
  readonly pageId: string;
  readonly document: unknown;
  readonly contentHash: string;
  readonly now: Date;
}

function budgetDeadline(now: Date): Date {
  return new Date(now.getTime() + BUDGET_MS);
}

function truncateError(error: string): string {
  return error.slice(0, limits.ops.errorMaxChars);
}

interface OwnedPublicationKey {
  readonly userId: string;
  readonly pageId: string;
  readonly publicationId: string;
}

interface OwnedStepKey extends OwnedPublicationKey {
  readonly kind: PagePublicationStepKind;
}

interface PublicationStepInput extends OwnedStepKey {
  readonly now: Date;
}

interface PublicationAsyncStepInput extends OwnedPublicationKey {
  readonly kind: "share_image" | "sitemap";
  readonly now: Date;
}

function ownedPublicationWhere(input: OwnedPublicationKey) {
  return and(
    eq(schema.pagePublications.id, input.publicationId),
    eq(schema.pagePublications.pageId, input.pageId),
    ownedBy(schema.pagePublications, input.userId),
  );
}

function ownedPublishingPublicationWhere(input: OwnedPublicationKey) {
  return and(
    ownedPublicationWhere(input),
    eq(schema.pagePublications.status, "publishing"),
  );
}

function ownedStepWhere(input: OwnedStepKey) {
  return and(
    eq(schema.pagePublicationSteps.publicationId, input.publicationId),
    eq(schema.pagePublicationSteps.pageId, input.pageId),
    eq(schema.pagePublicationSteps.kind, input.kind),
    ownedBy(schema.pagePublicationSteps, input.userId),
  );
}

async function lockOwnedPublicationStatus(
  tx: DbTx,
  input: OwnedPublicationKey,
): Promise<boolean> {
  const [publication] = await tx
    .select({ status: schema.pagePublications.status })
    .from(schema.pagePublications)
    .where(ownedPublicationWhere(input))
    .for("update")
    .limit(1);
  return publication?.status === "publishing";
}

async function completeStepRow(
  tx: DbTx,
  input: OwnedStepKey,
  now: Date,
): Promise<boolean> {
  const [updated] = await tx
    .update(schema.pagePublicationSteps)
    .set({
      status: "completed",
      completedAt: now,
      lastError: null,
      updatedAt: now,
    })
    .where(ownedStepWhere(input))
    .returning({ id: schema.pagePublicationSteps.id });
  return updated !== undefined;
}

async function failStepRow(
  tx: DbTx,
  input: OwnedStepKey,
  error: string,
  now: Date,
  excludeCompleted: boolean,
): Promise<boolean> {
  const where = excludeCompleted
    ? and(
        ownedStepWhere(input),
        sql`${schema.pagePublicationSteps.status} <> 'completed'`,
      )
    : ownedStepWhere(input);
  const [updated] = await tx
    .update(schema.pagePublicationSteps)
    .set({
      status: "failed",
      lastError: truncateError(error),
      updatedAt: now,
    })
    .where(where)
    .returning({ id: schema.pagePublicationSteps.id });
  return updated !== undefined;
}

async function lockOwnedPage(
  tx: DbTx,
  userId: string,
  pageId: string,
): Promise<PagePublicationPageRecord | undefined> {
  const [page] = await tx
    .select({
      id: schema.pages.id,
      slug: schema.pages.slug,
      title: schema.pages.title,
      status: schema.pages.status,
      publishedVersionId: schema.pages.publishedVersionId,
      publishedAt: schema.pages.publishedAt,
    })
    .from(schema.pages)
    .where(and(eq(schema.pages.id, pageId), ownedBy(schema.pages, userId)))
    .for("update")
    .limit(1);
  return page;
}

async function selectPublicationSteps(
  tx: DbTx,
  input: { readonly publicationId: string; readonly userId: string },
): Promise<readonly PagePublicationStepRecord[]> {
  const rows = await tx
    .select({
      id: schema.pagePublicationSteps.id,
      publicationId: schema.pagePublicationSteps.publicationId,
      kind: schema.pagePublicationSteps.kind,
      required: schema.pagePublicationSteps.required,
      status: schema.pagePublicationSteps.status,
      attempts: schema.pagePublicationSteps.attempts,
      lastError: schema.pagePublicationSteps.lastError,
      startedAt: schema.pagePublicationSteps.startedAt,
      completedAt: schema.pagePublicationSteps.completedAt,
      updatedAt: schema.pagePublicationSteps.updatedAt,
    })
    .from(schema.pagePublicationSteps)
    .where(
      and(
        eq(schema.pagePublicationSteps.publicationId, input.publicationId),
        ownedBy(schema.pagePublicationSteps, input.userId),
      ),
    )
    .orderBy(asc(schema.pagePublicationSteps.kind));
  return rows;
}

const publicationSnapshotSelection = {
  publication: {
    id: schema.pagePublications.id,
    pageId: schema.pagePublications.pageId,
    userId: schema.pagePublications.userId,
    revisionId: schema.pagePublications.revisionId,
    revisionNumber: schema.pagePublications.revisionNumber,
    status: schema.pagePublications.status,
    attemptStartedAt: schema.pagePublications.attemptStartedAt,
    attemptDeadlineAt: schema.pagePublications.attemptDeadlineAt,
    lastAttemptAt: schema.pagePublications.lastAttemptAt,
    completedAt: schema.pagePublications.completedAt,
    failureReason: schema.pagePublications.failureReason,
    createdAt: schema.pagePublications.createdAt,
    updatedAt: schema.pagePublications.updatedAt,
  },
  revision: {
    id: schema.pageRevisions.id,
    revisionNumber: schema.pageRevisions.revisionNumber,
    contentHash: schema.pageRevisions.contentHash,
    document: schema.pageRevisions.document,
    createdAt: schema.pageRevisions.createdAt,
  },
  page: {
    id: schema.pages.id,
    slug: schema.pages.slug,
    title: schema.pages.title,
    status: schema.pages.status,
    publishedVersionId: schema.pages.publishedVersionId,
    publishedAt: schema.pages.publishedAt,
  },
};

interface OwnedSnapshotRow {
  readonly publication: PagePublicationOperationRecord;
  readonly revision: PagePublicationRevisionRecord;
  readonly page: PagePublicationPageRecord;
}

async function selectOwnedSnapshotRow(
  tx: DbTx,
  input: { readonly userId: string; readonly where: ReturnType<typeof and> },
): Promise<OwnedSnapshotRow | undefined> {
  const [row] = await tx
    .select(publicationSnapshotSelection)
    .from(schema.pagePublications)
    .innerJoin(
      schema.pageRevisions,
      and(
        eq(schema.pagePublications.revisionId, schema.pageRevisions.id),
        ownedBy(schema.pageRevisions, input.userId),
      ),
    )
    .innerJoin(
      schema.pages,
      and(
        eq(schema.pagePublications.pageId, schema.pages.id),
        ownedBy(schema.pages, input.userId),
      ),
    )
    .where(input.where)
    .limit(1);
  return row;
}

async function loadOwnedSnapshot(
  tx: DbTx,
  input: { readonly userId: string; readonly where: ReturnType<typeof and> },
): Promise<PagePublicationSnapshot | undefined> {
  const row = await selectOwnedSnapshotRow(tx, input);
  if (row === undefined) {
    return undefined;
  }
  const steps = await selectPublicationSteps(tx, {
    publicationId: row.publication.id,
    userId: input.userId,
  });
  return { ...row, steps };
}

interface RevisionWriteInput {
  readonly userId: string;
  readonly pageId: string;
  readonly document: unknown;
  readonly contentHash: string;
  readonly now: Date;
}

async function nextRevisionNumber(
  tx: DbTx,
  userId: string,
  pageId: string,
): Promise<number> {
  const [currentMax] = await tx
    .select({ revisionNumber: max(schema.pageRevisions.revisionNumber) })
    .from(schema.pageRevisions)
    .where(
      and(
        eq(schema.pageRevisions.pageId, pageId),
        ownedBy(schema.pageRevisions, userId),
      ),
    );
  return (currentMax?.revisionNumber ?? 0) + 1;
}

async function insertRevision(
  tx: DbTx,
  input: RevisionWriteInput,
  revisionNumber: number,
): Promise<string> {
  const [revision] = await tx
    .insert(schema.pageRevisions)
    .values({
      pageId: input.pageId,
      userId: input.userId,
      revisionNumber,
      document: input.document,
      contentHash: input.contentHash,
      createdAt: input.now,
    })
    .returning({ id: schema.pageRevisions.id });
  if (revision === undefined) {
    throw new Error("Expected page revision insert to return id");
  }
  return revision.id;
}

async function findActivePublicationId(
  tx: DbTx,
  userId: string,
  pageId: string,
): Promise<string | undefined> {
  const [activeWork] = await tx
    .select({ id: schema.pagePublications.id })
    .from(schema.pagePublications)
    .where(
      and(
        eq(schema.pagePublications.pageId, pageId),
        ownedBy(schema.pagePublications, userId),
        inArray(schema.pagePublications.status, ["queued", "publishing"]),
      ),
    )
    .orderBy(asc(schema.pagePublications.revisionNumber))
    .limit(1);
  return activeWork?.id;
}

async function supersedeNonTerminalPublications(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
    readonly beforeRevisionNumber?: number | undefined;
  },
): Promise<void> {
  const before =
    input.beforeRevisionNumber === undefined
      ? undefined
      : sql`${schema.pagePublications.revisionNumber} < ${input.beforeRevisionNumber}`;
  await tx
    .update(schema.pagePublications)
    .set({ status: "superseded", updatedAt: input.now })
    .where(
      and(
        eq(schema.pagePublications.pageId, input.pageId),
        ownedBy(schema.pagePublications, input.userId),
        before,
        sql`${schema.pagePublications.status} not in ('published', 'superseded')`,
      ),
    );
}

async function findNoopPublication(
  tx: DbTx,
  input: RevisionWriteInput,
  page: PagePublicationPageRecord,
): Promise<{
  readonly matched: boolean;
  readonly publicationId: string | null;
}> {
  if (page.status !== "live" || page.publishedVersionId === null) {
    return { matched: false, publicationId: null };
  }
  const [active] = await tx
    .select({
      contentHash: schema.pageRevisions.contentHash,
      publicationId: schema.pagePublications.id,
    })
    .from(schema.pageRevisions)
    .leftJoin(
      schema.pagePublications,
      and(
        eq(schema.pagePublications.revisionId, schema.pageRevisions.id),
        eq(schema.pagePublications.status, "published"),
        ownedBy(schema.pagePublications, input.userId),
      ),
    )
    .where(
      and(
        eq(schema.pageRevisions.id, page.publishedVersionId),
        eq(schema.pageRevisions.pageId, page.id),
        ownedBy(schema.pageRevisions, input.userId),
      ),
    )
    .limit(1);
  if (active?.contentHash !== input.contentHash) {
    return { matched: false, publicationId: null };
  }
  return { matched: true, publicationId: active.publicationId };
}

async function insertPublicationWithSteps(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly revisionId: string;
    readonly revisionNumber: number;
    readonly now: Date;
    readonly queued: boolean;
  },
): Promise<string> {
  const [publication] = await tx
    .insert(schema.pagePublications)
    .values({
      pageId: input.pageId,
      userId: input.userId,
      revisionId: input.revisionId,
      revisionNumber: input.revisionNumber,
      status: input.queued ? "queued" : "publishing",
      attemptStartedAt: input.queued ? null : input.now,
      attemptDeadlineAt: input.queued ? null : budgetDeadline(input.now),
      lastAttemptAt: input.queued ? null : input.now,
      updatedAt: input.now,
    })
    .returning({ id: schema.pagePublications.id });
  if (publication === undefined) {
    throw new Error("Expected page publication insert to return id");
  }
  const stepKinds: readonly PagePublicationStepKind[] = [
    ...REQUIRED_PUBLICATION_STEPS,
    ...ASYNC_PUBLICATION_STEPS,
  ];
  await tx.insert(schema.pagePublicationSteps).values(
    stepKinds.map((kind) => ({
      publicationId: publication.id,
      pageId: input.pageId,
      userId: input.userId,
      kind,
      required: STEP_REQUIRED[kind],
      status: "pending" as const,
      attempts: 0,
      createdAt: input.now,
      updatedAt: input.now,
    })),
  );
  return publication.id;
}

/**
 * Serializes a new immutable revision and publication operation in submission
 * order under the page row lock (T07.02). An unchanged republish against the
 * live revision is a true no-op: no revision, operation, step or purge is
 * written. A submission behind queued/publishing work waits as `queued`.
 */
export function submitOwnedPagePublication(
  db: Db,
  input: SubmitOwnedPagePublicationInput,
): Promise<SubmitOwnedPagePublicationResult> {
  return db.transaction(async (tx) => {
    const page = await lockOwnedPage(tx, input.userId, input.pageId);
    if (page === undefined) {
      return { ok: false, reason: "not_found" } as const;
    }
    const noop = await findNoopPublication(tx, input, page);
    if (noop.matched) {
      return {
        ok: true,
        outcome: "noop",
        pageId: page.id,
        publicationId: noop.publicationId,
      } as const;
    }
    const revisionNumber = await nextRevisionNumber(tx, input.userId, page.id);
    const revisionId = await insertRevision(
      tx,
      { ...input, pageId: page.id },
      revisionNumber,
    );
    const activeWorkId = await findActivePublicationId(
      tx,
      input.userId,
      page.id,
    );
    const queued = activeWorkId !== undefined;
    if (!queued) {
      await supersedeNonTerminalPublications(tx, {
        userId: input.userId,
        pageId: page.id,
        now: input.now,
      });
    }
    const publicationId = await insertPublicationWithSteps(tx, {
      userId: input.userId,
      pageId: page.id,
      revisionId,
      revisionNumber,
      now: input.now,
      queued,
    });
    return {
      ok: true,
      outcome: "created",
      pageId: page.id,
      publicationId,
      revisionId,
      status: queued ? ("queued" as const) : ("publishing" as const),
      queuedBehind: activeWorkId ?? null,
    } as const;
  });
}

/** Owner-scoped snapshot read by publication id. */
export async function findOwnedPublicationSnapshot(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
  },
): Promise<PagePublicationSnapshot | undefined> {
  return db.transaction((tx) =>
    loadOwnedSnapshot(tx, {
      userId: input.userId,
      where: and(
        eq(schema.pagePublications.id, input.publicationId),
        eq(schema.pagePublications.pageId, input.pageId),
        ownedBy(schema.pagePublications, input.userId),
        ownedBy(schema.pages, input.userId),
      ),
    }),
  );
}

/**
 * Current operation snapshot for the dashboard: the publishing attempt first,
 * then the earliest queued revision, then the most recent terminal state.
 */
export async function findCurrentOwnedPublicationSnapshot(
  db: Db,
  input: { readonly userId: string; readonly pageId: string },
): Promise<PagePublicationSnapshot | undefined> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        id: schema.pagePublications.id,
      })
      .from(schema.pagePublications)
      .innerJoin(
        schema.pages,
        eq(schema.pagePublications.pageId, schema.pages.id),
      )
      .where(
        and(
          eq(schema.pagePublications.pageId, input.pageId),
          ownedBy(schema.pagePublications, input.userId),
          ownedBy(schema.pages, input.userId),
        ),
      )
      .orderBy(
        sql`case ${schema.pagePublications.status}
          when 'publishing' then 0
          when 'queued' then 1
          when 'failed' then 2
          when 'published' then 3
          else 4 end`,
        desc(schema.pagePublications.revisionNumber),
      )
      .limit(1);
    if (row === undefined) {
      return undefined;
    }
    return loadOwnedSnapshot(tx, {
      userId: input.userId,
      where: and(
        eq(schema.pagePublications.id, row.id),
        eq(schema.pagePublications.pageId, input.pageId),
        ownedBy(schema.pagePublications, input.userId),
        ownedBy(schema.pages, input.userId),
      ),
    });
  });
}

export interface AdvancePublicationQueueResult {
  readonly ok: boolean;
  readonly reason?: "not_found";
  readonly expiredPublicationId?: string;
  readonly startedPublicationId?: string;
  readonly publishingPublicationId?: string;
}

interface PublicationQueueRow {
  readonly id: string;
  readonly revisionId: string;
  readonly revisionNumber: number;
  readonly status: PagePublicationStatus;
  readonly attemptDeadlineAt?: Date | null;
}

async function selectPublicationQueueRows(
  tx: DbTx,
  userId: string,
  pageId: string,
): Promise<readonly PublicationQueueRow[]> {
  return tx
    .select({
      id: schema.pagePublications.id,
      revisionId: schema.pagePublications.revisionId,
      revisionNumber: schema.pagePublications.revisionNumber,
      status: schema.pagePublications.status,
      attemptDeadlineAt: schema.pagePublications.attemptDeadlineAt,
    })
    .from(schema.pagePublications)
    .where(
      and(
        eq(schema.pagePublications.pageId, pageId),
        ownedBy(schema.pagePublications, userId),
      ),
    )
    .orderBy(asc(schema.pagePublications.revisionNumber));
}

async function startPublicationAttempt(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
    readonly expectedStatus: "queued" | "failed";
    readonly now: Date;
  },
): Promise<string | undefined> {
  const [started] = await tx
    .update(schema.pagePublications)
    .set({
      status: "publishing",
      attemptStartedAt: input.now,
      attemptDeadlineAt: budgetDeadline(input.now),
      lastAttemptAt: input.now,
      failureReason: null,
      updatedAt: input.now,
    })
    .where(
      and(
        eq(schema.pagePublications.id, input.publicationId),
        eq(schema.pagePublications.pageId, input.pageId),
        eq(schema.pagePublications.status, input.expectedStatus),
        ownedBy(schema.pagePublications, input.userId),
      ),
    )
    .returning({ id: schema.pagePublications.id });
  return started?.id;
}

async function promoteQueuedPublication(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
    readonly revisionNumber: number;
    readonly now: Date;
  },
): Promise<void> {
  await supersedeNonTerminalPublications(tx, {
    userId: input.userId,
    pageId: input.pageId,
    now: input.now,
    beforeRevisionNumber: input.revisionNumber,
  });
  await startPublicationAttempt(tx, {
    userId: input.userId,
    pageId: input.pageId,
    publicationId: input.publicationId,
    expectedStatus: "queued",
    now: input.now,
  });
}

async function expirePublishingRow(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly publicationId: string;
    readonly now: Date;
  },
): Promise<void> {
  await tx
    .update(schema.pagePublications)
    .set({
      status: "failed",
      failureReason: "automatic_budget_exhausted",
      updatedAt: input.now,
    })
    .where(
      and(
        eq(schema.pagePublications.id, input.publicationId),
        eq(schema.pagePublications.status, "publishing"),
        ownedBy(schema.pagePublications, input.userId),
      ),
    );
}

/**
 * Expires the publishing attempt once its 60-second automatic budget is spent
 * and starts the next queued revision in submission order. Starting a newer
 * revision fences every older non-published operation as `superseded`.
 */
export function advanceOwnedPublicationQueue(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
): Promise<AdvancePublicationQueueResult> {
  return db.transaction(async (tx) => {
    const page = await lockOwnedPage(tx, input.userId, input.pageId);
    if (page === undefined) {
      return { ok: false, reason: "not_found" } as const;
    }
    const rows = await selectPublicationQueueRows(tx, input.userId, page.id);
    const publishing = rows.find((row) => row.status === "publishing");
    let expiredPublicationId: string | undefined;
    if (publishing !== undefined) {
      const deadline = publishing.attemptDeadlineAt ?? null;
      if (deadline === null || deadline.getTime() > input.now.getTime()) {
        return {
          ok: true,
          publishingPublicationId: publishing.id,
        } as const;
      }
      await expirePublishingRow(tx, {
        userId: input.userId,
        publicationId: publishing.id,
        now: input.now,
      });
      expiredPublicationId = publishing.id;
    }
    const expired =
      expiredPublicationId === undefined ? {} : { expiredPublicationId };
    const next = rows.find((row) => row.status === "queued");
    if (next === undefined) {
      return { ok: true, ...expired } as const;
    }
    await promoteQueuedPublication(tx, {
      userId: input.userId,
      pageId: page.id,
      publicationId: next.id,
      revisionNumber: next.revisionNumber,
      now: input.now,
    });
    return {
      ok: true,
      startedPublicationId: next.id,
      ...expired,
    } as const;
  });
}

export type BeginPublicationRetryResult =
  | { readonly ok: false; readonly reason: "not_found" }
  | {
      readonly ok: true;
      readonly action: "attempt" | "queued" | "stale" | "already_published";
      readonly publicationId: string;
    };

function resolveRetryTarget(
  rows: readonly PublicationQueueRow[],
  publicationId: string | undefined,
): PublicationQueueRow | undefined {
  if (publicationId !== undefined) {
    return rows.find((row) => row.id === publicationId);
  }
  return (
    rows
      .filter((row) => row.status === "failed" || row.status === "publishing")
      .at(-1) ?? rows.at(-1)
  );
}

async function startFailedRetry(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
    readonly target: PublicationQueueRow;
  },
): Promise<Extract<BeginPublicationRetryResult, { readonly ok: true }>> {
  const { target } = input;
  if (target.status === "queued") {
    await promoteQueuedPublication(tx, {
      userId: input.userId,
      pageId: input.pageId,
      publicationId: target.id,
      revisionNumber: target.revisionNumber,
      now: input.now,
    });
    return { ok: true, action: "attempt", publicationId: target.id };
  }
  await supersedeNonTerminalPublications(tx, {
    userId: input.userId,
    pageId: input.pageId,
    now: input.now,
    beforeRevisionNumber: target.revisionNumber,
  });
  const retried = await startPublicationAttempt(tx, {
    userId: input.userId,
    pageId: input.pageId,
    publicationId: target.id,
    expectedStatus: "failed",
    now: input.now,
  });
  if (retried === undefined) {
    return { ok: true, action: "stale", publicationId: target.id };
  }
  return { ok: true, action: "attempt", publicationId: target.id };
}

async function resolveRetryAction(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
    readonly page: PagePublicationPageRecord;
    readonly rows: readonly PublicationQueueRow[];
    readonly target: PublicationQueueRow;
  },
): Promise<Extract<BeginPublicationRetryResult, { readonly ok: true }>> {
  const { target } = input;
  const later = input.rows.find(
    (row) =>
      row.revisionNumber > target.revisionNumber &&
      (row.status === "publishing" || row.status === "published"),
  );
  if (target.status === "superseded" || later !== undefined) {
    return { ok: true, action: "stale", publicationId: target.id };
  }
  if (target.status === "published") {
    const active =
      input.page.status === "live" &&
      input.page.publishedVersionId === target.revisionId;
    return {
      ok: true,
      action: active ? "already_published" : "stale",
      publicationId: target.id,
    };
  }
  if (target.status === "publishing") {
    return { ok: true, action: "attempt", publicationId: target.id };
  }
  if (input.rows.some((row) => row.status === "publishing")) {
    return { ok: true, action: "queued", publicationId: target.id };
  }
  return startFailedRetry(tx, input);
}

/**
 * Manual retry entry: retries belong to the saved revision and resume only its
 * incomplete steps. A superseded operation, or an older revision behind newer
 * publishing/published work, is fenced without any write.
 */
export function beginOwnedPublicationRetry(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId?: string | undefined;
    readonly now: Date;
  },
): Promise<BeginPublicationRetryResult> {
  return db.transaction(async (tx) => {
    const page = await lockOwnedPage(tx, input.userId, input.pageId);
    if (page === undefined) {
      return { ok: false, reason: "not_found" } as const;
    }
    const rows = await selectPublicationQueueRows(tx, input.userId, page.id);
    const target = resolveRetryTarget(rows, input.publicationId);
    if (target === undefined) {
      return { ok: false, reason: "not_found" } as const;
    }
    return resolveRetryAction(tx, {
      userId: input.userId,
      pageId: page.id,
      now: input.now,
      page,
      rows,
      target,
    });
  });
}

/** Records one bounded automatic attempt on the publishing operation. */
export async function recordOwnedPublicationAttempt(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
    readonly now: Date;
  },
): Promise<boolean> {
  const [updated] = await db
    .update(schema.pagePublications)
    .set({ lastAttemptAt: input.now, updatedAt: input.now })
    .where(ownedPublishingPublicationWhere(input))
    .returning({ id: schema.pagePublications.id });
  return updated !== undefined;
}

export async function expireOwnedPublicationAttempt(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
    readonly now: Date;
    readonly reason: string;
  },
): Promise<boolean> {
  const [updated] = await db
    .update(schema.pagePublications)
    .set({
      status: "failed",
      failureReason: truncateError(input.reason),
      updatedAt: input.now,
    })
    .where(ownedPublishingPublicationWhere(input))
    .returning({ id: schema.pagePublications.id });
  return updated !== undefined;
}

/** Starts/idempotently prepares one step attempt under the publish fence. */
export async function beginOwnedPublicationStep(
  db: Db,
  input: PublicationStepInput,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    if (!(await lockOwnedPublicationStatus(tx, input))) {
      return false;
    }
    const [updated] = await tx
      .update(schema.pagePublicationSteps)
      .set({
        attempts: sql`${schema.pagePublicationSteps.attempts} + 1`,
        startedAt: input.now,
        updatedAt: input.now,
      })
      .where(
        and(
          ownedStepWhere(input),
          sql`${schema.pagePublicationSteps.status} <> 'completed'`,
        ),
      )
      .returning({ id: schema.pagePublicationSteps.id });
    return updated !== undefined;
  });
}

export async function completeOwnedPublicationStep(
  db: Db,
  input: PublicationStepInput,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    if (!(await lockOwnedPublicationStatus(tx, input))) {
      return false;
    }
    return completeStepRow(tx, input, input.now);
  });
}

export async function failOwnedPublicationStep(
  db: Db,
  input: PublicationStepInput & { readonly error: string },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    if (!(await lockOwnedPublicationStatus(tx, input))) {
      return false;
    }
    return failStepRow(tx, input, input.error, input.now, true);
  });
}

interface LockedPublication {
  readonly id: string;
  readonly revisionId: string;
  readonly revisionNumber: number;
  readonly status: PagePublicationStatus;
}

async function lockOwnedPublicationForUpdate(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
  },
): Promise<LockedPublication | undefined> {
  const [publication] = await tx
    .select({
      id: schema.pagePublications.id,
      revisionId: schema.pagePublications.revisionId,
      revisionNumber: schema.pagePublications.revisionNumber,
      status: schema.pagePublications.status,
    })
    .from(schema.pagePublications)
    .where(ownedPublicationWhere(input))
    .for("update")
    .limit(1);
  return publication;
}

async function hasNewerActivePublication(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly revisionNumber: number;
  },
): Promise<boolean> {
  const [newer] = await tx
    .select({ id: schema.pagePublications.id })
    .from(schema.pagePublications)
    .where(
      and(
        eq(schema.pagePublications.pageId, input.pageId),
        ownedBy(schema.pagePublications, input.userId),
        sql`${schema.pagePublications.revisionNumber} > ${input.revisionNumber}`,
        inArray(schema.pagePublications.status, ["publishing", "published"]),
      ),
    )
    .limit(1);
  return newer !== undefined;
}

async function completeOriginActivationStep(
  tx: DbTx,
  input: OwnedPublicationKey & { readonly now: Date },
): Promise<void> {
  await completeStepRow(tx, { ...input, kind: "origin_activation" }, input.now);
}

/**
 * Activates the exact revision at the origin in one atomic transaction: sets
 * `published_version_id`, status and published_at together with completing the
 * origin activation step, fenced by the still-publishing operation and the
 * absence of newer started work.
 */
export async function activateOwnedPublicationRevision(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
    readonly now: Date;
    readonly placements?: readonly MediaPlacementReference[] | undefined;
  },
): Promise<"activated" | "fenced" | "not_found"> {
  return db.transaction(async (tx) => {
    const publication = await lockOwnedPublicationForUpdate(tx, input);
    if (publication === undefined) {
      return "not_found" as const;
    }
    if (publication.status !== "publishing") {
      return "fenced" as const;
    }
    const page = await lockOwnedPage(tx, input.userId, input.pageId);
    if (page === undefined) {
      return "not_found" as const;
    }
    if (
      await hasNewerActivePublication(tx, {
        userId: input.userId,
        pageId: input.pageId,
        revisionNumber: publication.revisionNumber,
      })
    ) {
      return "fenced" as const;
    }
    const [activated] = await tx
      .update(schema.pages)
      .set({
        status: "live",
        publishedVersionId: publication.revisionId,
        publishedAt: input.now,
        updatedAt: input.now,
      })
      .where(
        and(
          eq(schema.pages.id, input.pageId),
          ownedBy(schema.pages, input.userId),
        ),
      )
      .returning({ id: schema.pages.id });
    if (activated === undefined) {
      return "not_found" as const;
    }
    await promotePageMediaPlacementsInTransaction(tx, {
      userId: input.userId,
      pageId: input.pageId,
      now: input.now,
      placements: input.placements,
    });
    await completeOriginActivationStep(tx, input);
    return "activated" as const;
  });
}

export type FinalizeOwnedPublicationResult =
  | {
      readonly ok: false;
      readonly reason: "not_found" | "fenced" | "steps_incomplete";
    }
  | {
      readonly ok: true;
      readonly pageId: string;
      readonly slug: string;
      readonly publicationId: string;
      readonly revisionId: string;
      readonly revisionNumber: number;
    };

async function allRequiredStepsCompleted(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
  },
): Promise<boolean> {
  const requiredKinds = [...REQUIRED_PUBLICATION_STEPS];
  const completed = await tx
    .select({ kind: schema.pagePublicationSteps.kind })
    .from(schema.pagePublicationSteps)
    .where(
      and(
        eq(schema.pagePublicationSteps.publicationId, input.publicationId),
        eq(schema.pagePublicationSteps.pageId, input.pageId),
        ownedBy(schema.pagePublicationSteps, input.userId),
        inArray(schema.pagePublicationSteps.kind, requiredKinds),
        eq(schema.pagePublicationSteps.status, "completed"),
      ),
    );
  const completedSet = new Set(completed.map((row) => row.kind));
  return requiredKinds.every((kind) => completedSet.has(kind));
}

async function markPublicationPublished(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
    readonly now: Date;
  },
): Promise<boolean> {
  const [updated] = await tx
    .update(schema.pagePublications)
    .set({
      status: "published",
      completedAt: input.now,
      failureReason: null,
      updatedAt: input.now,
    })
    .where(ownedPublishingPublicationWhere(input))
    .returning({ id: schema.pagePublications.id });
  return updated !== undefined;
}

async function findLivePublicationSlug(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly revisionId: string;
  },
): Promise<string | undefined> {
  const [page] = await tx
    .select({
      slug: schema.pages.slug,
      publishedVersionId: schema.pages.publishedVersionId,
      status: schema.pages.status,
    })
    .from(schema.pages)
    .where(
      and(
        eq(schema.pages.id, input.pageId),
        ownedBy(schema.pages, input.userId),
      ),
    )
    .limit(1);
  if (
    page === undefined ||
    page.status !== "live" ||
    page.publishedVersionId !== input.revisionId
  ) {
    return undefined;
  }
  return page.slug;
}

/**
 * Confirms a publication only after every required step (short-link targets,
 * origin activation and confirmed Cloudflare purge) completed for this exact
 * revision and no newer operation took over.
 */
export function finalizeOwnedPublication(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
    readonly now: Date;
  },
): Promise<FinalizeOwnedPublicationResult> {
  return db.transaction(async (tx) => {
    const publication = await lockOwnedPublicationForUpdate(tx, input);
    if (publication === undefined) {
      return { ok: false, reason: "not_found" } as const;
    }
    if (publication.status !== "publishing") {
      return { ok: false, reason: "fenced" } as const;
    }
    if (
      await hasNewerActivePublication(tx, {
        userId: input.userId,
        pageId: input.pageId,
        revisionNumber: publication.revisionNumber,
      })
    ) {
      return { ok: false, reason: "fenced" } as const;
    }
    if (!(await allRequiredStepsCompleted(tx, input))) {
      return { ok: false, reason: "steps_incomplete" } as const;
    }
    const slug = await findLivePublicationSlug(tx, {
      userId: input.userId,
      pageId: input.pageId,
      revisionId: publication.revisionId,
    });
    if (slug === undefined) {
      return { ok: false, reason: "fenced" } as const;
    }
    if (!(await markPublicationPublished(tx, input))) {
      return { ok: false, reason: "fenced" } as const;
    }
    return {
      ok: true,
      pageId: input.pageId,
      slug,
      publicationId: input.publicationId,
      revisionId: publication.revisionId,
      revisionNumber: publication.revisionNumber,
    } as const;
  });
}

async function findActivePublicationForAsyncStep(
  tx: DbTx,
  input: OwnedPublicationKey,
): Promise<string | undefined> {
  const [active] = await tx
    .select({ id: schema.pagePublications.id })
    .from(schema.pagePublications)
    .innerJoin(
      schema.pages,
      eq(schema.pagePublications.pageId, schema.pages.id),
    )
    .where(
      and(
        ownedPublicationWhere(input),
        eq(schema.pagePublications.status, "published"),
        eq(schema.pages.status, "live"),
        eq(schema.pages.publishedVersionId, schema.pagePublications.revisionId),
        ownedBy(schema.pages, input.userId),
      ),
    )
    .limit(1);
  return active?.id;
}

async function findPublicationStep(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
    readonly kind: "share_image" | "sitemap";
  },
): Promise<
  | {
      readonly id: string;
      readonly status: PagePublicationStepStatus;
    }
  | undefined
> {
  const [step] = await tx
    .select({
      id: schema.pagePublicationSteps.id,
      status: schema.pagePublicationSteps.status,
    })
    .from(schema.pagePublicationSteps)
    .where(ownedStepWhere(input))
    .limit(1);
  return step;
}

/**
 * Begins one idempotent async side effect (share image or sitemap) only while
 * its publication is the active published revision. Completed steps never run
 * again; obsolete publications are skipped so late jobs cannot replace active
 * metadata.
 */
export async function beginOwnedPublicationAsyncStep(
  db: Db,
  input: PublicationAsyncStepInput,
): Promise<"started" | "stale" | "completed" | "not_found"> {
  return db.transaction(async (tx) => {
    const publication = await lockOwnedPublicationForUpdate(tx, input);
    if (publication === undefined) {
      return "not_found" as const;
    }
    if ((await findActivePublicationForAsyncStep(tx, input)) === undefined) {
      return "stale" as const;
    }
    const step = await findPublicationStep(tx, input);
    if (step === undefined) {
      return "not_found" as const;
    }
    if (step.status === "completed") {
      return "completed" as const;
    }
    await tx
      .update(schema.pagePublicationSteps)
      .set({
        status: "pending",
        attempts: sql`${schema.pagePublicationSteps.attempts} + 1`,
        startedAt: input.now,
        updatedAt: input.now,
      })
      .where(
        and(
          eq(schema.pagePublicationSteps.id, step.id),
          ownedBy(schema.pagePublicationSteps, input.userId),
        ),
      );
    return "started" as const;
  });
}

async function activeAsyncStepInTransaction(
  tx: DbTx,
  input: OwnedPublicationKey,
): Promise<boolean> {
  const publication = await lockOwnedPublicationForUpdate(tx, input);
  if (publication === undefined || publication.status !== "published") {
    return false;
  }
  return (await findActivePublicationForAsyncStep(tx, input)) !== undefined;
}

export function completeOwnedPublicationAsyncStep(
  db: Db,
  input: PublicationAsyncStepInput,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    if (!(await activeAsyncStepInTransaction(tx, input))) {
      return false;
    }
    return completeStepRow(tx, input, input.now);
  });
}

export function failOwnedPublicationAsyncStep(
  db: Db,
  input: PublicationAsyncStepInput & { readonly error: string },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    if (!(await activeAsyncStepInTransaction(tx, input))) {
      return false;
    }
    return failStepRow(tx, input, input.error, input.now, false);
  });
}

export type UnpublishOwnedPageResult =
  | { readonly ok: false; readonly reason: "not_found" }
  | {
      readonly ok: true;
      readonly pageId: string;
      readonly slug: string;
      readonly wasPublished: boolean;
      readonly liveAssetIds: readonly string[];
    };

async function fenceAndClearUnpublishedPage(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly now: Date;
    readonly page: PagePublicationPageRecord;
  },
): Promise<readonly string[]> {
  await tx
    .update(schema.pagePublications)
    .set({ status: "superseded", updatedAt: input.now })
    .where(
      and(
        eq(schema.pagePublications.pageId, input.page.id),
        ownedBy(schema.pagePublications, input.userId),
        inArray(schema.pagePublications.status, [
          "queued",
          "publishing",
          "failed",
        ]),
      ),
    );
  const liveAssets = await tx
    .selectDistinct({ assetId: schema.mediaPlacements.assetId })
    .from(schema.mediaPlacements)
    .where(
      and(
        eq(schema.mediaPlacements.pageId, input.page.id),
        eq(schema.mediaPlacements.kind, "live"),
        ownedBy(schema.mediaPlacements, input.userId),
      ),
    );
  await tx
    .delete(schema.mediaPlacements)
    .where(
      and(
        eq(schema.mediaPlacements.pageId, input.page.id),
        eq(schema.mediaPlacements.kind, "live"),
        ownedBy(schema.mediaPlacements, input.userId),
      ),
    );
  await tx
    .update(schema.pages)
    .set({
      status: "unpublished",
      publishedVersionId: null,
      publishedAt: null,
      updatedAt: input.now,
    })
    .where(
      and(
        eq(schema.pages.id, input.page.id),
        ownedBy(schema.pages, input.userId),
      ),
    );
  return liveAssets.map((row) => row.assetId);
}

/**
 * Unpublishes through the lifecycle path: clears status, published_at and
 * published_version_id together and fences any queued/publishing work so it
 * can never reactivate the page.
 */
export function unpublishOwnedPage(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
): Promise<UnpublishOwnedPageResult> {
  return db.transaction(async (tx) => {
    const page = await lockOwnedPage(tx, input.userId, input.pageId);
    if (page === undefined) {
      return { ok: false, reason: "not_found" } as const;
    }
    const liveAssetIds = await fenceAndClearUnpublishedPage(tx, {
      userId: input.userId,
      now: input.now,
      page,
    });
    return {
      ok: true,
      pageId: page.id,
      slug: page.slug,
      wasPublished: page.status === "live" || page.publishedVersionId !== null,
      liveAssetIds,
    } as const;
  });
}

export interface OwnedPagePublicationState {
  readonly status: "unpublished" | "live";
  readonly publishedVersionId: string | null;
  readonly publishedAt: Date | null;
}

/** Owner-scoped live snapshot state for the publication read procedure. */
export async function findOwnedPagePublicationState(
  db: Db,
  input: { readonly userId: string; readonly pageId: string },
): Promise<OwnedPagePublicationState | undefined> {
  const [row] = await db
    .select({
      status: schema.pages.status,
      publishedVersionId: schema.pages.publishedVersionId,
      publishedAt: schema.pages.publishedAt,
    })
    .from(schema.pages)
    .where(
      and(
        eq(schema.pages.id, input.pageId),
        ownedBy(schema.pages, input.userId),
      ),
    )
    .limit(1);
  return row;
}

/** Owner-scoped published document used as the duplicate fallback (D234). */
export async function findOwnedPagePublishedDocument(
  db: Db,
  input: { readonly userId: string; readonly pageId: string },
): Promise<unknown> {
  const [row] = await db
    .select({ document: schema.pageRevisions.document })
    .from(schema.pages)
    .innerJoin(
      schema.pageRevisions,
      and(
        eq(schema.pages.publishedVersionId, schema.pageRevisions.id),
        ownedBy(schema.pageRevisions, input.userId),
      ),
    )
    .where(
      and(
        eq(schema.pages.id, input.pageId),
        eq(schema.pages.status, "live"),
        isNotNull(schema.pages.publishedVersionId),
        ownedBy(schema.pages, input.userId),
      ),
    )
    .limit(1);
  return row?.document;
}

/**
 * Pre-activation lifecycle and account eligibility (T07.02): the page still
 * exists for its owner and the account is neither scheduled for deletion nor
 * claimed for hard deletion. Entitlement is rechecked separately by the
 * pipeline immediately before origin activation.
 */
export async function isOwnedPagePublishable(
  db: Db,
  input: { readonly userId: string; readonly pageId: string },
): Promise<boolean> {
  const [row] = await db
    .select({ id: schema.pages.id })
    .from(schema.pages)
    .innerJoin(schema.user, eq(schema.pages.userId, schema.user.id))
    .where(
      and(
        eq(schema.pages.id, input.pageId),
        ownedBy(schema.pages, input.userId),
        isNull(schema.user.deletionRequestedAt),
        isNull(schema.user.deletionClaimedAt),
        eq(schema.user.banned, false),
      ),
    )
    .limit(1);
  return row !== undefined;
}
