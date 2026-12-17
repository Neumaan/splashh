import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { limits } from "@saas/config/limits";
import { ownedBy } from "./owned-by";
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
