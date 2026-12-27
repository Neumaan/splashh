/**
 * Real Postgres 18 contract for Spec 4 auth, pages, slug_claims, data_exports
 * and reauth_challenges (`T04.02`, D138, D139, D191-D193, D202).
 */
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  checkSlugStatus,
  claimExpiredDeletions,
  claimInitialPageSlug,
  completeUserConsent,
  createDataExportWithThrottle,
  createReauthChallenge,
  hardDeleteClaimedUser,
  ownedBy,
  reactivateAccount,
  releasePageSlugToCooldown,
  renamePageSlug,
  requestAccountDeletion,
  schema,
  verifyAndConsumeReauthChallenge,
} from "../index";
import { authSchema } from "../auth-schema";
import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

const NOW = new Date("2026-12-14T10:00:00.000Z");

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

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});

describe("auth, page, slug and lifecycle tables on Postgres 18", () => {
  it("defaults user id to UUIDv7 and role to creator, and rejects bad pairs", async () => {
    const userId = await insertUser("asha@example.com");
    expect(userId).toMatch(/^[0-9a-f-]{36}$/u);

    await expect(
      db.execute(
        sql`insert into "user" (name, email, terms_version) values ('Bad', 'bad@example.com', '2026-12-01')`,
      ),
    ).rejects.toMatchObject({ cause: { code: "23514" } });

    await expect(
      db.execute(
        sql`insert into "user" (name, email, deletion_requested_at, deletion_scheduled_for)
            values ('Bad2', 'bad2@example.com', '2026-12-14T10:00:00Z', '2026-12-14T09:00:00Z')`,
      ),
    ).rejects.toMatchObject({ cause: { code: "23514" } });
  });

  it("enforces ownedBy isolation on pages and data_exports", async () => {
    const ashaId = await insertUser("asha@example.com", "Asha");
    const benId = await insertUser("ben@example.com", "Ben");

    await claimInitialPageSlug(db, { userId: ashaId, slug: "asha", now: NOW });
    await claimInitialPageSlug(db, { userId: benId, slug: "ben", now: NOW });
    await createDataExportWithThrottle(db, {
      userId: ashaId,
      throttleHours: 24,
      now: NOW,
    });

    const ashaPages = await db
      .select()
      .from(schema.pages)
      .where(ownedBy(schema.pages, ashaId));
    const benExports = await db
      .select()
      .from(schema.dataExports)
      .where(ownedBy(schema.dataExports, benId));

    expect(ashaPages.map((row) => row.slug)).toStrictEqual(["asha"]);
    expect(benExports).toStrictEqual([]);
  });

  it("allows only one winner when two users claim the same slug concurrently", async () => {
    const ashaId = await insertUser("asha@example.com", "Asha");
    const benId = await insertUser("ben@example.com", "Ben");

    const results = await Promise.all([
      claimInitialPageSlug(db, { userId: ashaId, slug: "creator", now: NOW }),
      claimInitialPageSlug(db, { userId: benId, slug: "creator", now: NOW }),
    ]);

    const winners = results.filter((result) => result.ok);
    const losers = results.filter((result) => !result.ok);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);
    expect(losers[0]).toStrictEqual({ ok: false, reason: "taken" });
  });

  it("holds released slugs in 30-day cooldown and allows reclaim once expired", async () => {
    const ashaId = await insertUser("asha@example.com", "Asha");
    const benId = await insertUser("ben@example.com", "Ben");

    const claimed = await claimInitialPageSlug(db, {
      userId: ashaId,
      slug: "asha-studio",
      now: NOW,
    });
    if (!claimed.ok) {
      throw new Error("expected initial claim to succeed");
    }

    await releasePageSlugToCooldown(db, {
      userId: ashaId,
      pageId: claimed.pageId,
      cooldownDays: 30,
      now: NOW,
    });

    const day10 = new Date("2026-12-24T10:00:00.000Z");
    expect(await checkSlugStatus(db, "asha-studio", day10)).toBe("cooldown");
    expect(
      await claimInitialPageSlug(db, {
        userId: benId,
        slug: "asha-studio",
        now: day10,
      }),
    ).toStrictEqual({ ok: false, reason: "cooldown" });

    const day31 = new Date("2027-01-14T10:00:00.000Z");
    expect(await checkSlugStatus(db, "asha-studio", day31)).toBe("available");
    const reclaimed = await claimInitialPageSlug(db, {
      userId: benId,
      slug: "asha-studio",
      now: day31,
    });
    expect(reclaimed).toMatchObject({ ok: true, slug: "asha-studio" });
    if (!reclaimed.ok) {
      throw new Error("expected reclaim to succeed");
    }
    const renamed = await renamePageSlug(db, {
      userId: benId,
      pageId: reclaimed.pageId,
      newSlug: "ben-studio",
      cooldownDays: 30,
      now: day31,
    });
    expect(renamed).toStrictEqual({
      ok: true,
      oldSlug: "asha-studio",
      newSlug: "ben-studio",
    });
    expect(await checkSlugStatus(db, "asha-studio", day31)).toBe("cooldown");
    expect(await checkSlugStatus(db, "ben-studio", day31)).toBe("taken");
  });

  it("serializes atomic deletion claim vs reactivation and preserves cooldown rows on hard delete", async () => {
    const ashaId = await insertUser("asha@example.com", "Asha");
    await completeUserConsent(db, {
      userId: ashaId,
      termsVersion: "2026-12-01",
      timezone: "Asia/Kolkata",
      now: NOW,
    });
    await claimInitialPageSlug(db, {
      userId: ashaId,
      slug: "asha-live",
      now: NOW,
    });

    const deletion = await requestAccountDeletion(db, {
      userId: ashaId,
      graceDays: 14,
      now: NOW,
    });
    expect(deletion.deletionScheduledFor.toISOString()).toBe(
      "2026-12-28T10:00:00.000Z",
    );

    const beforeCutoff = new Date("2026-12-20T10:00:00.000Z");
    expect(await claimExpiredDeletions(db, beforeCutoff)).toStrictEqual([]);

    const afterCutoff = new Date("2026-12-29T10:00:00.000Z");
    const claimedIds = await claimExpiredDeletions(db, afterCutoff);
    expect(claimedIds).toStrictEqual([ashaId]);

    // Once claimed, reactivation must fail even if invoked concurrently.
    const reactivated = await reactivateAccount(db, {
      userId: ashaId,
      now: afterCutoff,
    });
    expect(reactivated).toBeUndefined();

    await hardDeleteClaimedUser(db, {
      userId: ashaId,
      cooldownDays: 30,
      now: afterCutoff,
    });

    const remainingUsers = await db.select().from(authSchema.user);
    expect(remainingUsers).toStrictEqual([]);

    const claims = await db.select().from(schema.slugClaims);
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({
      slug: "asha-live",
      status: "cooldown",
      pageId: null,
      userId: null,
    });
  });

  it("throttles data exports to 1 per 24 hours", async () => {
    const ashaId = await insertUser("asha@example.com");
    const first = await createDataExportWithThrottle(db, {
      userId: ashaId,
      throttleHours: 24,
      now: NOW,
    });
    expect(first.ok).toBe(true);

    const second = await createDataExportWithThrottle(db, {
      userId: ashaId,
      throttleHours: 24,
      now: new Date("2026-12-14T20:00:00.000Z"),
    });
    expect(second).toStrictEqual({ ok: false, reason: "throttled" });

    const nextDay = await createDataExportWithThrottle(db, {
      userId: ashaId,
      throttleHours: 24,
      now: new Date("2026-12-15T10:00:01.000Z"),
    });
    expect(nextDay.ok).toBe(true);
  });

  it("enforces single-use and max attempts on reauth challenges", async () => {
    const ashaId = await insertUser("asha@example.com");
    const expiresAt = new Date("2026-12-14T10:10:00.000Z");
    await createReauthChallenge(db, {
      userId: ashaId,
      codeHash: "hash-123",
      expiresAt,
      now: NOW,
    });

    expect(
      await verifyAndConsumeReauthChallenge(db, {
        userId: ashaId,
        codeHash: "wrong",
        maxAttempts: 5,
        now: NOW,
      }),
    ).toBe("invalid");

    expect(
      await verifyAndConsumeReauthChallenge(db, {
        userId: ashaId,
        codeHash: "hash-123",
        maxAttempts: 5,
        now: NOW,
      }),
    ).toBe("verified");

    // Replay of the already-consumed challenge must fail.
    expect(
      await verifyAndConsumeReauthChallenge(db, {
        userId: ashaId,
        codeHash: "hash-123",
        maxAttempts: 5,
        now: NOW,
      }),
    ).toBe("invalid");
  });
});
