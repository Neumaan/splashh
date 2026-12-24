/**
 * Real Postgres 18 contract for the public published snapshot read (Spec 7,
 * T07.01, D134/D231): only a live page with a snapshot is visible, the query
 * returns no owner/internal fields, and every non-live state or missing
 * snapshot is indistinguishable from a missing page.
 */
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  claimInitialPageSlug,
  findPublishedPageBySlug,
  schema,
} from "../index";
import { authSchema } from "../auth-schema";
import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

const NOW = new Date("2026-12-23T10:00:00.000Z");
const PUBLISHED_AT = new Date("2026-12-20T12:30:00.000Z");

const DOCUMENT = {
  schemaVersion: 1,
  profile: { displayName: "Asha Brown" },
  blocks: [],
};

async function insertClaimedPage(
  email: string,
  slug: string,
): Promise<{ readonly userId: string; readonly pageId: string }> {
  const [user] = await db
    .insert(authSchema.user)
    .values({ email, name: "Asha" })
    .returning({ id: authSchema.user.id });
  if (user === undefined) {
    throw new Error("Expected inserted user");
  }
  const claim = await claimInitialPageSlug(db, {
    userId: user.id,
    slug,
    now: NOW,
  });
  if (!claim.ok) {
    throw new Error(`Expected slug claim to succeed: ${slug}`);
  }
  return { userId: user.id, pageId: claim.pageId };
}

async function insertSnapshot(input: {
  readonly pageId: string;
  readonly document?: unknown;
  readonly publishedAt?: Date;
}): Promise<void> {
  await db.insert(schema.publishedPageSnapshots).values({
    pageId: input.pageId,
    document: input.document ?? DOCUMENT,
    publishedAt: input.publishedAt ?? PUBLISHED_AT,
  });
}

async function markLive(pageId: string): Promise<void> {
  await db
    .update(schema.pages)
    .set({ status: "live", publishedAt: PUBLISHED_AT, title: "Private title" })
    .where(eq(schema.pages.id, pageId));
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});

describe("findPublishedPageBySlug on Postgres 18", () => {
  it("returns the minimal public projection for a live page with a snapshot", async () => {
    const { pageId } = await insertClaimedPage("asha@example.com", "asha");
    await insertSnapshot({ pageId });
    await markLive(pageId);

    const result = await findPublishedPageBySlug(db, "asha");
    expect(result).toStrictEqual({
      slug: "asha",
      publishedAt: PUBLISHED_AT,
      document: DOCUMENT,
    });
    expect(result).not.toHaveProperty("userId");
    expect(result).not.toHaveProperty("title");
    expect(result).not.toHaveProperty("status");
    expect(result).not.toHaveProperty("ownerId");
  });

  it("hides unpublished, missing-snapshot and unknown pages identically", async () => {
    const { pageId } = await insertClaimedPage("draft@example.com", "draft");
    await insertSnapshot({ pageId });
    // Page remains unpublished: snapshot exists but the page is not live.
    expect(await findPublishedPageBySlug(db, "draft")).toBeUndefined();

    const liveWithoutSnapshot = await insertClaimedPage(
      "snapshotless@example.com",
      "snapshotless",
    );
    await markLive(liveWithoutSnapshot.pageId);
    expect(await findPublishedPageBySlug(db, "snapshotless")).toBeUndefined();

    expect(await findPublishedPageBySlug(db, "missing")).toBeUndefined();
  });

  it("disappears immediately when a live page is unpublished or deleted", async () => {
    const { pageId } = await insertClaimedPage("asha@example.com", "asha");
    await insertSnapshot({ pageId });
    await markLive(pageId);
    expect(await findPublishedPageBySlug(db, "asha")).toBeDefined();

    await db
      .update(schema.pages)
      .set({ status: "unpublished" })
      .where(eq(schema.pages.id, pageId));
    expect(await findPublishedPageBySlug(db, "asha")).toBeUndefined();

    await markLive(pageId);
    expect(await findPublishedPageBySlug(db, "asha")).toBeDefined();
    await db.delete(schema.pages).where(eq(schema.pages.id, pageId));
    expect(await findPublishedPageBySlug(db, "asha")).toBeUndefined();
    const orphaned = await db.select().from(schema.publishedPageSnapshots);
    expect(orphaned).toEqual([]);
  });
});
