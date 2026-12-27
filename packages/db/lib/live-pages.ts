import { and, eq, isNull, notExists, sql, type SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { schema } from "../schema";

type Db = NodePgDatabase<typeof schema>;

/**
 * A live page with an active (unlifted) T07.06 suspension is treated as
 * missing on every public read and intake (D105).
 */
export function activePageSuspensionFilter(db: Db): SQL {
  const activeSuspension = db
    .select({ one: sql`1` })
    .from(schema.pageSuspensions)
    .where(
      and(
        eq(schema.pageSuspensions.pageId, schema.pages.id),
        isNull(schema.pageSuspensions.liftedAt),
      ),
    );
  return notExists(activeSuspension);
}

/** Join condition linking a page to its immutable published revision. */
export function livePublishedRevisionJoin(): SQL | undefined {
  return and(
    eq(schema.pages.publishedVersionId, schema.pageRevisions.id),
    eq(schema.pageRevisions.pageId, schema.pages.id),
  );
}

/**
 * Shared public-read filter: live page, non-banned owner, and no active
 * suspension. Callers add their own slug and projection predicates.
 */
export function livePublishedPageFilter(db: Db): SQL | undefined {
  return and(
    eq(schema.pages.status, "live"),
    eq(schema.user.banned, false),
    activePageSuspensionFilter(db),
  );
}
