/**
 * Real Postgres 18 contract for T07.03 short links: unique-namespace code
 * allocation with collision retry (including retired reservations), publish
 * target sync without touching drafts, stable-code revival, safety evidence
 * transitions, additive click totals and hard-deletion residue.
 */
import { and, eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { limits } from "@saas/config/limits";
import {
  addClickCounts,
  claimInitialPageSlug,
  findOwnedShortLinkForBlock,
  findShortLinkForRedirectByCode,
  findShortLinkForRedirectById,
  hardDeleteClaimedUser,
  recordShortLinkSafetyVerdict,
  schema,
  syncPublishedShortLinks,
  type SyncPublishedShortLinksResult,
} from "../index";
import { authSchema } from "../auth-schema";
import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

const NOW = new Date("2026-12-14T10:00:00.000Z");
const LATER = new Date("2026-12-14T16:00:00.000Z");
const HOUR = new Date("2026-12-14T10:00:00.000Z");
const NEXT_HOUR = new Date("2026-12-14T11:00:00.000Z");
const ALLOW_VERDICT_MS =
  limits.shortLinks.safetyAllowVerdictHours * 60 * 60 * 1000;
const BLOCK_A = "01980000-0000-7000-8000-0000000000a1";
const BLOCK_B = "01980000-0000-7000-8000-0000000000b1";

function allowExpiry(checkedAt: Date): Date {
  return new Date(checkedAt.getTime() + ALLOW_VERDICT_MS);
}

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
}

async function seedPage(email: string, slug: string): Promise<SeededPage> {
  const userId = await insertUser(email);
  const claim = await claimInitialPageSlug(db, {
    userId,
    slug,
    now: NOW,
  });
  if (!claim.ok) {
    throw new Error("Expected page slug claim");
  }
  const [revision] = await db
    .insert(schema.pageRevisions)
    .values({
      pageId: claim.pageId,
      userId,
      revisionNumber: 1,
      document: { schemaVersion: 1 },
      contentHash: `hash-${slug}`,
      createdAt: NOW,
    })
    .returning({ id: schema.pageRevisions.id });
  if (revision === undefined) {
    throw new Error("Expected inserted page revision");
  }
  await db
    .update(schema.pages)
    .set({
      status: "live",
      publishedAt: NOW,
      publishedVersionId: revision.id,
    })
    .where(eq(schema.pages.id, claim.pageId));
  return { userId, pageId: claim.pageId };
}

function codeSource(codes: readonly string[]): () => string {
  let index = 0;
  return () => {
    const code = codes[index];
    index += 1;
    if (code === undefined) {
      throw new Error("Unexpected code request");
    }
    return code;
  };
}

async function sync(
  page: SeededPage,
  links: readonly {
    blockId: string;
    targetUrl: string;
    enabled: boolean;
  }[],
  codes: readonly string[],
): Promise<Extract<SyncPublishedShortLinksResult, { ok: true }>> {
  const result = await syncPublishedShortLinks(db, {
    userId: page.userId,
    pageId: page.pageId,
    links,
    generateCode: codeSource(codes),
    now: LATER,
  });
  if (!result.ok) {
    throw new Error(`Expected sync to succeed: ${result.reason}`);
  }
  return result;
}

async function allow(
  linkId: string,
  checkedUrl: string,
  checkedAt = NOW,
): Promise<void> {
  await expect(
    recordShortLinkSafetyVerdict(db, {
      linkId,
      verdict: "allow",
      checkedUrl,
      checkedAt,
    }),
  ).resolves.toBe(true);
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});

describe("short-link allocation", () => {
  it("allocates an 8-character code once per page block and returns the live record", async () => {
    const page = await seedPage("asha@example.com", "asha");
    const result = await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      ["aaaaaaaa"],
    );

    expect(result.links).toStrictEqual([
      {
        blockId: BLOCK_A,
        code: "aaaaaaaa",
        targetUrl: "https://example.com/a",
        status: "active",
      },
    ]);
    const record = await findShortLinkForRedirectByCode(db, "aaaaaaaa");
    expect(record).toMatchObject({
      userId: page.userId,
      pageId: page.pageId,
      blockId: BLOCK_A,
      code: "aaaaaaaa",
      targetUrl: "https://example.com/a",
      status: "active",
      safetyStatus: "unknown",
      pageStatus: "live",
      pagePublishedAt: NOW,
      ownerBanned: false,
    });
    expect(
      await findShortLinkForRedirectByCode(db, "zzzzzzzz"),
    ).toBeUndefined();
  });

  it("retries collisions in the unique namespace and rolls back on exhaustion", async () => {
    const page = await seedPage("asha@example.com", "asha");
    await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      ["aaaaaaaa"],
    );

    const collided = await syncPublishedShortLinks(db, {
      userId: page.userId,
      pageId: page.pageId,
      links: [
        { blockId: BLOCK_B, targetUrl: "https://example.com/b", enabled: true },
      ],
      generateCode: codeSource(["aaaaaaaa", "bbbbbbbb"]),
      now: LATER,
    });
    expect(collided).toStrictEqual({
      ok: true,
      links: [
        {
          blockId: BLOCK_B,
          code: "bbbbbbbb",
          targetUrl: "https://example.com/b",
          status: "active",
        },
      ],
    });

    const third = await seedPage("ben@example.com", "ben");
    const exhausted = await syncPublishedShortLinks(db, {
      userId: third.userId,
      pageId: third.pageId,
      links: [
        { blockId: BLOCK_A, targetUrl: "https://example.com/c", enabled: true },
      ],
      generateCode: codeSource(["aaaaaaaa", "bbbbbbbb", "aaaaaaaa"]),
      maxAllocationAttempts: 3,
      now: LATER,
    });
    expect(exhausted).toStrictEqual({
      ok: false,
      reason: "allocation_exhausted",
    });
    expect(await db.select().from(schema.shortLink)).toHaveLength(2);
    const reservations = await db
      .select({ code: schema.shortCodeReservations.code })
      .from(schema.shortCodeReservations);
    expect(reservations.map((row) => row.code).toSorted()).toEqual([
      "aaaaaaaa",
      "bbbbbbbb",
    ]);
  });

  it("retries against a retired code reservation after hard deletion", async () => {
    const original = await seedPage("asha@example.com", "asha");
    await sync(
      original,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      ["aaaaaaaa"],
    );
    const link = await findShortLinkForRedirectByCode(db, "aaaaaaaa");
    if (link === undefined) {
      throw new Error("Expected link");
    }
    await allow(link.id, "https://example.com/a");
    await addClickCounts(db, [
      { linkId: link.id, period: HOUR, source: "direct", count: 2 },
    ]);

    await db
      .update(schema.user)
      .set({
        deletionRequestedAt: new Date("2026-12-12T00:00:00.000Z"),
        deletionScheduledFor: new Date("2026-12-13T00:00:00.000Z"),
        deletionClaimedAt: NOW,
      })
      .where(eq(schema.user.id, original.userId));
    await hardDeleteClaimedUser(db, {
      userId: original.userId,
      cooldownDays: limits.auth.slugCooldownDays,
      now: NOW,
    });

    expect(
      await findShortLinkForRedirectByCode(db, "aaaaaaaa"),
    ).toBeUndefined();
    expect(
      await db
        .select()
        .from(schema.shortLink)
        .where(eq(schema.shortLink.userId, original.userId)),
    ).toEqual([]);
    expect(await db.select().from(schema.clickCount)).toEqual([]);
    const reservations = await db
      .select()
      .from(schema.shortCodeReservations)
      .where(eq(schema.shortCodeReservations.code, "aaaaaaaa"));
    expect(reservations).toHaveLength(1);
    expect(Object.keys(reservations[0] ?? {}).toSorted()).toEqual([
      "code",
      "reservedAt",
    ]);

    const next = await seedPage("ben@example.com", "ben");
    const reissued = await sync(
      next,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/b", enabled: true }],
      ["aaaaaaaa", "bbbbbbbb"],
    );
    expect(reissued.links[0]?.code).toBe("bbbbbbbb");
    expect(await findShortLinkForRedirectByCode(db, "bbbbbbbb")).toBeDefined();
  });

  it("rolls back earlier links and reservations when a later link exhausts allocation", async () => {
    const seed = await seedPage("asha@example.com", "asha");
    await sync(
      seed,
      [
        { blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true },
        { blockId: BLOCK_B, targetUrl: "https://example.com/b", enabled: true },
      ],
      ["aaaaaaaa", "bbbbbbbb"],
    );

    const target = await seedPage("ben@example.com", "ben");
    const result = await syncPublishedShortLinks(db, {
      userId: target.userId,
      pageId: target.pageId,
      links: [
        { blockId: BLOCK_A, targetUrl: "https://example.com/x", enabled: true },
        { blockId: BLOCK_B, targetUrl: "https://example.com/y", enabled: true },
      ],
      generateCode: codeSource(["cccccccc", "aaaaaaaa", "bbbbbbbb"]),
      maxAllocationAttempts: 2,
      now: LATER,
    });
    expect(result).toStrictEqual({
      ok: false,
      reason: "allocation_exhausted",
    });
    expect(
      await db
        .select()
        .from(schema.shortLink)
        .where(eq(schema.shortLink.pageId, target.pageId)),
    ).toEqual([]);
    const reservations = await db
      .select({ code: schema.shortCodeReservations.code })
      .from(schema.shortCodeReservations);
    expect(reservations.map((row) => row.code).toSorted()).toEqual([
      "aaaaaaaa",
      "bbbbbbbb",
    ]);
  });

  it("throws into a caller transaction on exhaustion so publication rolls back atomically", async () => {
    const seed = await seedPage("asha@example.com", "asha");
    await sync(
      seed,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      ["aaaaaaaa"],
    );
    const target = await seedPage("ben@example.com", "ben");
    await db
      .update(schema.pages)
      .set({ status: "unpublished", publishedAt: null })
      .where(eq(schema.pages.id, target.pageId));

    await expect(
      db.transaction(async (tx) => {
        await tx
          .update(schema.pages)
          .set({ status: "live", publishedAt: LATER })
          .where(eq(schema.pages.id, target.pageId));
        await syncPublishedShortLinks(tx, {
          userId: target.userId,
          pageId: target.pageId,
          links: [
            {
              blockId: BLOCK_A,
              targetUrl: "https://example.com/z",
              enabled: true,
            },
          ],
          generateCode: codeSource(["aaaaaaaa"]),
          maxAllocationAttempts: 1,
          now: LATER,
        });
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const [page] = await db
      .select({
        status: schema.pages.status,
        publishedAt: schema.pages.publishedAt,
      })
      .from(schema.pages)
      .where(eq(schema.pages.id, target.pageId));
    expect(page).toStrictEqual({ status: "unpublished", publishedAt: null });
    expect(
      await db
        .select()
        .from(schema.shortLink)
        .where(eq(schema.shortLink.pageId, target.pageId)),
    ).toEqual([]);
  });

  it("returns not_found and writes nothing for another owner's page", async () => {
    const owner = await seedPage("asha@example.com", "asha");
    const other = await insertUser("ben@example.com", "Ben");
    const result = await syncPublishedShortLinks(db, {
      userId: other,
      pageId: owner.pageId,
      links: [
        { blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true },
      ],
      generateCode: () => "aaaaaaaa",
      now: LATER,
    });
    expect(result).toStrictEqual({ ok: false, reason: "not_found" });
    expect(await db.select().from(schema.shortLink)).toEqual([]);
    expect(await db.select().from(schema.shortCodeReservations)).toEqual([]);
  });
});

describe("owner-scoped block short-link lookup (T07.07)", () => {
  it("returns only the owner's active link for the exact page and block", async () => {
    const owner = await seedPage("owner@example.com", "owner");
    const other = await seedPage("other@example.com", "other");
    await sync(
      owner,
      [
        { blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true },
        { blockId: BLOCK_B, targetUrl: "https://example.com/b", enabled: true },
      ],
      ["aaaaaaaa", "bbbbbbbb"],
    );
    await sync(
      other,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/x", enabled: true }],
      ["cccccccc"],
    );

    const found = await findOwnedShortLinkForBlock(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      blockId: BLOCK_A,
    });
    expect(found).toMatchObject({
      userId: owner.userId,
      pageId: owner.pageId,
      blockId: BLOCK_A,
      code: "aaaaaaaa",
      targetUrl: "https://example.com/a",
      status: "active",
    });
    expect(
      await findOwnedShortLinkForBlock(db, {
        userId: owner.userId,
        pageId: owner.pageId,
        blockId: "01980000-0000-7000-8000-0000000000ff",
      }),
    ).toBeUndefined();
    expect(
      await findOwnedShortLinkForBlock(db, {
        userId: owner.userId,
        pageId: other.pageId,
        blockId: BLOCK_A,
      }),
    ).toBeUndefined();
    expect(
      await findOwnedShortLinkForBlock(db, {
        userId: other.userId,
        pageId: owner.pageId,
        blockId: BLOCK_A,
      }),
    ).toBeUndefined();
    expect(
      await findOwnedShortLinkForBlock(db, {
        userId: other.userId,
        pageId: other.pageId,
        blockId: BLOCK_A,
      }),
    ).toMatchObject({ code: "cccccccc" });
  });

  it("returns no code for a disabled link and revives the same code when active again", async () => {
    const owner = await seedPage("owner@example.com", "owner");
    await sync(
      owner,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      ["aaaaaaaa"],
    );
    await sync(
      owner,
      [
        {
          blockId: BLOCK_A,
          targetUrl: "https://example.com/a",
          enabled: false,
        },
      ],
      [],
    );
    expect(
      await findOwnedShortLinkForBlock(db, {
        userId: owner.userId,
        pageId: owner.pageId,
        blockId: BLOCK_A,
      }),
    ).toBeUndefined();

    await sync(
      owner,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/b", enabled: true }],
      [],
    );
    expect(
      await findOwnedShortLinkForBlock(db, {
        userId: owner.userId,
        pageId: owner.pageId,
        blockId: BLOCK_A,
      }),
    ).toMatchObject({
      code: "aaaaaaaa",
      targetUrl: "https://example.com/b",
      status: "active",
    });
  });
});

describe("publish target sync", () => {
  it("keeps the live target when a draft edit is not published", async () => {
    const page = await seedPage("asha@example.com", "asha");
    await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      ["aaaaaaaa"],
    );
    const record = await findShortLinkForRedirectByCode(db, "aaaaaaaa");
    if (record === undefined) {
      throw new Error("Expected link");
    }
    await allow(record.id, "https://example.com/a");

    // Saving B as a draft never calls the publish-time sync seam.
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      targetUrl: "https://example.com/a",
      safetyStatus: "allow",
    });

    const published = await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/b", enabled: true }],
      [],
    );
    expect(published.links).toStrictEqual([
      {
        blockId: BLOCK_A,
        code: "aaaaaaaa",
        targetUrl: "https://example.com/b",
        status: "active",
      },
    ]);
    const switched = await findShortLinkForRedirectByCode(db, "aaaaaaaa");
    expect(switched).toMatchObject({
      id: record.id,
      targetUrl: "https://example.com/b",
      safetyStatus: "unknown",
      safetyCheckedUrl: null,
      safetyCheckedAt: null,
      safetyExpiresAt: null,
    });
    // The identity cache's follow-up read sees the switched target too.
    expect(
      await findShortLinkForRedirectById(db, record.id, "aaaaaaaa"),
    ).toEqual(switched);
    expect(
      await findShortLinkForRedirectById(db, record.id, "bbbbbbbb"),
    ).toBeUndefined();
  });

  it("keeps safety evidence for an unchanged target and resets it on change", async () => {
    const page = await seedPage("asha@example.com", "asha");
    await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      ["aaaaaaaa"],
    );
    const link = await findShortLinkForRedirectByCode(db, "aaaaaaaa");
    if (link === undefined) {
      throw new Error("Expected link");
    }
    await allow(link.id, "https://example.com/a");

    await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      [],
    );
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      safetyStatus: "allow",
      safetyCheckedUrl: "https://example.com/a",
      safetyExpiresAt: allowExpiry(NOW),
    });

    await allow(link.id, "https://example.com/a", LATER);
    await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/b", enabled: true }],
      [],
    );
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      safetyStatus: "unknown",
      safetyCheckedUrl: null,
    });
  });

  it("disables absent or explicit disabled links and revives the original code", async () => {
    const page = await seedPage("asha@example.com", "asha");
    await sync(
      page,
      [
        { blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true },
        { blockId: BLOCK_B, targetUrl: "https://example.com/b", enabled: true },
      ],
      ["aaaaaaaa", "bbbbbbbb"],
    );
    const linkA = await findShortLinkForRedirectByCode(db, "aaaaaaaa");
    if (linkA === undefined) {
      throw new Error("Expected link A");
    }
    await allow(linkA.id, "https://example.com/a");

    const disabled = await sync(
      page,
      [
        { blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true },
        {
          blockId: BLOCK_B,
          targetUrl: "https://example.com/b",
          enabled: false,
        },
      ],
      [],
    );
    expect(disabled.links).toStrictEqual([
      {
        blockId: BLOCK_A,
        code: "aaaaaaaa",
        targetUrl: "https://example.com/a",
        status: "active",
      },
      {
        blockId: BLOCK_B,
        code: "bbbbbbbb",
        targetUrl: "https://example.com/b",
        status: "disabled",
      },
    ]);
    expect(await findShortLinkForRedirectByCode(db, "bbbbbbbb")).toMatchObject({
      status: "disabled",
    });

    const absent = await sync(page, [], []);
    expect(absent.links).toEqual([]);
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      status: "disabled",
      safetyStatus: "allow",
    });

    const revived = await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      [],
    );
    expect(revived.links).toStrictEqual([
      {
        blockId: BLOCK_A,
        code: "aaaaaaaa",
        targetUrl: "https://example.com/a",
        status: "active",
      },
    ]);
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      id: linkA.id,
      code: "aaaaaaaa",
      status: "active",
      safetyStatus: "allow",
      safetyCheckedUrl: "https://example.com/a",
    });
    expect(await db.select().from(schema.shortCodeReservations)).toHaveLength(
      2,
    );
  });

  it("leaves another page's links alone when syncing one page", async () => {
    const owner = await seedPage("asha@example.com", "asha");
    const second = await claimInitialPageSlug(db, {
      userId: owner.userId,
      slug: "second",
      now: NOW,
    });
    if (!second.ok) {
      throw new Error("Expected second page");
    }
    const secondPage = { userId: owner.userId, pageId: second.pageId };
    const [secondRevision] = await db
      .insert(schema.pageRevisions)
      .values({
        pageId: second.pageId,
        userId: owner.userId,
        revisionNumber: 1,
        document: { schemaVersion: 1 },
        contentHash: "hash-second",
        createdAt: NOW,
      })
      .returning({ id: schema.pageRevisions.id });
    if (secondRevision === undefined) {
      throw new Error("Expected second page revision");
    }
    await db
      .update(schema.pages)
      .set({
        status: "live",
        publishedAt: NOW,
        publishedVersionId: secondRevision.id,
      })
      .where(eq(schema.pages.id, second.pageId));
    await sync(
      owner,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      ["aaaaaaaa"],
    );
    await sync(
      secondPage,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/c", enabled: true }],
      ["cccccccc"],
    );
    await sync(owner, [], []);
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      status: "disabled",
    });
    expect(await findShortLinkForRedirectByCode(db, "cccccccc")).toMatchObject({
      status: "active",
    });
  });
});

describe("safety verdicts and redirect lookup", () => {
  it("records allow/blocked verdicts with computed expiry, never clears a block implicitly and honors clearBlock", async () => {
    const page = await seedPage("asha@example.com", "asha");
    await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      ["aaaaaaaa"],
    );
    const link = await findShortLinkForRedirectByCode(db, "aaaaaaaa");
    if (link === undefined) {
      throw new Error("Expected link");
    }

    await expect(
      recordShortLinkSafetyVerdict(db, {
        linkId: "01980000-0000-7000-8000-000000000099",
        verdict: "blocked",
        checkedUrl: "https://example.com/a",
        checkedAt: NOW,
      }),
    ).resolves.toBe(false);
    await expect(
      recordShortLinkSafetyVerdict(db, {
        linkId: link.id,
        verdict: "allow",
        checkedUrl: "https://example.com/other",
        checkedAt: NOW,
      }),
    ).resolves.toBe(false);

    await allow(link.id, "https://example.com/a", NOW);
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      safetyStatus: "allow",
      safetyCheckedUrl: "https://example.com/a",
      safetyCheckedAt: NOW,
      safetyExpiresAt: allowExpiry(NOW),
    });

    await expect(
      recordShortLinkSafetyVerdict(db, {
        linkId: link.id,
        verdict: "blocked",
        checkedUrl: "https://example.com/a",
        checkedAt: NOW,
      }),
    ).resolves.toBe(true);
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      safetyStatus: "blocked",
      safetyCheckedUrl: "https://example.com/a",
      safetyCheckedAt: NOW,
      safetyExpiresAt: null,
    });

    await expect(
      recordShortLinkSafetyVerdict(db, {
        linkId: link.id,
        verdict: "allow",
        checkedUrl: "https://example.com/a",
        checkedAt: LATER,
      }),
    ).resolves.toBe(false);
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      safetyStatus: "blocked",
      safetyExpiresAt: null,
    });

    // A late allow decision older than this flag cannot clear it.
    await expect(
      recordShortLinkSafetyVerdict(db, {
        linkId: link.id,
        verdict: "allow",
        checkedUrl: "https://example.com/a",
        checkedAt: new Date(NOW.getTime() - 60_000),
        clearBlock: true,
      }),
    ).resolves.toBe(false);
    // A decision for a different destination cannot clear or replace evidence.
    await expect(
      recordShortLinkSafetyVerdict(db, {
        linkId: link.id,
        verdict: "allow",
        checkedUrl: "https://example.com/other",
        checkedAt: LATER,
        clearBlock: true,
      }),
    ).resolves.toBe(false);

    await expect(
      recordShortLinkSafetyVerdict(db, {
        linkId: link.id,
        verdict: "allow",
        checkedUrl: "https://example.com/a",
        checkedAt: LATER,
        clearBlock: true,
      }),
    ).resolves.toBe(true);
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      safetyStatus: "allow",
      safetyCheckedUrl: "https://example.com/a",
      safetyCheckedAt: LATER,
      safetyExpiresAt: allowExpiry(LATER),
    });

    await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/b", enabled: true }],
      [],
    );
    await expect(
      recordShortLinkSafetyVerdict(db, {
        linkId: link.id,
        verdict: "allow",
        checkedUrl: "https://example.com/a",
        checkedAt: new Date(LATER.getTime() + 60_000),
      }),
    ).resolves.toBe(false);
    await expect(
      recordShortLinkSafetyVerdict(db, {
        linkId: link.id,
        verdict: "blocked",
        checkedUrl: "https://example.com/a",
        checkedAt: new Date(LATER.getTime() + 60_000),
      }),
    ).resolves.toBe(false);
  });

  it("carries the current page state and owner ban on redirect lookups", async () => {
    const page = await seedPage("asha@example.com", "asha");
    await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      ["aaaaaaaa"],
    );
    const link = await findShortLinkForRedirectByCode(db, "aaaaaaaa");
    if (link === undefined) {
      throw new Error("Expected link");
    }

    await db
      .update(schema.pages)
      .set({ status: "unpublished", publishedAt: null })
      .where(eq(schema.pages.id, page.pageId));
    await db
      .update(schema.user)
      .set({ banned: true })
      .where(eq(schema.user.id, page.userId));

    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      status: "active",
      pageStatus: "unpublished",
      pagePublishedAt: null,
      ownerBanned: true,
    });
  });

  it("reflects an active operator page suspension and clears it once lifted", async () => {
    const page = await seedPage("asha@example.com", "asha");
    await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      ["aaaaaaaa"],
    );
    const link = await findShortLinkForRedirectByCode(db, "aaaaaaaa");
    if (link === undefined) {
      throw new Error("Expected link");
    }
    await allow(link.id, "https://example.com/a");

    // A lifted historical suspension does not suppress the redirect.
    await db.insert(schema.pageSuspensions).values({
      pageId: page.pageId,
      reason: "Earlier report resolved",
      createdAt: NOW,
      liftedAt: NOW,
    });
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      pageSuspended: false,
    });
    expect(
      await findShortLinkForRedirectById(db, link.id, "aaaaaaaa"),
    ).toMatchObject({ pageSuspended: false });

    // One active suspension suppresses both code and identity-cache lookups.
    await db.insert(schema.pageSuspensions).values({
      pageId: page.pageId,
      reason: "Confirmed prohibited content",
      createdAt: LATER,
    });
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      status: "active",
      safetyStatus: "allow",
      pageSuspended: true,
    });
    expect(
      await findShortLinkForRedirectById(db, link.id, "aaaaaaaa"),
    ).toMatchObject({ pageSuspended: true });

    // Lifting the active row restores the same code without touching the link.
    await db
      .update(schema.pageSuspensions)
      .set({ liftedAt: LATER, liftedByUserId: page.userId })
      .where(
        and(
          eq(schema.pageSuspensions.pageId, page.pageId),
          isNull(schema.pageSuspensions.liftedAt),
        ),
      );
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      id: link.id,
      status: "active",
      pageSuspended: false,
    });
  });

  it("rejects a malformed safety row at the database level", async () => {
    const page = await seedPage("asha@example.com", "asha");
    await sync(
      page,
      [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
      ["aaaaaaaa"],
    );
    await expect(
      db
        .update(schema.shortLink)
        .set({ safetyStatus: "allow" })
        .where(eq(schema.shortLink.pageId, page.pageId)),
    ).rejects.toMatchObject({ cause: { code: "23514" } });
    await expect(
      db
        .update(schema.shortLink)
        .set({
          safetyStatus: "blocked",
          safetyCheckedUrl: "https://example.com/a",
        })
        .where(eq(schema.shortLink.pageId, page.pageId)),
    ).rejects.toMatchObject({ cause: { code: "23514" } });
  });
});

async function seedLink(): Promise<string> {
  const page = await seedPage("asha@example.com", "asha");
  await sync(
    page,
    [{ blockId: BLOCK_A, targetUrl: "https://example.com/a", enabled: true }],
    ["aaaaaaaa"],
  );
  const link = await findShortLinkForRedirectByCode(db, "aaaaaaaa");
  if (link === undefined) {
    throw new Error("Expected link");
  }
  return link.id;
}

describe("additive click totals", () => {
  it("adds counts to existing buckets and ignores deleted links and invalid rows", async () => {
    const linkId = await seedLink();
    await expect(
      addClickCounts(db, [
        { linkId, period: HOUR, source: "instagram", count: 2 },
        { linkId, period: HOUR, source: "direct", count: 1 },
      ]),
    ).resolves.toStrictEqual({ entries: 2, clicks: 3 });
    await expect(
      addClickCounts(db, [
        { linkId, period: HOUR, source: "instagram", count: 3 },
        { linkId, period: NEXT_HOUR, source: "instagram", count: 1 },
      ]),
    ).resolves.toStrictEqual({ entries: 2, clicks: 4 });

    const rows = await db
      .select({
        period: schema.clickCount.period,
        source: schema.clickCount.source,
        count: schema.clickCount.count,
      })
      .from(schema.clickCount)
      .where(eq(schema.clickCount.linkId, linkId))
      .orderBy(schema.clickCount.period, schema.clickCount.source);
    expect(rows).toStrictEqual([
      { period: HOUR, source: "direct", count: 1 },
      { period: HOUR, source: "instagram", count: 5 },
      { period: NEXT_HOUR, source: "instagram", count: 1 },
    ]);

    const missing = "01980000-0000-7000-8000-000000000088";
    await expect(
      addClickCounts(db, [
        { linkId: missing, period: HOUR, source: "direct", count: 5 },
      ]),
    ).resolves.toStrictEqual({ entries: 0, clicks: 0 });
    await expect(
      addClickCounts(db, [
        { linkId, period: new Date("not-a-date"), source: "direct", count: 1 },
        { linkId, period: HOUR, source: "direct", count: 0 },
        { linkId, period: HOUR, source: "direct", count: -2 },
        { linkId, period: HOUR, source: "direct", count: 1.5 },
      ]),
    ).resolves.toStrictEqual({ entries: 0, clicks: 0 });
    await expect(addClickCounts(db, [])).resolves.toStrictEqual({
      entries: 0,
      clicks: 0,
    });
  });

  it("merges duplicate buckets before one additive upsert", async () => {
    const linkId = await seedLink();
    await addClickCounts(db, [
      { linkId, period: HOUR, source: "qr", count: 1 },
    ]);
    await expect(
      addClickCounts(db, [
        { linkId, period: HOUR, source: "qr", count: 2 },
        { linkId, period: HOUR, source: "qr", count: 4 },
      ]),
    ).resolves.toStrictEqual({ entries: 1, clicks: 6 });
    const [row] = await db
      .select({ count: schema.clickCount.count })
      .from(schema.clickCount)
      .where(
        and(
          eq(schema.clickCount.linkId, linkId),
          eq(schema.clickCount.period, HOUR),
          eq(schema.clickCount.source, "qr"),
        ),
      );
    expect(row?.count).toBe(7);
  });

  it("rejects negative stored totals at the database level", async () => {
    const linkId = await seedLink();
    await addClickCounts(db, [
      { linkId, period: HOUR, source: "direct", count: 1 },
    ]);
    await expect(
      db.execute(
        sql`update "click_count" set "count" = -1 where "link_id" = ${linkId}`,
      ),
    ).rejects.toMatchObject({ cause: { code: "23514" } });
  });
});
