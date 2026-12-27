import { and, eq, isNotNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { schema } from "../schema";
import {
  livePublishedPageFilter,
  livePublishedRevisionJoin,
} from "./live-pages";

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
  readonly revisionId: string;
  readonly publishedAt: Date;
  readonly document: unknown;
}

export async function findPublishedPageBySlug(
  db: Db,
  slug: string,
): Promise<PublicPublishedPage | undefined> {
  // Public projection: ownerId is deliberately absent because the row is
  // public only while the page is live and points to a published revision.
  // A banned creator or active T07.06 page suspension looks missing (D105).
  const rows = await db
    .select({
      slug: schema.pages.slug,
      revisionId: schema.pageRevisions.id,
      publishedAt: schema.pages.publishedAt,
      document: schema.pageRevisions.document,
    })
    .from(schema.pages)
    .innerJoin(schema.pageRevisions, livePublishedRevisionJoin())
    .innerJoin(schema.user, eq(schema.pages.userId, schema.user.id))
    .where(
      and(
        eq(schema.pages.slug, slug),
        livePublishedPageFilter(db),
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
    revisionId: row.revisionId,
    publishedAt: row.publishedAt,
    document: row.document,
  };
}
