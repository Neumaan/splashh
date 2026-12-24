import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { schema } from "../schema";

type Db = NodePgDatabase<typeof schema>;

/**
 * The only public read of published page content (Spec 7, T07.01, D231). It
 * is intentionally not ownerId-scoped: anonymous visitors may read only a live
 * page's published snapshot, and the selected columns exclude the dashboard
 * title, account data, drafts and working-copy revisions.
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
  // public only while the page is live and the snapshot exists.
  const rows = await db
    .select({
      slug: schema.pages.slug,
      publishedAt: schema.publishedPageSnapshots.publishedAt,
      document: schema.publishedPageSnapshots.document,
    })
    .from(schema.pages)
    .innerJoin(
      schema.publishedPageSnapshots,
      eq(schema.publishedPageSnapshots.pageId, schema.pages.id),
    )
    .where(and(eq(schema.pages.slug, slug), eq(schema.pages.status, "live")))
    .limit(1);
  return rows[0];
}
