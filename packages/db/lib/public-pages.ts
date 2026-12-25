import { and, eq, isNotNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { schema } from "../schema";

type Db = NodePgDatabase<typeof schema>;

/**
 * The only public read of published page content (Spec 7, T07.01, D231). It
 * is intentionally not ownerId-scoped: anonymous visitors may read only a live
 * page's immutable published revision (T07.02's `page_revisions` referenced by
 * `pages.published_version_id`), and the selected columns exclude the
 * dashboard title, account data, drafts and working-copy revisions.
 */
export interface PublicPublishedPage {
  readonly slug: string;
  readonly publishedAt: Date;
  readonly document: unknown;
}

export async function findPublishedPageBySlug(
  db: Db,
  slug: string,
): Promise<PublicPublishedPage | undefined> {
  // Public projection: ownerId is deliberately absent because the row is
  // public only while the page is live and points to a published revision.
  const rows = await db
    .select({
      slug: schema.pages.slug,
      publishedAt: schema.pages.publishedAt,
      document: schema.pageRevisions.document,
    })
    .from(schema.pages)
    .innerJoin(
      schema.pageRevisions,
      and(
        eq(schema.pages.publishedVersionId, schema.pageRevisions.id),
        eq(schema.pageRevisions.pageId, schema.pages.id),
      ),
    )
    .where(
      and(
        eq(schema.pages.slug, slug),
        eq(schema.pages.status, "live"),
        isNotNull(schema.pages.publishedVersionId),
        isNotNull(schema.pages.publishedAt),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (row === undefined || !(row.publishedAt instanceof Date)) {
    return undefined;
  }
  return {
    slug: row.slug,
    publishedAt: row.publishedAt,
    document: row.document,
  };
}
