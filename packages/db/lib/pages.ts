import { and, desc, eq, ilike, lt, or, type SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { limits } from "@saas/config/limits";
import { ownedBy } from "./owned-by";
import {
  findOwnedPage,
  insertPageRowWithClaim,
  releasePageSlugToCooldown,
} from "./slugs";
import { schema } from "../schema";

type Db = NodePgDatabase<typeof schema>;

export type PageLifecycleStatus =
  (typeof schema.pageLifecycleStatus.enumValues)[number];

/**
 * Management metadata for one creator page (D234). Draft and published
 * document content never lives in Postgres (D231), so legacy slug-only rows
 * surface a null title until the creator first publishes.
 */
export interface PageMetadata {
  readonly id: string;
  readonly slug: string;
  readonly title: string | null;
  readonly status: PageLifecycleStatus;
  readonly publishedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type UpdateOwnedPageTitleResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "not_found" | "invalid_title" };

/**
 * A create or duplicate attempt against an available slug (D234): the title is
 * dashboard metadata validated with the same bounds as a rename.
 */
export type CreateOwnedPageResult =
  | { readonly ok: true; readonly pageId: string; readonly slug: string }
  | {
      readonly ok: false;
      readonly reason: "taken" | "cooldown" | "invalid_title";
    };

export type DuplicateOwnedPageResult =
  | { readonly ok: true; readonly pageId: string; readonly slug: string }
  | {
      readonly ok: false;
      readonly reason: "not_found" | "taken" | "cooldown" | "invalid_title";
    };

export interface ListOwnedPagesInput {
  readonly userId: string;
  /** Owner-scoped LIKE search over title and slug applied before pagination. */
  readonly search?: string | undefined;
  /** Opaque keyset cursor from the previous batch; `undefined` is the first. */
  readonly cursor?: string | undefined;
}

export type ListOwnedPagesResult =
  | {
      readonly ok: true;
      readonly pages: readonly PageMetadata[];
      readonly nextCursor: string | null;
    }
  | { readonly ok: false; readonly reason: "invalid_cursor" };

const pageMetadataColumns = {
  id: schema.pages.id,
  slug: schema.pages.slug,
  title: schema.pages.title,
  status: schema.pages.status,
  publishedAt: schema.pages.publishedAt,
  createdAt: schema.pages.createdAt,
  updatedAt: schema.pages.updatedAt,
};

/** Owner-scoped page metadata read: the owner filter is the authorization. */
export function findOwnedPageById(
  db: Db,
  input: { readonly pageId: string; readonly userId: string },
): Promise<PageMetadata | undefined> {
  return db
    .select(pageMetadataColumns)
    .from(schema.pages)
    .where(
      and(
        eq(schema.pages.id, input.pageId),
        ownedBy(schema.pages, input.userId),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
}

function normalizePageTitle(title: string): string | null {
  const trimmed = title.trim();
  if (trimmed.length === 0 || trimmed.length > limits.text.pageTitle) {
    return null;
  }
  return trimmed;
}

/**
 * Creates a new owner-scoped page row with its management title, claiming the
 * available slug atomically with the row (D234). The page starts unpublished
 * with no published date; document content never enters Postgres (D231).
 */
export function createOwnedPage(
  db: Db,
  input: {
    readonly userId: string;
    readonly title: string;
    readonly slug: string;
    readonly now: Date;
  },
): Promise<CreateOwnedPageResult> {
  const title = normalizePageTitle(input.title);
  if (title === null) {
    return Promise.resolve({ ok: false, reason: "invalid_title" });
  }
  return db.transaction((tx) =>
    insertPageRowWithClaim(tx, {
      userId: input.userId,
      slug: input.slug,
      title,
      now: input.now,
    }),
  );
}

/**
 * Duplicates an owned page as a new row with a new identity (D234): the new
 * page gets the caller's title and a freshly claimed slug, starts unpublished
 * and carries no published date. The caller copies the document content; this
 * helper stays pure with respect to rows. An app-side `pageId` lets the caller
 * write the copied draft backup under the key before the row claims it.
 */
export function duplicateOwnedPage(
  db: Db,
  input: {
    readonly sourcePageId: string;
    readonly userId: string;
    readonly title: string;
    readonly slug: string;
    readonly pageId?: string | undefined;
    readonly now: Date;
  },
): Promise<DuplicateOwnedPageResult> {
  const title = normalizePageTitle(input.title);
  if (title === null) {
    return Promise.resolve({ ok: false, reason: "invalid_title" });
  }
  return db.transaction(async (tx) => {
    const source = await findOwnedPage(tx, input.sourcePageId, input.userId);
    if (source === undefined) {
      return { ok: false, reason: "not_found" as const };
    }
    return insertPageRowWithClaim(tx, {
      userId: input.userId,
      slug: input.slug,
      title,
      ...(input.pageId === undefined ? {} : { pageId: input.pageId }),
      now: input.now,
    });
  });
}

/**
 * Owner-scoped hard delete (D234, D212): removes the page row and moves its
 * slug into the reuse cooldown namespace, returning the released slug so the
 * caller can validate the typed confirmation and purge caches. Draft payloads
 * live in R2, never Postgres (D231), so there are no row-level references to
 * remove here.
 */
export function deleteOwnedPagePermanently(
  db: Db,
  input: {
    readonly pageId: string;
    readonly userId: string;
    readonly now: Date;
  },
): Promise<string | undefined> {
  return releasePageSlugToCooldown(db, {
    userId: input.userId,
    pageId: input.pageId,
    cooldownDays: limits.auth.slugCooldownDays,
    now: input.now,
  });
}

interface PageListCursor {
  readonly updatedAt: string;
  readonly id: string;
}

function encodePageCursor(updatedAt: Date, id: string): string {
  const cursor: PageListCursor = {
    updatedAt: updatedAt.toISOString(),
    id,
  };
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

function decodePageCursor(cursor: string): PageListCursor | undefined {
  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf8"),
    );
    if (!isRecordValue(decoded)) {
      return undefined;
    }
    const { updatedAt, id } = decoded;
    if (typeof updatedAt !== "string" || typeof id !== "string") {
      return undefined;
    }
    if (Number.isNaN(new Date(updatedAt).getTime())) {
      return undefined;
    }
    return { updatedAt, id };
  } catch {
    return undefined;
  }
}

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const LIKE_ESCAPE_PATTERN = /([\\%_])/gu;

function escapeLikeValue(value: string): string {
  return value.replace(LIKE_ESCAPE_PATTERN, "\\$1");
}

/**
 * Owner-scoped page list (D234): title/slug search runs before pagination, each
 * batch is `limits.pages.batchSize` rows, and the order is the stable
 * recent-update ordering `updated_at desc` with the unique `id` tie-breaker.
 * Cursor pagination walks the keyset, so concurrent edits never shift offsets.
 */
export async function listOwnedPages(
  db: Db,
  input: ListOwnedPagesInput,
): Promise<ListOwnedPagesResult> {
  const search = input.search?.trim() ?? "";
  let cursor: PageListCursor | undefined;
  if (input.cursor !== undefined && input.cursor.length > 0) {
    cursor = decodePageCursor(input.cursor);
    if (cursor === undefined) {
      return { ok: false, reason: "invalid_cursor" };
    }
  }

  const conditions: (SQL | undefined)[] = [ownedBy(schema.pages, input.userId)];
  if (search.length > 0) {
    const like = `%${escapeLikeValue(search)}%`;
    conditions.push(
      or(ilike(schema.pages.title, like), ilike(schema.pages.slug, like)),
    );
  }
  if (cursor !== undefined) {
    const cursorUpdatedAt = new Date(cursor.updatedAt);
    conditions.push(
      or(
        lt(schema.pages.updatedAt, cursorUpdatedAt),
        and(
          eq(schema.pages.updatedAt, cursorUpdatedAt),
          lt(schema.pages.id, cursor.id),
        ),
      ),
    );
  }

  const rows = await db
    .select(pageMetadataColumns)
    .from(schema.pages)
    .where(and(...conditions))
    .orderBy(desc(schema.pages.updatedAt), desc(schema.pages.id))
    .limit(limits.pages.batchSize + 1);

  const hasMore = rows.length > limits.pages.batchSize;
  const pages = hasMore ? rows.slice(0, limits.pages.batchSize) : rows;
  const last = pages.at(-1);
  return {
    ok: true,
    pages,
    nextCursor:
      hasMore && last !== undefined
        ? encodePageCursor(last.updatedAt, last.id)
        : null,
  };
}

/**
 * Renames the dashboard management title (D234) without touching the slug or
 * the document. The page title is not public content; Publish never depends
 * on it.
 */
export async function updateOwnedPageTitle(
  db: Db,
  input: {
    readonly pageId: string;
    readonly userId: string;
    readonly title: string;
    readonly now: Date;
  },
): Promise<UpdateOwnedPageTitleResult> {
  const title = input.title.trim();
  if (title.length === 0 || title.length > limits.text.pageTitle) {
    return { ok: false, reason: "invalid_title" };
  }
  const [updated] = await db
    .update(schema.pages)
    .set({ title, updatedAt: input.now })
    .where(
      and(
        eq(schema.pages.id, input.pageId),
        ownedBy(schema.pages, input.userId),
      ),
    )
    .returning({ id: schema.pages.id });
  return updated === undefined
    ? { ok: false, reason: "not_found" }
    : { ok: true };
}
