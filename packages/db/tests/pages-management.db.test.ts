/**
 * Real Postgres 18 contract for Spec 6 pages management (T06.02, D234): the
 * owner-scoped 20-row list with search-before-pagination and the stable
 * recent-update ordering, atomic create/duplicate slug claims, and permanent
 * deletion with the slug cooldown. Document content itself never enters
 * Postgres (D231), so identity and metadata are the surface under test.
 */
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { limits } from "@saas/config/limits";
import {
  claimInitialPageSlug,
  createOwnedPage,
  deleteOwnedPagePermanently,
  duplicateOwnedPage,
  findOwnedPageById,
  listOwnedPages,
  updateOwnedPageTitle,
} from "../index";
import { authSchema } from "../auth-schema";
import { schema } from "../schema";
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

interface SeededPage {
  readonly userId: string;
  readonly pageId: string;
  readonly slug: string;
}

async function claimPage(
  email: string,
  slug: string,
  title?: string,
): Promise<SeededPage> {
  const userId = await insertUser(email);
  const claim = await claimInitialPageSlug(db, {
    userId,
    slug,
    ...(title === undefined ? {} : { title }),
    now: NOW,
  });
  if (!claim.ok) {
    throw new Error(`Expected slug claim to succeed: ${slug}`);
  }
  return { userId, pageId: claim.pageId, slug };
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});

describe("listOwnedPages — search, batches and ordering (D234)", () => {
  it("returns owner-scoped metadata ordered by updated_at with the id tie-breaker", async () => {
    const first = await claimPage("asha@example.com", "first", "First notes");
    const second = await createOwnedPage(db, {
      userId: first.userId,
      title: "Second page",
      slug: "second",
      now: NOW,
    });
    if (!second.ok) {
      throw new Error("Expected second page create to succeed");
    }

    await updateOwnedPageTitle(db, {
      pageId: second.pageId,
      userId: first.userId,
      title: "Second page",
      now: LATER,
    });

    const result = await listOwnedPages(db, { userId: first.userId });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.pages.map((page) => page.slug)).toEqual(["second", "first"]);
    expect(result.nextCursor).toBeNull();
    expect(result.pages[0]).toMatchObject({
      title: "Second page",
      status: "unpublished",
      publishedAt: null,
    });
  });

  it("breaks updatedAt ties deterministically by the unique id", async () => {
    const owner = await claimPage("asha@example.com", "asha", "Studio");
    for (let index = 0; index < 3; index += 1) {
      const created = await createOwnedPage(db, {
        userId: owner.userId,
        title: `Page ${index}`,
        slug: `tie-${index}`,
        now: NOW,
      });
      if (!created.ok) {
        throw new Error("Expected page create to succeed");
      }
    }

    const result = await listOwnedPages(db, { userId: owner.userId });
    if (!result.ok) {
      throw new Error("Expected list to succeed");
    }
    const allRows = await db
      .select({ id: schema.pages.id })
      .from(schema.pages)
      .where(eq(schema.pages.userId, owner.userId));
    // Every row shares the same updated_at, so the order is the id tie-breaker.
    const expected = [...allRows]
      .toSorted((left, right) => (left.id < right.id ? 1 : -1))
      .map((row) => row.id);
    expect(result.pages.map((page) => page.id)).toEqual(expected);
  });

  it("searches by title and slug before pagination and stays owner-scoped", async () => {
    const asha = await claimPage("asha@example.com", "studio", "Studio notes");
    await createOwnedPage(db, {
      userId: asha.userId,
      title: "Recipe log",
      slug: "cooking",
      now: NOW,
    });
    const ben = await claimPage("ben@example.com", "recipes", "Recipe log");

    const byTitle = await listOwnedPages(db, {
      userId: asha.userId,
      search: "recipe",
    });
    if (!byTitle.ok) {
      throw new Error("Expected search to succeed");
    }
    expect(byTitle.pages.map((page) => page.slug)).toEqual(["cooking"]);

    const bySlug = await listOwnedPages(db, {
      userId: asha.userId,
      search: "cook",
    });
    if (!bySlug.ok) {
      throw new Error("Expected search to succeed");
    }
    expect(bySlug.pages.map((page) => page.slug)).toEqual(["cooking"]);

    const bens = await listOwnedPages(db, {
      userId: ben.userId,
      search: "recipe",
    });
    if (!bens.ok) {
      throw new Error("Expected search to succeed");
    }
    expect(bens.pages.map((page) => page.slug)).toEqual(["recipes"]);
  });

  it("treats LIKE wildcards in the search as literal characters", async () => {
    const owner = await claimPage("asha@example.com", "asha", "Studio");
    await createOwnedPage(db, {
      userId: owner.userId,
      title: "100% fresh",
      slug: "fresh",
      now: NOW,
    });

    const result = await listOwnedPages(db, {
      userId: owner.userId,
      search: "100%",
    });
    if (!result.ok) {
      throw new Error("Expected search to succeed");
    }
    expect(result.pages.map((page) => page.slug)).toEqual(["fresh"]);
  });

  it("pages through the batch size with a keyset cursor and no overlap", async () => {
    const owner = await claimPage("asha@example.com", "asha", "Studio");
    for (let index = 0; index < limits.pages.batchSize + 2; index += 1) {
      const created = await createOwnedPage(db, {
        userId: owner.userId,
        title: `Batch page ${index}`,
        slug: `batch-${index}`,
        now: new Date(NOW.getTime() + index),
      });
      if (!created.ok) {
        throw new Error("Expected page create to succeed");
      }
    }

    const firstBatch = await listOwnedPages(db, { userId: owner.userId });
    if (!firstBatch.ok) {
      throw new Error("Expected list to succeed");
    }
    expect(firstBatch.pages).toHaveLength(limits.pages.batchSize);
    expect(firstBatch.nextCursor).not.toBeNull();

    const secondBatch = await listOwnedPages(db, {
      userId: owner.userId,
      cursor: firstBatch.nextCursor ?? undefined,
    });
    if (!secondBatch.ok) {
      throw new Error("Expected list to succeed");
    }
    // 1 claimed page + (batchSize + 2) created pages = batchSize + 3 total.
    expect(secondBatch.pages).toHaveLength(3);
    expect(secondBatch.nextCursor).toBeNull();

    const firstIds = new Set(firstBatch.pages.map((page) => page.id));
    for (const page of secondBatch.pages) {
      expect(firstIds.has(page.id)).toBe(false);
    }
    const allTitles = [...firstBatch.pages, ...secondBatch.pages].map(
      (page) => page.title,
    );
    // 1 claimed page + (batchSize + 2) created pages = batchSize + 3 total.
    expect(allTitles).toHaveLength(limits.pages.batchSize + 3);
  });

  it("rejects an opaque cursor that does not decode", async () => {
    const owner = await claimPage("asha@example.com", "asha", "Studio");
    await expect(
      listOwnedPages(db, {
        userId: owner.userId,
        cursor: "not-a-cursor",
      }),
    ).resolves.toStrictEqual({ ok: false, reason: "invalid_cursor" });
  });
});

describe("createOwnedPage — atomic title and slug claim (D234)", () => {
  it("stores the trimmed title and claims the slug with the row", async () => {
    const owner = await claimPage("asha@example.com", "asha", "Studio");
    const created = await createOwnedPage(db, {
      userId: owner.userId,
      title: "  Workshop notes  ",
      slug: "workshop",
      now: LATER,
    });
    expect(created).toMatchObject({ ok: true, slug: "workshop" });

    const [claim] = await db
      .select({ status: schema.slugClaims.status })
      .from(schema.slugClaims)
      .where(eq(schema.slugClaims.slug, "workshop"));
    expect(claim?.status).toBe("active");

    const metadata = await findOwnedPageById(db, {
      pageId: created.ok ? created.pageId : "",
      userId: owner.userId,
    });
    expect(metadata).toMatchObject({
      title: "Workshop notes",
      status: "unpublished",
      publishedAt: null,
      createdAt: LATER,
    });
  });

  it("refuses a taken slug without leaving a page row behind", async () => {
    const asha = await claimPage("asha@example.com", "asha", "Studio");
    const ben = await claimPage("ben@example.com", "ben", "Studio");

    const created = await createOwnedPage(db, {
      userId: asha.userId,
      title: "Copycat",
      slug: "ben",
      now: LATER,
    });
    expect(created).toStrictEqual({ ok: false, reason: "taken" });

    const ashaPages = await listOwnedPages(db, { userId: asha.userId });
    if (!ashaPages.ok) {
      throw new Error("Expected list to succeed");
    }
    expect(ashaPages.pages).toHaveLength(1);
    expect(ben.pageId).toBeTruthy();
  });

  it("refuses a slug still inside the cooldown window", async () => {
    const owner = await claimPage("asha@example.com", "asha", "Studio");
    const released = await deleteOwnedPagePermanently(db, {
      pageId: owner.pageId,
      userId: owner.userId,
      now: LATER,
    });
    expect(released).toBe("asha");

    const created = await createOwnedPage(db, {
      userId: owner.userId,
      title: "Reclaimed",
      slug: "asha",
      now: new Date(LATER.getTime() + 1000),
    });
    expect(created).toStrictEqual({ ok: false, reason: "cooldown" });
  });

  it("refuses blank and over-long titles without claiming anything", async () => {
    const owner = await claimPage("asha@example.com", "asha", "Studio");
    for (const title of ["", "   ", "t".repeat(limits.text.pageTitle + 1)]) {
      const created = await createOwnedPage(db, {
        userId: owner.userId,
        title,
        slug: "workshop",
        now: LATER,
      });
      expect(created).toStrictEqual({ ok: false, reason: "invalid_title" });
    }
    const ownerPages = await listOwnedPages(db, { userId: owner.userId });
    if (!ownerPages.ok) {
      throw new Error("Expected list to succeed");
    }
    expect(ownerPages.pages).toHaveLength(1);
  });
});

describe("duplicateOwnedPage — new identity, no inherited state (D234)", () => {
  it("creates a fresh unpublished row with the input title and slug", async () => {
    const source = await claimPage("asha@example.com", "source", "Source page");
    await updateOwnedPageTitle(db, {
      pageId: source.pageId,
      userId: source.userId,
      title: "Source page",
      now: LATER,
    });

    const duplicated = await duplicateOwnedPage(db, {
      sourcePageId: source.pageId,
      userId: source.userId,
      title: "Copy page",
      slug: "copy",
      now: LATER,
    });
    expect(duplicated).toMatchObject({ ok: true, slug: "copy" });
    if (!duplicated.ok) {
      return;
    }
    expect(duplicated.pageId).not.toBe(source.pageId);

    const metadata = await findOwnedPageById(db, {
      pageId: duplicated.pageId,
      userId: source.userId,
    });
    expect(metadata).toMatchObject({
      title: "Copy page",
      status: "unpublished",
      publishedAt: null,
    });

    const [sourceClaim] = await db
      .select({ pageId: schema.slugClaims.pageId })
      .from(schema.slugClaims)
      .where(eq(schema.slugClaims.slug, "source"));
    expect(sourceClaim?.pageId).toBe(source.pageId);
  });

  it("reports not_found for another owner's source page", async () => {
    const asha = await claimPage("asha@example.com", "asha", "Studio");
    const ben = await claimPage("ben@example.com", "ben", "Studio");

    const duplicated = await duplicateOwnedPage(db, {
      sourcePageId: asha.pageId,
      userId: ben.userId,
      title: "Stolen copy",
      slug: "stolen",
      now: LATER,
    });
    expect(duplicated).toStrictEqual({ ok: false, reason: "not_found" });
  });

  it("refuses a duplicate slug that is taken or cooling down", async () => {
    const asha = await claimPage("asha@example.com", "asha", "Studio");
    const ben = await claimPage("ben@example.com", "ben", "Studio");

    const taken = await duplicateOwnedPage(db, {
      sourcePageId: asha.pageId,
      userId: asha.userId,
      title: "Taken copy",
      slug: "ben",
      now: LATER,
    });
    expect(taken).toStrictEqual({ ok: false, reason: "taken" });

    const released = await deleteOwnedPagePermanently(db, {
      pageId: ben.pageId,
      userId: ben.userId,
      now: LATER,
    });
    expect(released).toBe("ben");
    const cooldown = await duplicateOwnedPage(db, {
      sourcePageId: asha.pageId,
      userId: asha.userId,
      title: "Cooldown copy",
      slug: "ben",
      now: new Date(LATER.getTime() + 1000),
    });
    expect(cooldown).toStrictEqual({ ok: false, reason: "cooldown" });
  });
});

describe("deleteOwnedPagePermanently — hard delete and cooldown (D234, D191)", () => {
  it("removes the row, releases the slug to cooldown and returns it", async () => {
    const owner = await claimPage("asha@example.com", "asha", "Studio");
    const released = await deleteOwnedPagePermanently(db, {
      pageId: owner.pageId,
      userId: owner.userId,
      now: LATER,
    });
    expect(released).toBe("asha");

    const metadata = await findOwnedPageById(db, {
      pageId: owner.pageId,
      userId: owner.userId,
    });
    expect(metadata).toBeUndefined();

    const [claim] = await db
      .select({
        status: schema.slugClaims.status,
        pageId: schema.slugClaims.pageId,
        reusableAt: schema.slugClaims.reusableAt,
      })
      .from(schema.slugClaims)
      .where(eq(schema.slugClaims.slug, "asha"));
    expect(claim).toMatchObject({
      status: "cooldown",
      pageId: null,
      reusableAt: new Date(
        LATER.getTime() + limits.auth.slugCooldownDays * 86_400_000,
      ),
    });
  });

  it("is owner-scoped: another owner's delete reports nothing", async () => {
    const asha = await claimPage("asha@example.com", "asha", "Studio");
    const ben = await claimPage("ben@example.com", "ben", "Studio");

    const released = await deleteOwnedPagePermanently(db, {
      pageId: asha.pageId,
      userId: ben.userId,
      now: LATER,
    });
    expect(released).toBeUndefined();

    const metadata = await findOwnedPageById(db, {
      pageId: asha.pageId,
      userId: asha.userId,
    });
    expect(metadata).toBeDefined();
  });
});
