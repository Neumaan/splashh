/**
 * Real Postgres 18 contract for Spec 6 page lifecycle metadata (T06.01,
 * D234): owner-scoped metadata reads and title updates, legacy slug-only rows
 * with a null title, and the database-level live ⇒ published_at check. The
 * document content itself never enters Postgres (D231).
 */
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { limits } from "@saas/config/limits";
import {
  claimInitialPageSlug,
  findOwnedPageById,
  schema,
  updateOwnedPageTitle,
} from "../index";
import { authSchema } from "../auth-schema";
import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

const NOW = new Date("2026-12-14T10:00:00.000Z");
const LATER = new Date("2026-12-20T12:30:00.000Z");

async function insertUser(email: string, name = "Asha"): Promise<string> {
  const [row] = await db
    .insert(authSchema.user)
    .values({ email, name })
    .returning({ id: authSchema.user.id });
  if (row === undefined) {
    throw new Error("Expected inserted user");
  }
  return row.id;
}

async function insertClaimedPage(
  email: string,
  slug: string,
): Promise<{ readonly userId: string; readonly pageId: string }> {
  const userId = await insertUser(email);
  const claim = await claimInitialPageSlug(db, {
    userId,
    slug,
    now: NOW,
  });
  if (!claim.ok) {
    throw new Error(`Expected slug claim to succeed: ${slug}`);
  }
  return { userId, pageId: claim.pageId };
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});

describe("page lifecycle metadata on Postgres 18", () => {
  it("keeps legacy slug-only rows: null title, unpublished, no published_at", async () => {
    const { userId, pageId } = await insertClaimedPage(
      "asha@example.com",
      "asha",
    );
    const metadata = await findOwnedPageById(db, { pageId, userId });
    expect(metadata).toMatchObject({
      id: pageId,
      slug: "asha",
      title: null,
      status: "unpublished",
      publishedAt: null,
      createdAt: NOW,
      updatedAt: NOW,
    });
  });

  it("scopes metadata reads to the owning user", async () => {
    const asha = await insertClaimedPage("asha@example.com", "asha");
    const ben = await insertClaimedPage("ben@example.com", "ben");

    expect(
      await findOwnedPageById(db, { pageId: asha.pageId, userId: asha.userId }),
    ).toBeDefined();
    expect(
      await findOwnedPageById(db, {
        pageId: asha.pageId,
        userId: ben.userId,
      }),
    ).toBeUndefined();
    expect(
      await findOwnedPageById(db, {
        pageId: ben.pageId,
        userId: asha.userId,
      }),
    ).toBeUndefined();
    expect(
      await findOwnedPageById(db, {
        pageId: "01980000-0000-7000-8000-000000000099",
        userId: asha.userId,
      }),
    ).toBeUndefined();
  });

  it("updates the owned title, trimming and touching updated_at", async () => {
    const { userId, pageId } = await insertClaimedPage(
      "asha@example.com",
      "asha",
    );
    const result = await updateOwnedPageTitle(db, {
      pageId,
      userId,
      title: "  Studio notes  ",
      now: LATER,
    });
    expect(result).toStrictEqual({ ok: true });

    const metadata = await findOwnedPageById(db, { pageId, userId });
    expect(metadata?.title).toBe("Studio notes");
    expect(metadata?.updatedAt).toEqual(LATER);
  });

  it("accepts the title bounds and refuses empty, blank and over-long titles", async () => {
    const { userId, pageId } = await insertClaimedPage(
      "asha@example.com",
      "asha",
    );

    expect(
      await updateOwnedPageTitle(db, {
        pageId,
        userId,
        title: "a",
        now: LATER,
      }),
    ).toStrictEqual({ ok: true });
    expect(
      await updateOwnedPageTitle(db, {
        pageId,
        userId,
        title: "t".repeat(limits.text.pageTitle),
        now: LATER,
      }),
    ).toStrictEqual({ ok: true });

    for (const title of ["", "   ", "t".repeat(limits.text.pageTitle + 1)]) {
      expect(
        await updateOwnedPageTitle(db, { pageId, userId, title, now: LATER }),
      ).toStrictEqual({ ok: false, reason: "invalid_title" });
    }
  });

  it("reports not_found for unknown pages and other owners' pages", async () => {
    const asha = await insertClaimedPage("asha@example.com", "asha");
    const ben = await insertClaimedPage("ben@example.com", "ben");

    expect(
      await updateOwnedPageTitle(db, {
        pageId: "01980000-0000-7000-8000-000000000099",
        userId: asha.userId,
        title: "Gone",
        now: LATER,
      }),
    ).toStrictEqual({ ok: false, reason: "not_found" });
    expect(
      await updateOwnedPageTitle(db, {
        pageId: asha.pageId,
        userId: ben.userId,
        title: "Not yours",
        now: LATER,
      }),
    ).toStrictEqual({ ok: false, reason: "not_found" });
  });

  it("rejects live without published_at or a published snapshot at the database level", async () => {
    const { userId, pageId } = await insertClaimedPage(
      "asha@example.com",
      "asha",
    );

    await expect(
      db.execute(
        sql`update "pages" set "status" = 'live' where "id" = ${pageId}`,
      ),
    ).rejects.toMatchObject({ cause: { code: "23514" } });

    // Published_at alone is not enough: the live page must reference its
    // immutable published revision (T07.02).
    await expect(
      db.execute(
        sql`update "pages" set "status" = 'live', "published_at" = ${NOW} where "id" = ${pageId}`,
      ),
    ).rejects.toMatchObject({ cause: { code: "23514" } });

    const [revision] = await db
      .insert(schema.pageRevisions)
      .values({
        pageId,
        userId,
        revisionNumber: 1,
        document: { schemaVersion: 1 },
        contentHash: "hash-1",
        createdAt: NOW,
      })
      .returning({ id: schema.pageRevisions.id });
    if (revision === undefined) {
      throw new Error("Expected inserted revision");
    }

    await db.execute(
      sql`update "pages" set "status" = 'live', "published_at" = ${NOW}, "published_version_id" = ${revision.id} where "id" = ${pageId}`,
    );
    const metadata = await findOwnedPageById(db, { pageId, userId });
    expect(metadata?.status).toBe("live");
    expect(metadata?.publishedAt).toEqual(NOW);
  });
});
