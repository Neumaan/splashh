/**
 * Real Postgres 18 + Fastify + auth contract for T07.06 operator moderation
 * RPCs:
 *
 * - Every operator RPC refuses anonymous callers, creators and admins without
 *   enrolled 2FA through the real session + `requireRole` path.
 * - Admins with 2FA can list cases (including the 72-hour upcoming-expiry
 *   marker), review with audited enforcement, reopen without extending
 *   deadlines, merge while preserving evidence/deadlines, erase an unresolved
 *   case under D192 and run the deadline purge.
 */
import {
  moderationEraseOutputSchema,
  moderationListOutputSchema,
  moderationMergeOutputSchema,
  moderationPurgeExpiredOutputSchema,
  moderationReopenOutputSchema,
  moderationReviewOutputSchema,
} from "@saas/api-contract";
import { createAuth } from "@saas/auth";
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import {
  bootstrapAdminRole,
  claimInitialPageSlug,
  completeUserConsent,
  findPublishedPageBySlug,
  findShortLinkForRedirectByCode,
  schema,
  submitAbuseReport,
  upsertClerkUser,
  type AbuseSubmissionInput,
} from "@saas/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";
import { loggerOptions } from "../src/logger";
import { buildApp } from "../src/server";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

const APP_ORIGIN = site.urls.app;
const NOW_MS = new Date("2026-12-27T10:00:00.000Z").getTime();
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const BLOCK_A = "01980800-0000-7000-8000-000000000001";
const BLOCK_B = "01980800-0000-7000-8000-000000000002";

const DOCUMENT = {
  schemaVersion: 1,
  profile: { displayName: "Asha" },
  blocks: [
    {
      id: BLOCK_A,
      type: "link",
      placement: {},
      visibility: { hidden: false, pinned: false },
      data: { title: "Site", destination: "https://asha.example/a" },
    },
    {
      id: BLOCK_B,
      type: "link",
      placement: {},
      visibility: { hidden: false, pinned: false },
      data: { title: "Other", destination: "https://asha.example/b" },
    },
  ],
};

interface SeededPage {
  readonly userId: string;
  readonly pageId: string;
  readonly revisionId: string;
  readonly slug: string;
}

let nowMs = NOW_MS;
let tokenSequence = 0;
let codeSequence = 0;

beforeEach(async () => {
  await truncatePublicTables(pool);
  nowMs = NOW_MS;
  tokenSequence = 0;
  codeSequence = 0;
});

afterAll(async () => {
  await pool.end();
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function rpcData(body: Record<string, unknown>): Record<string, unknown> {
  const json = body["json"];
  return isRecord(json) ? json : {};
}

function rpcErrorCode(body: Record<string, unknown>): unknown {
  const json = body["json"];
  if (!isRecord(json)) return undefined;
  if (typeof json["code"] === "string") return json["code"];
  const data = json["data"];
  if (isRecord(data) && isRecord(data["error"])) {
    return data["error"]["code"];
  }
  return undefined;
}

function createHarness() {
  const purgeSlug = vi.fn(() => Promise.resolve({ status: "sent" as const }));
  const auth = createAuth({
    secretKey: "sk_test_local_secret",
    publishableKey: "pk_test_local_publishable",
    authorizedParties: [site.urls.app, site.urls.marketing],
    verifyRequest: (request) => {
      const cookieHeader = request.headers.get("cookie") ?? "";
      const match = /(?:^|;\s*)__session=([^;]+)/.exec(cookieHeader);
      if (match === null) {
        return Promise.resolve(null);
      }
      const clerkUserId = decodeURIComponent(match[1] ?? "");
      const now = new Date(nowMs);
      return Promise.resolve({
        clerkUserId,
        sessionId: `sess_${clerkUserId}`,
        authTime: now,
        expiresAt: new Date(now.getTime() + MS_PER_DAY),
      });
    },
  });
  const app = buildApp({
    db: { ping: () => Promise.resolve() },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 0, nowMs: () => nowMs },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    dbClient: db,
    auth,
    cachePurger: { purgeSlug },
  });
  return { app, purgeSlug };
}

function cookieFor(clerkUserId: string): string {
  return `__session=${encodeURIComponent(clerkUserId)}`;
}

async function callRpc(
  app: ReturnType<typeof buildApp>,
  path: string,
  cookie: string | undefined,
  json: Record<string, unknown>,
) {
  const headers: Record<string, string> = {
    origin: APP_ORIGIN,
    "content-type": "application/json",
  };
  if (cookie !== undefined) {
    headers["cookie"] = cookie;
  }
  const response = await app.inject({
    method: "POST",
    url: `/api/rpc${path}`,
    headers,
    payload: JSON.stringify({ json, meta: [] }),
  });
  return {
    status: response.statusCode,
    body: response.json<Record<string, unknown>>(),
  };
}

async function seedOperator(options: {
  readonly clerkUserId: string;
  readonly email: string;
  readonly admin: boolean;
  readonly twoFactorEnabled: boolean;
}): Promise<string> {
  const now = new Date(nowMs);
  const userId = await upsertClerkUser(db, {
    clerkUserId: options.clerkUserId,
    email: options.email,
    emailVerified: true,
    name: options.clerkUserId,
    twoFactorEnabled: options.twoFactorEnabled,
    now,
  });
  await completeUserConsent(db, {
    userId,
    termsVersion: "2026-01-01",
    timezone: "UTC",
    now,
  });
  if (options.admin) {
    await bootstrapAdminRole(db, options.email, now);
  }
  return userId;
}

async function seedPage(slug: string): Promise<SeededPage> {
  const [user] = await db
    .insert(schema.user)
    .values({ email: `${slug}-creator@example.test`, name: "Asha" })
    .returning({ id: schema.user.id });
  if (user === undefined) {
    throw new Error("Expected inserted creator");
  }
  const claim = await claimInitialPageSlug(db, {
    userId: user.id,
    slug,
    now: new Date(NOW_MS),
  });
  if (!claim.ok) {
    throw new Error(`Expected slug claim to succeed: ${slug}`);
  }
  const [revision] = await db
    .insert(schema.pageRevisions)
    .values({
      pageId: claim.pageId,
      userId: user.id,
      revisionNumber: 1,
      document: DOCUMENT,
      contentHash: "sha256:1",
      createdAt: new Date(NOW_MS - MS_PER_DAY),
    })
    .returning({ id: schema.pageRevisions.id });
  if (revision === undefined) {
    throw new Error("Expected inserted revision");
  }
  await db.insert(schema.pagePublications).values({
    pageId: claim.pageId,
    userId: user.id,
    revisionId: revision.id,
    revisionNumber: 1,
    status: "published",
    completedAt: new Date(NOW_MS - MS_PER_DAY + 60_000),
    createdAt: new Date(NOW_MS - MS_PER_DAY),
    updatedAt: new Date(NOW_MS - MS_PER_DAY + 60_000),
  });
  await db
    .update(schema.pages)
    .set({
      status: "live",
      publishedVersionId: revision.id,
      publishedAt: new Date(NOW_MS - MS_PER_DAY + 60_000),
      title: "Private title",
    })
    .where(eq(schema.pages.id, claim.pageId));
  return {
    userId: user.id,
    pageId: claim.pageId,
    revisionId: revision.id,
    slug,
  };
}

async function insertShortLink(
  page: SeededPage,
  blockId: string,
  status: "active" | "disabled" = "active",
): Promise<{ readonly id: string; readonly code: string }> {
  codeSequence += 1;
  const code = `code${codeSequence.toString().padStart(4, "0")}`;
  const [link] = await db
    .insert(schema.shortLink)
    .values({
      userId: page.userId,
      pageId: page.pageId,
      blockId,
      code,
      targetUrl: `https://asha.example/${code}`,
      status,
    })
    .returning({ id: schema.shortLink.id, code: schema.shortLink.code });
  if (link === undefined) {
    throw new Error("Expected inserted short link");
  }
  return link;
}

function reportInput(
  page: SeededPage,
  overrides: Partial<AbuseSubmissionInput> = {},
): AbuseSubmissionInput {
  tokenSequence += 1;
  return {
    pageId: page.pageId,
    ownerUserId: page.userId,
    targetKind: "page",
    targetId: null,
    category: "phishing-malware",
    details: "Looks like a phishing page",
    reporterContact: "reporter@example.com",
    submissionTokenHash: `api-token-${tokenSequence}`,
    followUpReferenceHash: `api-follow-${tokenSequence}`,
    revisionId: page.revisionId,
    revisionNumber: 1,
    revisionStatus: "verified",
    reportedDestination: "https://evil.example/login",
    now: new Date(nowMs),
    ...overrides,
  };
}

async function seedReport(
  page: SeededPage,
  overrides: Partial<AbuseSubmissionInput> = {},
): Promise<{ readonly reportId: string; readonly caseId: string }> {
  const created = await submitAbuseReport(db, reportInput(page, overrides));
  return { reportId: created.reportId, caseId: created.caseId };
}

async function reportRow(reportId: string) {
  const [row] = await db
    .select()
    .from(schema.abuseReports)
    .where(eq(schema.abuseReports.id, reportId));
  if (row === undefined) {
    throw new Error("Expected report row");
  }
  return row;
}

async function caseRow(caseId: string) {
  const [row] = await db
    .select()
    .from(schema.abuseCases)
    .where(eq(schema.abuseCases.id, caseId));
  if (row === undefined) {
    throw new Error("Expected case row");
  }
  return row;
}

async function decisionRowsForCase(caseId: string) {
  return db
    .select()
    .from(schema.abuseReportDecisions)
    .where(eq(schema.abuseReportDecisions.caseId, caseId));
}

describe("moderation operator authorization", () => {
  it("refuses anonymous callers, creators and admins without 2FA on every operator RPC", async () => {
    const { app } = createHarness();
    await seedOperator({
      clerkUserId: "clerk_creator_auth",
      email: "creator-auth@example.test",
      admin: false,
      twoFactorEnabled: false,
    });
    const adminId = await seedOperator({
      clerkUserId: "clerk_admin_no2fa",
      email: "admin-no2fa@example.test",
      admin: true,
      twoFactorEnabled: false,
    });
    await seedOperator({
      clerkUserId: "clerk_admin_2fa_setup",
      email: "admin-2fa-setup@example.test",
      admin: true,
      twoFactorEnabled: true,
    });
    const page = await seedPage("auth");
    const open = await seedReport(page);
    const resolved = await seedReport(page);
    const resolvedRow = await caseRow(resolved.caseId);
    await db
      .update(schema.abuseCases)
      .set({
        status: "resolved",
        outcome: "no_action",
        resolvedAt: new Date(nowMs),
        resolvedByUserId: adminId,
        resolutionReason: "no action needed",
        updatedAt: new Date(nowMs),
      })
      .where(eq(schema.abuseCases.id, resolved.caseId));
    expect(resolvedRow.status).toBe("open");
    const source = await seedReport(page);
    const target = await seedReport(page);

    const calls: readonly {
      readonly path: string;
      readonly json: Record<string, unknown>;
    }[] = [
      { path: "/moderation/list", json: {} },
      {
        path: "/moderation/review",
        json: {
          caseId: open.caseId,
          decision: "no_action",
          reason: "reviewed",
        },
      },
      {
        path: "/moderation/reopen",
        json: { caseId: resolved.caseId, reason: "reopen" },
      },
      {
        path: "/moderation/merge",
        json: {
          sourceCaseId: source.caseId,
          targetCaseId: target.caseId,
          reason: "duplicate",
        },
      },
      {
        path: "/moderation/erase",
        json: { caseId: open.caseId, reason: "erase" },
      },
      { path: "/moderation/purgeExpired", json: {} },
    ];

    for (const call of calls) {
      const anonymous = await callRpc(app, call.path, undefined, call.json);
      expect(anonymous.status, call.path).toBe(401);
      expect(rpcErrorCode(anonymous.body), call.path).toBe("UNAUTHENTICATED");

      const creator = await callRpc(
        app,
        call.path,
        cookieFor("clerk_creator_auth"),
        call.json,
      );
      expect(creator.status, call.path).toBe(403);
      expect(rpcErrorCode(creator.body), call.path).toBe("FORBIDDEN");

      const adminNo2fa = await callRpc(
        app,
        call.path,
        cookieFor("clerk_admin_no2fa"),
        call.json,
      );
      expect(adminNo2fa.status, call.path).toBe(403);
      expect(rpcErrorCode(adminNo2fa.body), call.path).toBe("FORBIDDEN");
    }

    expect((await caseRow(open.caseId)).status).toBe("open");
    expect((await caseRow(resolved.caseId)).status).toBe("resolved");
    expect((await caseRow(source.caseId)).status).toBe("open");
    expect((await caseRow(source.caseId)).mergedIntoCaseId).toBeNull();
    expect((await caseRow(target.caseId)).status).toBe("open");
    expect(await decisionRowsForCase(open.caseId)).toHaveLength(0);
    expect(await decisionRowsForCase(resolved.caseId)).toHaveLength(0);
    expect((await reportRow(open.reportId)).details).toBe(
      "Looks like a phishing page",
    );
  });
});

describe("moderation list, review, reopen, merge, erase and purge", () => {
  it("lists cases with the 72-hour upcoming-expiry marker and status filtering for admins with 2FA", async () => {
    const { app } = createHarness();
    await seedOperator({
      clerkUserId: "clerk_admin_list",
      email: "admin-list@example.test",
      admin: true,
      twoFactorEnabled: true,
    });
    const page = await seedPage("list");
    const near = await seedReport(page, {
      details: "near expiry evidence",
      targetKind: "link",
      targetId: BLOCK_A,
      category: "impersonation",
    });
    const far = await seedReport(page, {
      category: "harassment",
    });
    await db
      .update(schema.abuseReports)
      .set({
        expiresAt: new Date(nowMs + 10 * MS_PER_HOUR),
      })
      .where(eq(schema.abuseReports.id, near.reportId));

    const listed = await callRpc(
      app,
      "/moderation/list",
      cookieFor("clerk_admin_list"),
      {},
    );
    expect(listed.status).toBe(200);
    const output = moderationListOutputSchema.parse(rpcData(listed.body));
    expect(output.cases).toHaveLength(2);
    const nearCase = output.cases.find((item) => item.id === near.caseId);
    const farCase = output.cases.find((item) => item.id === far.caseId);
    expect(nearCase).toMatchObject({
      pageId: page.pageId,
      slug: "list",
      ownerUserId: page.userId,
      targetKind: "link",
      targetId: BLOCK_A,
      status: "open",
      outcome: null,
      resolvedAt: null,
      resolvedByUserId: null,
      resolutionReason: null,
      mergedCaseIds: [],
      erasedAt: null,
      upcomingExpiry: true,
      firstSubmissionAt: new Date(NOW_MS).toISOString(),
    });
    expect(nearCase?.submissions).toHaveLength(1);
    expect(nearCase?.submissions[0]).toMatchObject({
      id: near.reportId,
      caseId: near.caseId,
      category: "impersonation",
      targetKind: "link",
      targetId: BLOCK_A,
      revisionStatus: "verified",
      revisionNumber: 1,
      details: "near expiry evidence",
      reporterContact: "reporter@example.com",
      reportedDestination: "https://evil.example/login",
      followUpForReportId: null,
      receivedAt: new Date(NOW_MS).toISOString(),
      expiresAt: new Date(nowMs + 10 * MS_PER_HOUR).toISOString(),
      resolvedAt: null,
      scrubbedAt: null,
      upcomingExpiry: true,
    });
    expect(farCase).toMatchObject({
      targetKind: "page",
      targetId: null,
      upcomingExpiry: false,
      decisions: [],
    });
    expect(farCase?.submissions[0]?.upcomingExpiry).toBe(false);
    expect(farCase?.submissions[0]?.expiresAt).toBe(
      new Date(
        nowMs + limits.abuseReports.retentionReceiptDays * MS_PER_DAY,
      ).toISOString(),
    );

    const resolvedOnly = await callRpc(
      app,
      "/moderation/list",
      cookieFor("clerk_admin_list"),
      { status: "resolved" },
    );
    expect(resolvedOnly.status).toBe(200);
    expect(
      moderationListOutputSchema.parse(rpcData(resolvedOnly.body)).cases,
    ).toStrictEqual([]);
  });

  it("disables only the reported block link on link_disabled, records the audited decision and keeps evidence", async () => {
    const { app } = createHarness();
    const adminId = await seedOperator({
      clerkUserId: "clerk_admin_review",
      email: "admin-review@example.test",
      admin: true,
      twoFactorEnabled: true,
    });
    const page = await seedPage("review-link");
    const reportedLink = await insertShortLink(page, BLOCK_A);
    const otherLink = await insertShortLink(page, BLOCK_B);
    const report = await seedReport(page, {
      targetKind: "link",
      targetId: BLOCK_A,
      details: "evil destination evidence",
    });
    const reason = "Confirmed malicious destination";

    const reviewed = await callRpc(
      app,
      "/moderation/review",
      cookieFor("clerk_admin_review"),
      { caseId: report.caseId, decision: "link_disabled", reason },
    );
    expect(reviewed.status).toBe(200);
    const output = moderationReviewOutputSchema.parse(rpcData(reviewed.body));
    expect(output).toStrictEqual({
      reviewed: true,
      caseId: report.caseId,
      outcome: "link_disabled",
      resolvedAt: new Date(NOW_MS).toISOString(),
      disabledLinkCount: 1,
      pageSuspended: false,
    });

    expect(
      (await findShortLinkForRedirectByCode(db, reportedLink.code))?.status,
    ).toBe("disabled");
    expect(
      (await findShortLinkForRedirectByCode(db, otherLink.code))?.status,
    ).toBe("active");

    const resolvedCase = await caseRow(report.caseId);
    expect(resolvedCase).toMatchObject({
      status: "resolved",
      outcome: "link_disabled",
      resolvedAt: new Date(NOW_MS),
      resolvedByUserId: adminId,
      resolutionReason: reason,
    });
    const decisions = await decisionRowsForCase(report.caseId);
    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({
      caseId: report.caseId,
      actorUserId: adminId,
      decision: "link_disabled",
      reason,
      decidedAt: new Date(NOW_MS),
    });
    const preserved = await reportRow(report.reportId);
    expect(preserved).toMatchObject({
      details: "evil destination evidence",
      reporterContact: "reporter@example.com",
      reportedDestination: "https://evil.example/login",
      resolvedAt: new Date(NOW_MS),
      expiresAt: new Date(
        NOW_MS + limits.abuseReports.retentionResolutionDays * MS_PER_DAY,
      ),
    });

    const listed = await callRpc(
      app,
      "/moderation/list",
      cookieFor("clerk_admin_review"),
      { status: "resolved" },
    );
    expect(listed.status).toBe(200);
    const cases = moderationListOutputSchema.parse(rpcData(listed.body)).cases;
    expect(cases).toHaveLength(1);
    expect(cases[0]).toMatchObject({
      id: report.caseId,
      status: "resolved",
      outcome: "link_disabled",
      resolvedByUserId: adminId,
      resolutionReason: reason,
      upcomingExpiry: false,
    });
    expect(cases[0]?.decisions).toHaveLength(1);
    expect(cases[0]?.decisions[0]?.decision).toBe("link_disabled");
  });

  it("suspends the page on page_suspended, purges its cache URL, and hides it from the public lookup", async () => {
    const { app, purgeSlug } = createHarness();
    const adminId = await seedOperator({
      clerkUserId: "clerk_admin_suspend",
      email: "admin-suspend@example.test",
      admin: true,
      twoFactorEnabled: true,
    });
    const page = await seedPage("review-page");
    const link = await insertShortLink(page, BLOCK_A);
    const report = await seedReport(page);
    const reason = "Confirmed prohibited content";

    const reviewed = await callRpc(
      app,
      "/moderation/review",
      cookieFor("clerk_admin_suspend"),
      { caseId: report.caseId, decision: "page_suspended", reason },
    );
    expect(reviewed.status).toBe(200);
    expect(
      moderationReviewOutputSchema.parse(rpcData(reviewed.body)),
    ).toStrictEqual({
      reviewed: true,
      caseId: report.caseId,
      outcome: "page_suspended",
      resolvedAt: new Date(NOW_MS).toISOString(),
      disabledLinkCount: 0,
      pageSuspended: true,
    });

    await expect(
      findPublishedPageBySlug(db, page.slug),
    ).resolves.toBeUndefined();
    const redirect = await findShortLinkForRedirectByCode(db, link.code);
    expect(redirect).toMatchObject({
      status: "active",
      pageSuspended: true,
    });
    const suspensions = await db
      .select()
      .from(schema.pageSuspensions)
      .where(eq(schema.pageSuspensions.pageId, page.pageId));
    expect(suspensions).toHaveLength(1);
    expect(suspensions[0]).toMatchObject({
      pageId: page.pageId,
      suspendedByUserId: adminId,
      reason,
      createdAt: new Date(NOW_MS),
      liftedAt: null,
    });
    const decisions = await decisionRowsForCase(report.caseId);
    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({
      actorUserId: adminId,
      decision: "page_suspended",
      reason,
    });
    expect(purgeSlug).toHaveBeenCalledTimes(1);
    expect(purgeSlug).toHaveBeenCalledWith(page.slug);
  });

  it("reopens resolved cases and merges open cases without extending deadlines or dropping evidence", async () => {
    const { app } = createHarness();
    const adminId = await seedOperator({
      clerkUserId: "clerk_admin_merge",
      email: "admin-merge@example.test",
      admin: true,
      twoFactorEnabled: true,
    });
    const page = await seedPage("merge");
    const link = await insertShortLink(page, BLOCK_A);
    const source = await seedReport(page, { details: "source evidence" });
    const target = await seedReport(page, { details: "target evidence" });
    const sourceBefore = await reportRow(source.reportId);
    const targetBefore = await reportRow(target.reportId);

    const mergeReason = "Same page and target";
    const merged = await callRpc(
      app,
      "/moderation/merge",
      cookieFor("clerk_admin_merge"),
      {
        sourceCaseId: source.caseId,
        targetCaseId: target.caseId,
        reason: mergeReason,
      },
    );
    expect(merged.status).toBe(200);
    expect(
      moderationMergeOutputSchema.parse(rpcData(merged.body)),
    ).toStrictEqual({ merged: true, movedCount: 1 });

    const sourceCase = await caseRow(source.caseId);
    expect(sourceCase).toMatchObject({
      status: "merged",
      mergedIntoCaseId: target.caseId,
    });
    expect((await caseRow(target.caseId)).status).toBe("open");
    const sourceAfter = await reportRow(source.reportId);
    const targetAfter = await reportRow(target.reportId);
    expect(sourceAfter).toMatchObject({
      caseId: source.caseId,
      details: "source evidence",
      expiresAt: sourceBefore.expiresAt,
    });
    expect(targetAfter).toMatchObject({
      caseId: target.caseId,
      details: "target evidence",
      expiresAt: targetBefore.expiresAt,
    });
    const mergeDecisions = await decisionRowsForCase(source.caseId);
    expect(mergeDecisions).toHaveLength(1);
    expect(mergeDecisions[0]).toMatchObject({
      actorUserId: adminId,
      decision: "merged",
      reason: mergeReason,
      decidedAt: new Date(NOW_MS),
    });

    const listed = await callRpc(
      app,
      "/moderation/list",
      cookieFor("clerk_admin_merge"),
      { status: "open" },
    );
    expect(listed.status).toBe(200);
    const listedCases = moderationListOutputSchema.parse(
      rpcData(listed.body),
    ).cases;
    expect(listedCases).toHaveLength(1);
    expect(listedCases[0]).toMatchObject({
      id: target.caseId,
      status: "open",
      mergedCaseIds: [source.caseId],
      upcomingExpiry: false,
    });
    expect(
      listedCases[0]?.submissions.map((item) => item.id).toSorted(),
    ).toStrictEqual([source.reportId, target.reportId].toSorted());
    expect(listedCases[0]?.decisions).toHaveLength(1);
    expect(listedCases[0]?.decisions[0]).toMatchObject({
      decision: "merged",
      reason: mergeReason,
      actorUserId: adminId,
    });

    const reopenTarget = await seedReport(page, {
      details: "reopen evidence",
    });
    const noAction = await callRpc(
      app,
      "/moderation/review",
      cookieFor("clerk_admin_merge"),
      {
        caseId: reopenTarget.caseId,
        decision: "no_action",
        reason: "No violation found",
      },
    );
    expect(noAction.status).toBe(200);
    expect(
      moderationReviewOutputSchema.parse(rpcData(noAction.body)),
    ).toMatchObject({
      outcome: "no_action",
      disabledLinkCount: 0,
      pageSuspended: false,
    });
    expect((await findPublishedPageBySlug(db, page.slug))?.slug).toBe(
      page.slug,
    );
    expect((await findShortLinkForRedirectByCode(db, link.code))?.status).toBe(
      "active",
    );
    const resolvedRow = await reportRow(reopenTarget.reportId);
    expect(resolvedRow.expiresAt).toStrictEqual(
      new Date(
        NOW_MS + limits.abuseReports.retentionResolutionDays * MS_PER_DAY,
      ),
    );

    nowMs = NOW_MS + 5 * MS_PER_DAY;
    const reopenReason = "New evidence arrived";
    const reopened = await callRpc(
      app,
      "/moderation/reopen",
      cookieFor("clerk_admin_merge"),
      { caseId: reopenTarget.caseId, reason: reopenReason },
    );
    expect(reopened.status).toBe(200);
    expect(
      moderationReopenOutputSchema.parse(rpcData(reopened.body)),
    ).toStrictEqual({ reopened: true, caseId: reopenTarget.caseId });
    const reopenedCase = await caseRow(reopenTarget.caseId);
    expect(reopenedCase).toMatchObject({
      status: "open",
      outcome: null,
      resolvedAt: null,
      resolvedByUserId: null,
      resolutionReason: null,
    });
    const afterReopen = await reportRow(reopenTarget.reportId);
    expect(afterReopen).toMatchObject({
      details: "reopen evidence",
      resolvedAt: new Date(NOW_MS),
      expiresAt: resolvedRow.expiresAt,
    });
    const decisions = await decisionRowsForCase(reopenTarget.caseId);
    expect(decisions.map((item) => item.decision)).toStrictEqual([
      "no_action",
      "reopened",
    ]);
    expect(decisions[1]).toMatchObject({
      actorUserId: adminId,
      decision: "reopened",
      reason: reopenReason,
      decidedAt: new Date(nowMs),
    });
  });

  it("erases an unresolved case through the RPC and purges expired submissions by deadline", async () => {
    const { app } = createHarness();
    const adminId = await seedOperator({
      clerkUserId: "clerk_admin_erase",
      email: "admin-erase@example.test",
      admin: true,
      twoFactorEnabled: true,
    });
    const page = await seedPage("erase");
    const erased = await seedReport(page, {
      details: "identifying unresolved evidence",
      reporterContact: "erase-reporter@example.com",
      reportedDestination: "https://evil.example/erase",
      targetKind: "block",
      targetId: BLOCK_A,
    });

    const eraseReason = "D192 erasure request";
    const erasedRes = await callRpc(
      app,
      "/moderation/erase",
      cookieFor("clerk_admin_erase"),
      { caseId: erased.caseId, reason: eraseReason },
    );
    expect(erasedRes.status).toBe(200);
    expect(
      moderationEraseOutputSchema.parse(rpcData(erasedRes.body)),
    ).toStrictEqual({ erased: true });

    expect(await caseRow(erased.caseId)).toMatchObject({
      pageId: null,
      ownerUserId: null,
      targetId: null,
      erasedAt: new Date(NOW_MS),
      scrubbedAt: new Date(NOW_MS),
    });
    expect(await reportRow(erased.reportId)).toMatchObject({
      pageId: null,
      ownerUserId: null,
      revisionId: null,
      revisionNumber: null,
      revisionStatus: "unknown",
      targetId: null,
      details: null,
      reporterContact: null,
      submissionTokenHash: null,
      followUpReferenceHash: null,
      followUpForReportId: null,
      reportedDestination: null,
      scrubbedAt: new Date(NOW_MS),
    });
    const eraseDecisions = await db
      .select()
      .from(schema.abuseReportDecisions)
      .where(eq(schema.abuseReportDecisions.decision, "erased"));
    expect(eraseDecisions).toHaveLength(1);
    expect(eraseDecisions[0]).toMatchObject({
      caseId: null,
      actorUserId: adminId,
      decision: "erased",
      reason: eraseReason,
      decidedAt: new Date(NOW_MS),
    });

    const expired = await seedReport(page, {
      details: "expired evidence",
      reporterContact: "expired-reporter@example.com",
      reportedDestination: "https://evil.example/expired",
    });
    await db
      .update(schema.abuseReports)
      .set({
        receivedAt: new Date(NOW_MS - 2 * MS_PER_DAY),
        expiresAt: new Date(NOW_MS - MS_PER_DAY),
      })
      .where(eq(schema.abuseReports.id, expired.reportId));

    const purge = await callRpc(
      app,
      "/moderation/purgeExpired",
      cookieFor("clerk_admin_erase"),
      {},
    );
    expect(purge.status).toBe(200);
    expect(
      moderationPurgeExpiredOutputSchema.parse(rpcData(purge.body)),
    ).toStrictEqual({ redactedCount: 1 });
    expect(await reportRow(expired.reportId)).toMatchObject({
      details: null,
      reporterContact: null,
      submissionTokenHash: null,
      followUpReferenceHash: null,
      reportedDestination: null,
      scrubbedAt: new Date(NOW_MS),
    });
    expect(await caseRow(expired.caseId)).toMatchObject({
      pageId: null,
      ownerUserId: null,
      scrubbedAt: new Date(NOW_MS),
      erasedAt: null,
    });
  });
});
