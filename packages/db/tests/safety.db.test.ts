/**
 * Real Postgres 18 contract for T07.05 link safety:
 * - Owner-scoped destination verdict queries and updates (`ownedBy`)
 * - Exact-destination invalidation and failed attempt preservation (never extending expiry)
 * - Immediate block recording with Postgres-generated UUIDv7 `flag_id`, disabling
 *   active short links and reporting previously safe disabled links
 * - One pending appeal per `(page_id, flag_id)` partial unique constraint
 * - Audited appeal resolution requiring exact `flag_id` and `target_url` plus fresh allow
 *   evidence; late decisions cannot clear newer flags or edited targets
 * - Short-link publish sync picking up valid unexpired allow verdicts and restoring
 *   cleared links only for eligible block IDs
 * - Feed state and entries (primary computeDiff removals/additions/reset, supplemental
 *   verified timestamp and degradation tracking)
 * - D192 hard-deletion cascade removing verdicts and appeals
 */
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  applyPrimaryFeedDiff,
  claimExpiredDeletions,
  claimInitialPageSlug,
  findLinkSafetyAppealById,
  findMatchingSafetyFeedEntries,
  findOwnedDestinationSafetyVerdicts,
  findShortLinkForRedirectByCode,
  hardDeleteClaimedUser,
  listLinkSafetyAppeals,
  listOwnedPageDestinationSafetyVerdicts,
  listShortLinksDueForSafetyRecheck,
  readSafetyFeedState,
  recordOwnedDestinationSafetyAllow,
  recordOwnedDestinationSafetyAttemptFailure,
  recordOwnedDestinationSafetyBlocked,
  recordSafetyFeedFailure,
  replaceSupplementalFeedEntries,
  requestAccountDeletion,
  resolveLinkSafetyAppeal,
  schema,
  submitOwnedLinkSafetyAppeal,
  syncPublishedShortLinks,
  upsertSafetyFeedVerified,
} from "../index";
import { authSchema } from "../auth-schema";
import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

const T0 = new Date("2026-12-25T10:00:00.000Z");
const T1 = new Date("2026-12-25T11:00:00.000Z");
const T2 = new Date("2026-12-25T16:00:00.000Z");
const EXPIRES_24H = new Date("2026-12-26T10:00:00.000Z");
const EXPIRES_LATER = new Date("2026-12-26T16:00:00.000Z");
const BLOCK_A = "01980000-0000-7000-8000-0000000000a1";
const BLOCK_B = "01980000-0000-7000-8000-0000000000b1";

async function insertUser(
  email: string,
  role: "creator" | "admin" = "creator",
): Promise<string> {
  const [row] = await db
    .insert(authSchema.user)
    .values({ email, name: email.split("@")[0] ?? "User", role })
    .returning({ id: authSchema.user.id });
  if (row === undefined) {
    throw new Error("Expected inserted user");
  }
  return row.id;
}

async function seedLivePage(email: string, slug: string) {
  const userId = await insertUser(email);
  const claim = await claimInitialPageSlug(db, { userId, slug, now: T0 });
  if (!claim.ok) {
    throw new Error("Expected page claim");
  }
  const [revision] = await db
    .insert(schema.pageRevisions)
    .values({
      pageId: claim.pageId,
      userId,
      revisionNumber: 1,
      document: { schemaVersion: 1 },
      contentHash: `hash-${slug}`,
      createdAt: T0,
    })
    .returning({ id: schema.pageRevisions.id });
  if (revision === undefined) {
    throw new Error("Expected revision");
  }
  await db
    .update(schema.pages)
    .set({
      status: "live",
      publishedAt: T0,
      publishedVersionId: revision.id,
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

describe("destination safety verdicts", () => {
  it("scopes reads and writes to the owner and rejects failed attempt expiry extension", async () => {
    const owner = await seedLivePage("owner@example.com", "owner");
    const other = await seedLivePage("other@example.com", "other");
    const url = "https://safe.example/page";

    const recorded = await recordOwnedDestinationSafetyAllow(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      targetUrl: url,
      checkedAt: T0,
      expiresAt: EXPIRES_24H,
      observedUrls: [url, "https://safe.example/final"],
    });
    expect(recorded.ok).toBe(true);

    // Cross-owner query sees nothing.
    expect(
      await findOwnedDestinationSafetyVerdicts(db, {
        userId: other.userId,
        pageId: owner.pageId,
        targetUrls: [url],
      }),
    ).toEqual([]);
    expect(
      await listOwnedPageDestinationSafetyVerdicts(db, {
        userId: other.userId,
        pageId: owner.pageId,
      }),
    ).toEqual([]);

    // Failed attempt records timestamp/error without extending allow expiry.
    await recordOwnedDestinationSafetyAttemptFailure(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      targetUrl: url,
      attemptedAt: T1,
      error: "timeout",
    });
    const [verdict] = await findOwnedDestinationSafetyVerdicts(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      targetUrls: [url],
    });
    expect(verdict).toMatchObject({
      status: "allow",
      checkedAt: T0,
      expiresAt: EXPIRES_24H,
      lastAttemptAt: T1,
      lastAttemptError: "timeout",
    });
  });

  it("blocks immediately, disables active short links and refuses implicit allow clears", async () => {
    const owner = await seedLivePage("asha@example.com", "asha");
    const url = "https://link.example/target";

    await recordOwnedDestinationSafetyAllow(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      targetUrl: url,
      checkedAt: T0,
      expiresAt: EXPIRES_24H,
      observedUrls: [url],
    });

    // Publish sync sees valid unexpired allow evidence and carries it to short_link.
    await syncPublishedShortLinks(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      links: [{ blockId: BLOCK_A, targetUrl: url, enabled: true }],
      generateCode: () => "aaaaaaaa",
      now: T0,
    });
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      status: "active",
      safetyStatus: "allow",
      safetyCheckedUrl: url,
      safetyExpiresAt: EXPIRES_24H,
    });

    // Now the destination turns unsafe.
    const blocked = await recordOwnedDestinationSafetyBlocked(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      targetUrl: url,
      reasonCode: "primary_malware",
      checkedAt: T1,
      observedUrls: [url],
      disableShortLinks: true,
    });
    expect(blocked.ok).toBe(true);
    if (!blocked.ok) {
      throw new Error("Expected blocked verdict");
    }
    expect(blocked.verdict.flagId).toMatch(/^[0-9a-f-]{36}$/u);
    expect(blocked.disabledLinks).toStrictEqual([
      {
        linkId: expect.any(String),
        blockId: BLOCK_A,
        wasPreviouslySafe: true,
      },
    ]);

    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      status: "disabled",
      safetyStatus: "blocked",
      safetyExpiresAt: null,
    });

    // Normal allow write cannot clear a block without explicit clearBlock + matching flagId.
    const implicitAllow = await recordOwnedDestinationSafetyAllow(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      targetUrl: url,
      checkedAt: T2,
      expiresAt: EXPIRES_LATER,
      observedUrls: [url],
    });
    expect(implicitAllow.ok).toBe(false);
  });
});

describe("appeals and late-decision fencing", () => {
  it("enforces one pending appeal per flag and rejects late decisions on newer flags or changed targets", async () => {
    const owner = await seedLivePage("creator@example.com", "creator");
    const adminId = await insertUser("admin@example.com", "admin");
    const urlA = "https://appeal.example/a";
    const urlB = "https://appeal.example/b";

    await syncPublishedShortLinks(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      links: [
        { blockId: BLOCK_A, targetUrl: urlA, enabled: true },
        { blockId: BLOCK_B, targetUrl: urlA, enabled: true },
      ],
      generateCode: (() => {
        const codes = ["aaaaaaaa", "bbbbbbbb"];
        let i = 0;
        return () => codes[i++] ?? "cccccccc";
      })(),
      now: T0,
    });

    const block1 = await recordOwnedDestinationSafetyBlocked(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      targetUrl: urlA,
      reasonCode: "supplemental_match",
      checkedAt: T0,
      observedUrls: [urlA],
      disableShortLinks: true,
    });
    if (!block1.ok || block1.verdict.flagId === null) {
      throw new Error("Expected flag 1");
    }
    const flag1 = block1.verdict.flagId;

    const firstAppeal = await submitOwnedLinkSafetyAppeal(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      blockId: BLOCK_A,
      targetUrl: urlA,
      flagId: flag1,
      creatorNote: "Verified clean portfolio site.",
      now: T0,
    });
    expect(firstAppeal.ok).toBe(true);
    if (!firstAppeal.ok) {
      throw new Error("Expected appeal");
    }

    // Duplicate pending appeal for the same flag is rejected by partial unique index.
    const dupAppeal = await submitOwnedLinkSafetyAppeal(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      blockId: BLOCK_A,
      targetUrl: urlA,
      flagId: flag1,
      creatorNote: "Submitting twice.",
      now: T0,
    });
    expect(dupAppeal).toStrictEqual({ ok: false, reason: "already_pending" });

    // A newer flag replaces flag1.
    const block2 = await recordOwnedDestinationSafetyBlocked(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      targetUrl: urlA,
      reasonCode: "primary_phishing",
      checkedAt: T1,
      observedUrls: [urlA],
      disableShortLinks: true,
      newFlag: true,
    });
    if (!block2.ok || block2.verdict.flagId === null) {
      throw new Error("Expected flag 2");
    }
    const flag2 = block2.verdict.flagId;
    expect(flag2).not.toBe(flag1);

    // Late decision for flag1 cannot clear newer flag2.
    const lateResolution = await resolveLinkSafetyAppeal(db, {
      appealId: firstAppeal.appeal.id,
      reviewerUserId: adminId,
      decision: "approved",
      decisionReason: "False positive on flag1",
      expectedFlagId: flag1,
      expectedTargetUrl: urlA,
      checkedAt: T2,
      expiresAt: EXPIRES_LATER,
      observedUrls: [urlA],
      restoreBlockIds: [BLOCK_A],
      now: T2,
    });
    expect(lateResolution).toStrictEqual({
      ok: false,
      reason: "stale_or_superseded",
    });

    // Creator appeals flag2 and admin resolves it cleanly, restoring only eligible BLOCK_A.
    const secondAppeal = await submitOwnedLinkSafetyAppeal(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      blockId: BLOCK_A,
      targetUrl: urlA,
      flagId: flag2,
      creatorNote: "Re-appealing after cleanup.",
      now: T1,
    });
    if (!secondAppeal.ok) {
      throw new Error("Expected second appeal");
    }

    const listed = await listLinkSafetyAppeals(db, {
      status: "pending",
      limit: 20,
    });
    if (!listed.ok) {
      throw new Error("Expected appeals list");
    }
    expect(listed.appeals.map((entry) => entry.id)).toContain(
      secondAppeal.appeal.id,
    );

    const resolved = await resolveLinkSafetyAppeal(db, {
      appealId: secondAppeal.appeal.id,
      reviewerUserId: adminId,
      decision: "approved",
      decisionReason: "Fresh scan clean",
      expectedFlagId: flag2,
      expectedTargetUrl: urlA,
      checkedAt: T2,
      expiresAt: EXPIRES_LATER,
      observedUrls: [urlA],
      restoreBlockIds: [BLOCK_A],
      now: T2,
    });
    expect(resolved.ok).toBe(true);
    expect(await findShortLinkForRedirectByCode(db, "aaaaaaaa")).toMatchObject({
      status: "active",
      safetyStatus: "allow",
      safetyExpiresAt: EXPIRES_LATER,
    });
    expect(await findShortLinkForRedirectByCode(db, "bbbbbbbb")).toMatchObject({
      status: "disabled",
      safetyStatus: "allow",
    });

    // Edited target urlB cannot be cleared by a decision carrying urlA.
    const detail = await findLinkSafetyAppealById(db, secondAppeal.appeal.id);
    expect(detail?.appeal.status).toBe("approved");
    expect(
      await resolveLinkSafetyAppeal(db, {
        appealId: firstAppeal.appeal.id,
        reviewerUserId: adminId,
        decision: "approved",
        decisionReason: "Wrong URL",
        expectedFlagId: flag1,
        expectedTargetUrl: urlB,
        checkedAt: T2,
        expiresAt: EXPIRES_LATER,
        observedUrls: [urlB],
        restoreBlockIds: [],
        now: T2,
      }),
    ).toStrictEqual({ ok: false, reason: "stale_or_superseded" });
  });

  it("cascades verdicts and appeals on D192 creator hard deletion", async () => {
    const owner = await seedLivePage("erase@example.com", "erase");
    const url = "https://erase.example/bad";
    const blocked = await recordOwnedDestinationSafetyBlocked(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      targetUrl: url,
      reasonCode: "primary_malware",
      checkedAt: T0,
      observedUrls: [url],
    });
    if (!blocked.ok || blocked.verdict.flagId === null) {
      throw new Error("Expected block");
    }
    await submitOwnedLinkSafetyAppeal(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      targetUrl: url,
      flagId: blocked.verdict.flagId,
      creatorNote: "Please review",
      now: T0,
    });

    const { deletionScheduledFor } = await requestAccountDeletion(db, {
      userId: owner.userId,
      graceDays: 14,
      now: T0,
    });
    const claimed = await claimExpiredDeletions(db, deletionScheduledFor);
    expect(claimed).toContain(owner.userId);
    await hardDeleteClaimedUser(db, {
      userId: owner.userId,
      cooldownDays: 30,
      now: deletionScheduledFor,
    });

    expect(await db.select().from(schema.destinationSafetyVerdicts)).toEqual(
      [],
    );
    expect(await db.select().from(schema.linkSafetyAppeals)).toEqual([]);
  });
});

describe("safety feed state, entries and recheck queries", () => {
  it("applies primary computeDiff updates and supplemental refreshes cleanly", async () => {
    await applyPrimaryFeedDiff(db, {
      feedKey: "primary:webrisk:MALWARE",
      versionToken: "v1",
      verifiedAt: T0,
      validUntil: EXPIRES_24H,
      reset: true,
      removals: [],
      additions: ["aabbccdd", "11223344"],
      threatType: "MALWARE",
      now: T0,
    });
    expect(
      await findMatchingSafetyFeedEntries(db, {
        feedKeys: ["primary:webrisk:MALWARE"],
        entryKeys: ["aabbccdd", "99999999"],
      }),
    ).toHaveLength(1);

    // Partial diff removes lexicographical index 0 ("11223344") and adds a third.
    await applyPrimaryFeedDiff(db, {
      feedKey: "primary:webrisk:MALWARE",
      versionToken: "v2",
      verifiedAt: T1,
      validUntil: EXPIRES_LATER,
      reset: false,
      removals: [0],
      additions: ["55667788"],
      threatType: "MALWARE",
      now: T1,
    });
    const matches = await findMatchingSafetyFeedEntries(db, {
      feedKeys: ["primary:webrisk:MALWARE"],
      entryKeys: ["11223344", "55667788", "aabbccdd"],
    });
    expect(matches.map((m) => m.entryKey).toSorted()).toEqual([
      "55667788",
      "aabbccdd",
    ]);

    await replaceSupplementalFeedEntries(db, {
      feedKey: "supplemental:blocklist",
      versionToken: "etag-1",
      verifiedAt: T0,
      entries: [
        {
          entryKey: "https://phish.example/login",
          threatType: "SUPPLEMENTAL_BLOCK",
        },
      ],
      now: T0,
    });
    await upsertSafetyFeedVerified(db, {
      feedKey: "supplemental:blocklist",
      kind: "supplemental",
      versionToken: "etag-1",
      verifiedAt: T1,
      validUntil: null,
      now: T1,
    });
    const state = await readSafetyFeedState(db, "supplemental:blocklist");
    expect(state?.lastVerifiedAt).toEqual(T1);
    expect(state?.degraded).toBe(false);

    await recordSafetyFeedFailure(db, {
      feedKey: "supplemental:blocklist",
      kind: "supplemental",
      attemptedAt: T2,
      error: "503 upstream",
      degraded: true,
      alertSentAt: T2,
      now: T2,
    });
    const degradedState = await readSafetyFeedState(
      db,
      "supplemental:blocklist",
    );
    expect(degradedState?.degraded).toBe(true);
    expect(degradedState?.lastVerifiedAt).toEqual(T1);
  });

  it("lists active published short links due for 6-hourly safety recheck", async () => {
    const owner = await seedLivePage("recheck@example.com", "recheck");
    await syncPublishedShortLinks(db, {
      userId: owner.userId,
      pageId: owner.pageId,
      links: [
        {
          blockId: BLOCK_A,
          targetUrl: "https://recheck.example/1",
          enabled: true,
        },
      ],
      generateCode: () => "dddddddd",
      now: T0,
    });
    const due = await listShortLinksDueForSafetyRecheck(db, {
      recheckBefore: T1,
      now: T2,
      limit: 50,
    });
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({
      code: "dddddddd",
      targetUrl: "https://recheck.example/1",
      ownerEmail: "recheck@example.com",
    });
  });
});
