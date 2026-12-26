/**
 * Real Postgres 18 contract for the public published snapshot read (Spec 7,
 * T07.01, D134/D231, integrated with T07.02's immutable revisions): only a
 * live page pointing to its own published revision is visible, the query
 * returns no owner/internal fields, and every non-live state or missing
 * revision is indistinguishable from a missing page.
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

async function insertUser(email: string): Promise<string> {
  const [user] = await db
    .insert(authSchema.user)
    .values({ email, name: "Asha" })
    .returning({ id: authSchema.user.id });
  if (user === undefined) {
    throw new Error("Expected inserted user");
  }
  return user.id;
}

async function insertRevision(input: {
  readonly pageId: string;
  readonly userId: string;
  readonly revisionNumber: number;
  readonly document?: unknown;
}): Promise<string> {
  const [revision] = await db
    .insert(schema.pageRevisions)
    .values({
      pageId: input.pageId,
      userId: input.userId,
      revisionNumber: input.revisionNumber,
      document: input.document ?? DOCUMENT,
      contentHash: `sha256:${input.revisionNumber}`,
    })
    .returning({ id: schema.pageRevisions.id });
  if (revision === undefined) {
    throw new Error("Expected inserted revision");
  }
  return revision.id;
}

async function insertLivePublishedPage(
  email: string,
  slug: string,
  document: unknown = DOCUMENT,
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
  const revisionId = await insertRevision({
    pageId: claim.pageId,
    userId,
    revisionNumber: 1,
    document,
  });
  await db
    .update(schema.pages)
    .set({
      status: "live",
      publishedVersionId: revisionId,
      publishedAt: PUBLISHED_AT,
      title: "Private title",
    })
    .where(eq(schema.pages.id, claim.pageId));
  return { userId, pageId: claim.pageId };
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});

describe("findPublishedPageBySlug on Postgres 18", () => {
  it("returns the minimal public projection for a live page with a published revision", async () => {
    await insertLivePublishedPage("asha@example.com", "asha");

    const result = await findPublishedPageBySlug(db, "asha");
    expect(result).toStrictEqual({
      slug: "asha",
      revisionId: expect.any(String),
      publishedAt: PUBLISHED_AT,
      document: DOCUMENT,
    });
    expect(result).not.toHaveProperty("userId");
    expect(result).not.toHaveProperty("title");
    expect(result).not.toHaveProperty("status");
    expect(result).not.toHaveProperty("ownerId");
  });

  it("hides unpublished, cross-page-revision and unknown pages identically", async () => {
    const { userId, pageId } = await insertLivePublishedPage(
      "draft@example.com",
      "draft",
    );
    await db
      .update(schema.pages)
      .set({ status: "unpublished", publishedVersionId: null })
      .where(eq(schema.pages.id, pageId));
    await insertRevision({ pageId, userId, revisionNumber: 2 });
    // Page remains unpublished: revision exists but the page is not live.
    expect(await findPublishedPageBySlug(db, "draft")).toBeUndefined();

    const other = await insertLivePublishedPage("other@example.com", "other");
    const otherRevision = await insertRevision({
      pageId: pageId,
      userId,
      revisionNumber: 3,
    });
    await db
      .update(schema.pages)
      .set({ publishedVersionId: otherRevision })
      .where(eq(schema.pages.id, other.pageId));
    // A live page pointing at another page's revision is never served.
    expect(await findPublishedPageBySlug(db, "other")).toBeUndefined();

    expect(await findPublishedPageBySlug(db, "missing")).toBeUndefined();
  });

  it("disappears immediately when a live page is unpublished or deleted", async () => {
    const { userId, pageId } = await insertLivePublishedPage(
      "asha@example.com",
      "asha",
    );
    expect(await findPublishedPageBySlug(db, "asha")).toBeDefined();

    await db
      .update(schema.pages)
      .set({ status: "unpublished", publishedVersionId: null })
      .where(eq(schema.pages.id, pageId));
    expect(await findPublishedPageBySlug(db, "asha")).toBeUndefined();

    const revisionId = await insertRevision({
      pageId,
      userId,
      revisionNumber: 2,
    });
    await db
      .update(schema.pages)
      .set({ status: "live", publishedVersionId: revisionId })
      .where(eq(schema.pages.id, pageId));
    expect(await findPublishedPageBySlug(db, "asha")).toBeDefined();

    // Account deletion/rename moves an active slug claim into cooldown before
    // the page row disappears; the claim's FK to the page is ON DELETE SET NULL,
    // so deleting a page while the claim is still active would violate the
    // active-claim consistency check instead of modelling real deletion.
    await db
      .update(schema.slugClaims)
      .set({
        status: "cooldown",
        pageId: null,
        userId: null,
        reusableAt: new Date(NOW.getTime() + 30 * 24 * 60 * 60 * 1000),
      })
      .where(eq(schema.slugClaims.slug, "asha"));
    await db.delete(schema.pages).where(eq(schema.pages.id, pageId));
    expect(await findPublishedPageBySlug(db, "asha")).toBeUndefined();
    expect(await db.select().from(schema.pageRevisions)).toEqual([]);
  });
});
