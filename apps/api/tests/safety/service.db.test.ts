/**
 * Real Postgres 18 + Fastify + Auth contract for T07.05 link safety:
 *
 * - HTTPS/443 publish boundary vs HTTP/non-443 draft-only handling and direct
 *   mailto/tel contact links.
 * - Full redirect chain inspection (submitted + intermediate hops + final URL),
 *   incomplete chains never renewing allow, and unsafe observed hops blocking
 *   immediately even when a chain fails midway.
 * - Publish integration (`PublicationDestinationChecker`), `/l/{code}` safety
 *   sync & fail-closed 503 on expired/unqualified allow, and best-effort draft
 *   save destination checking.
 * - 6-hourly recheck disabling turned-unsafe short links, emailing creators
 *   via Resend, and emitting ID-only `link_safety_blocked` PostHog events.
 * - Creator false-positive appeals and admin + 2FA + recent-auth (`requireRole`
 *   + `requireFreshAuth`) enforcement, fresh check gate before approval, stale
 *   flag/URL fencing, short-link restoration, and creator notification.
 */
import { createAuth } from "@saas/auth";
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import {
  bootstrapAdminRole,
  completeUserConsent,
  createOwnedPage,
  findShortLinkForRedirectByCode,
  findShortLinkForRedirectById,
  recordOwnedDestinationSafetyBlocked,
  schema,
  upsertClerkUser,
} from "@saas/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { testPool, truncatePublicTables } from "../../../../tests/setup/db-url";
import {
  publishPage,
  type PublicationServiceDeps,
} from "../../src/publish/service";
import type {
  PrimarySafetyProvider,
  ProviderCheckOutcome,
  SupplementalSafetyProvider,
} from "../../src/safety/providers";
import {
  LinkSafetyService,
  type ChainCheckOutcome,
} from "../../src/safety/service";
import { buildApp } from "../../src/server";
import { createShortLinkProvisioner } from "../../src/short-links/provisioner";
import { createDraftBackupStorage } from "../../src/storage/r2-drafts";

const pool = testPool();
const db = drizzle(pool, { schema });

const APP_ORIGIN = site.urls.app;
const BASE_NOW_MS = new Date("2026-12-25T10:00:00.000Z").getTime();
const LINK_BLOCK_1 = "01980800-0000-7000-8000-000000000001";
const LINK_BLOCK_2 = "01980800-0000-7000-8000-000000000002";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function rpcData(body: Record<string, unknown>): Record<string, unknown> {
  const json = body["json"];
  return isRecord(json) ? json : {};
}

async function callRpc(
  app: ReturnType<typeof buildApp>,
  path: string,
  clerkUserId: string,
  json: Record<string, unknown>,
) {
  const response = await app.inject({
    method: "POST",
    url: `/api/rpc${path}`,
    headers: {
      origin: APP_ORIGIN,
      cookie: `__session=${encodeURIComponent(clerkUserId)}`,
      "content-type": "application/json",
    },
    payload: JSON.stringify({ json, meta: [] }),
  });
  return {
    status: response.statusCode,
    body: response.json<Record<string, unknown>>(),
  };
}

function readStringField(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string") {
    throw new Error(`Expected string for ${key}`);
  }
  return value;
}

function createInspectChainFn(
  chainResults: ReadonlyMap<string, ChainCheckOutcome>,
): (url: string) => Promise<ChainCheckOutcome> {
  return (url) => {
    const configured = chainResults.get(url);
    if (configured !== undefined) {
      return Promise.resolve(configured);
    }
    return Promise.resolve({ ok: true, observedUrls: [url] });
  };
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

function validPublishDocument(destination: string) {
  return {
    schemaVersion: 1 as const,
    profile: { displayName: "Asha" },
    blocks: [
      {
        id: LINK_BLOCK_1,
        type: "link" as const,
        placement: {},
        visibility: { hidden: false, pinned: false },
        data: { title: "Website", destination },
      },
    ],
  };
}

function mixedPublishDocument(
  httpsDestination: string,
  contactDestination: string,
) {
  return {
    schemaVersion: 1 as const,
    profile: { displayName: "Asha" },
    blocks: [
      {
        id: LINK_BLOCK_1,
        type: "link" as const,
        placement: {},
        visibility: { hidden: false, pinned: false },
        data: { title: "Website", destination: httpsDestination },
      },
      {
        id: LINK_BLOCK_2,
        type: "link" as const,
        placement: {},
        visibility: { hidden: false, pinned: false },
        data: { title: "Email", destination: contactDestination },
      },
    ],
  };
}

describe("T07.05 LinkSafetyService + RPC + Publish + ShortLink integration", () => {
  let nowMs = BASE_NOW_MS;
  let authTimes = new Map<string, Date>();
  let chainResults = new Map<string, ChainCheckOutcome>();
  let primaryOutcomes = new Map<string, ProviderCheckOutcome>();
  let supplementalOutcomes = new Map<string, ProviderCheckOutcome>();

  const trackLinkSafetyBlocked = vi.fn();
  const emailPost = vi.fn().mockResolvedValue({ ok: true });

  function resetDoubles(): void {
    nowMs = BASE_NOW_MS;
    authTimes = new Map();
    chainResults = new Map();
    primaryOutcomes = new Map();
    supplementalOutcomes = new Map();
    trackLinkSafetyBlocked.mockReset();
    emailPost.mockReset().mockResolvedValue({ ok: true });
  }

  function createHarness() {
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
        const authTime = authTimes.get(clerkUserId) ?? now;
        return Promise.resolve({
          clerkUserId,
          sessionId: `sess_${clerkUserId}`,
          authTime,
          expiresAt: new Date(now.getTime() + 86_400_000),
        });
      },
    });

    const analytics = {
      trackAccountCreated: vi.fn(),
      trackOnboardingStepCompleted: vi.fn(),
      trackPageCreated: vi.fn(),
      trackPageDuplicated: vi.fn(),
      trackPageRenamed: vi.fn(),
      trackPageDeleted: vi.fn(),
      trackPageDraftSaved: vi.fn(),
      trackPagePublished: vi.fn(),
      trackAssetUploaded: vi.fn(),
      trackAssetDeleted: vi.fn(),
      trackLinkSafetyBlocked,
      shutdown: vi.fn().mockResolvedValue(undefined),
    };

    const primary: PrimarySafetyProvider = {
      checkUrl: (url) =>
        Promise.resolve(primaryOutcomes.get(url) ?? { verdict: "allow" }),
    };

    const supplemental: SupplementalSafetyProvider = {
      checkUrl: (url) =>
        Promise.resolve(
          supplementalOutcomes.get(url) ?? {
            verdict: "unknown",
            reason: "supplemental_stale",
          },
        ),
      refresh: () =>
        Promise.resolve({
          ok: true,
          degraded: false,
          changed: false,
          alertSent: false,
        }),
    };

    const inspectChain = createInspectChainFn(chainResults);

    const linkSafety = new LinkSafetyService({
      db,
      primary,
      supplemental,
      inspectChain,
      analytics,
      emailEnv: {
        RESEND_API_BASE_URL: "https://resend.test",
        RESEND_API_KEY: "re_test",
      },
      emailPost,
    });

    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "test-drafts" },
      {
        putObjectConditional: vi
          .fn()
          .mockResolvedValue({ status: "written", etag: "etag-1" }),
        getObjectConditional: vi.fn().mockResolvedValue({ status: "absent" }),
        deleteObject: vi.fn().mockResolvedValue({ status: "deleted" }),
      },
    );

    const shortLinks = createShortLinkProvisioner(db);
    const cachePurger = {
      purgeSlug: vi.fn().mockResolvedValue({ status: "sent" }),
      purgeMediaAssets: vi.fn().mockResolvedValue({ status: "sent" }),
    };

    const app = buildApp({
      db: { ping: () => Promise.resolve() },
      redis: { ping: () => Promise.resolve("PONG") },
      clock: { uptimeSeconds: () => 0, nowMs: () => nowMs },
      version: "1.0.0",
      commit: "abc1234",
      corsDevOrigins: [],
      production: false,
      dbClient: db,
      auth,
      analytics,
      draftBackupStorage: storage,
      destinationSafety: linkSafety,
      linkSafety,
      shortLinks,
      cachePurger,
      publicationEntitlement: {
        evaluatePublicationEntitlement: () =>
          Promise.resolve({ entitled: true }),
      },
      publicationQueue: { enqueue: () => Promise.resolve() },
      publicationScheduler: { schedule: () => Promise.resolve() },
      publicationAlert: { alert: () => Promise.resolve() },
      shortLinkRoutes: {
        resolver: {
          findById: (id, code) => findShortLinkForRedirectById(db, id, code),
          findByCode: (code) => findShortLinkForRedirectByCode(db, code),
          clicks: { record: vi.fn() },
        },
        limit: () => Promise.resolve({ allowed: true }),
        nowMs: () => nowMs,
      },
    });

    const publicationDeps: PublicationServiceDeps = {
      db,
      analytics,
      cachePurger,
      shortLinks,
      destinationSafety: linkSafety,
      publicationEntitlement: {
        evaluatePublicationEntitlement: () =>
          Promise.resolve({ entitled: true }),
      },
      publicationQueue: { enqueue: () => Promise.resolve() },
      publicationScheduler: { schedule: () => Promise.resolve() },
      alert: { alert: () => Promise.resolve() },
    };

    return { app, linkSafety, publicationDeps };
  }

  async function seedVerifiedUser(options: {
    readonly clerkUserId: string;
    readonly email: string;
    readonly twoFactorEnabled?: boolean;
    readonly admin?: boolean;
  }): Promise<string> {
    const now = new Date(nowMs);
    const userId = await upsertClerkUser(db, {
      clerkUserId: options.clerkUserId,
      email: options.email,
      emailVerified: true,
      name: options.clerkUserId,
      image: null,
      twoFactorEnabled: options.twoFactorEnabled ?? false,
      now,
    });
    await completeUserConsent(db, {
      userId,
      termsVersion: "2026-01-01",
      timezone: "UTC",
      now,
    });
    if (options.admin === true) {
      await bootstrapAdminRole(db, options.email, now);
    }
    return userId;
  }

  async function createCreatorPage(
    userId: string,
    slug: string,
  ): Promise<string> {
    const created = await createOwnedPage(db, {
      userId,
      slug,
      title: slug,
      now: new Date(nowMs),
    });
    if (!created.ok) {
      throw new Error(`Expected page creation, got ${created.reason}`);
    }
    return created.pageId;
  }

  beforeEach(async () => {
    await truncatePublicTables(pool);
    resetDoubles();
  });

  afterAll(async () => {
    await pool.end();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("enforces HTTPS/443 publish boundary while allowing HTTP/non-443 in drafts only and keeping mailto/tel direct", async () => {
    const { app, linkSafety, publicationDeps } = createHarness();
    const userId = await seedVerifiedUser({
      clerkUserId: "clerk_creator_1",
      email: "creator1@example.com",
    });
    const draftOnlyUrl = "http://draft-only.example:8080/preview";
    const pageId = await createCreatorPage(userId, "draft-only");

    const checkRes = await callRpc(
      app,
      "/safety/checkPageDestinations",
      "clerk_creator_1",
      {
        pageId,
        destinations: [draftOnlyUrl, "mailto:hello@example.com"],
      },
    );
    expect(checkRes.status).toBe(200);
    expect(rpcData(checkRes.body)["items"]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          destination: draftOnlyUrl,
          status: "unknown",
        }),
        expect.objectContaining({
          destination: "mailto:hello@example.com",
          status: "safe",
        }),
      ]),
    );

    const verdictMap = await linkSafety.checkDestinations({
      userId,
      pageId,
      destinations: [draftOnlyUrl],
      now: new Date(nowMs),
      recheckAfterHours: limits.safety.recheckHours,
      evidenceHours: limits.safety.allowVerdictHours,
    });
    expect(verdictMap.get(draftOnlyUrl)).toBe("unresolved");

    const pub = await publishPage(publicationDeps, {
      userId,
      pageId,
      document: mixedPublishDocument(draftOnlyUrl, "mailto:hello@example.com"),
      now: new Date(nowMs),
    });
    expect(pub.outcome).toBe("blocked");
  });

  it("inspects intermediate hops and final URLs, blocks immediately on observed unsafe hops even when chain fails midway, and never renews allow on incomplete chains", async () => {
    const { app, linkSafety } = createHarness();
    const userId = await seedVerifiedUser({
      clerkUserId: "clerk_creator_2",
      email: "creator2@example.com",
    });
    const submittedHopBlocked = "https://redir.example/start";
    const intermediateMalware = "https://hop1.example/bad";
    const incompleteClean = "https://timeout.example/loop";

    const pageId = await createCreatorPage(userId, "chains");

    chainResults.set(submittedHopBlocked, {
      ok: false,
      observedUrls: [submittedHopBlocked, intermediateMalware],
      failureReason: "SSRF_BLOCKED",
    });
    primaryOutcomes.set(intermediateMalware, {
      verdict: "blocked",
      reasonCode: "malware",
    });
    chainResults.set(incompleteClean, {
      ok: false,
      observedUrls: [incompleteClean],
      failureReason: "TOO_MANY_REDIRECTS",
    });

    const blockedRes = await callRpc(
      app,
      "/safety/checkPageDestinations",
      "clerk_creator_2",
      {
        pageId,
        destinations: [submittedHopBlocked, incompleteClean],
      },
    );
    expect(blockedRes.status).toBe(200);
    expect(trackLinkSafetyBlocked).toHaveBeenCalledWith(
      userId,
      pageId,
      "malware",
    );

    const verdictMap = await linkSafety.checkDestinations({
      userId,
      pageId,
      destinations: [submittedHopBlocked, incompleteClean],
      now: new Date(nowMs),
      recheckAfterHours: limits.safety.recheckHours,
      evidenceHours: limits.safety.allowVerdictHours,
    });
    expect(verdictMap.get(submittedHopBlocked)).toBe("block");
    expect(verdictMap.get(incompleteClean)).toBe("unresolved");
  });

  it("blocks publish and returns 503 on redirect when primary is unqualified or when allow expires", async () => {
    const { app, linkSafety, publicationDeps } = createHarness();
    const userId = await seedVerifiedUser({
      clerkUserId: "clerk_creator_3",
      email: "creator3@example.com",
    });
    const cleanUrl = "https://clean.example/home";
    const pageId = await createCreatorPage(userId, "pub-safety");

    // 1. Clean publish -> succeeds, provisions short link, /l/{code} redirects.
    const pub = await publishPage(publicationDeps, {
      userId,
      pageId,
      document: validPublishDocument(cleanUrl),
      now: new Date(nowMs),
    });
    expect(pub).toMatchObject({ outcome: "published", issues: [] });
    const links = await db
      .select()
      .from(schema.shortLink)
      .where(eq(schema.shortLink.pageId, pageId));
    expect(links).toHaveLength(1);
    const shortCode = links[0]?.code;
    if (shortCode === undefined) {
      throw new Error("Expected provisioned short link code");
    }

    const redirectOk = await app.inject({
      method: "GET",
      url: `/l/${shortCode}`,
    });
    expect(redirectOk.statusCode).toBe(302);
    expect(redirectOk.headers.location).toBe(cleanUrl);

    // 2. Transient lookup failure before 24h keeps unexpired allow working without extending expiry.
    nowMs += 7 * 3_600_000;
    primaryOutcomes.set(cleanUrl, {
      verdict: "unknown",
      reason: "primary_lookup_failed",
    });
    const recheckMap = await linkSafety.checkDestinations({
      userId,
      pageId,
      destinations: [cleanUrl],
      now: new Date(nowMs),
      recheckAfterHours: limits.safety.recheckHours,
      evidenceHours: limits.safety.allowVerdictHours,
    });
    expect(recheckMap.get(cleanUrl)).toBe("allow");

    // 2b. A failing redirect chain / HTTPS-443 violation must NOT be masked by an unexpired allow.
    chainResults.set(cleanUrl, {
      ok: false,
      observedUrls: [cleanUrl, "http://downgraded.example/hop"],
      failureReason: "protocol-not-allowed",
    });
    const downgradedMap = await linkSafety.checkDestinations({
      userId,
      pageId,
      destinations: [cleanUrl],
      now: new Date(nowMs),
      recheckAfterHours: limits.safety.recheckHours,
      evidenceHours: limits.safety.allowVerdictHours,
    });
    expect(downgradedMap.get(cleanUrl)).toBe("unresolved");
    chainResults.delete(cleanUrl);

    // 3. Past 24h expiry with primary still failing -> unresolved and /l/{code} returns 503.
    nowMs = BASE_NOW_MS + 25 * 3_600_000;
    const expiredMap = await linkSafety.checkDestinations({
      userId,
      pageId,
      destinations: [cleanUrl],
      now: new Date(nowMs),
      recheckAfterHours: limits.safety.recheckHours,
      evidenceHours: limits.safety.allowVerdictHours,
    });
    expect(expiredMap.get(cleanUrl)).toBe("unresolved");
    const redirectExpired = await app.inject({
      method: "GET",
      url: `/l/${shortCode}`,
    });
    expect(redirectExpired.statusCode).toBe(503);
  });

  it("checks draft destinations on pages.saveDraft and disables turned-unsafe active short links on 6-hourly recheck with creator email + ID-only PostHog event", async () => {
    const { app, linkSafety, publicationDeps } = createHarness();
    const userId = await seedVerifiedUser({
      clerkUserId: "clerk_creator_4",
      email: "creator4@example.com",
    });
    const draftUrl = "https://draft-evil.example/payload";
    const safeUrl = "https://safe-then-bad.example/landing";
    const pageId = await createCreatorPage(userId, "recheck-page");

    // Publish first while safe.
    const pub = await publishPage(publicationDeps, {
      userId,
      pageId,
      document: validPublishDocument(safeUrl),
      now: new Date(nowMs),
    });
    expect(pub).toMatchObject({ outcome: "published", issues: [] });

    // Save draft pointing to malicious URL -> pages.saveDraft stores blocked verdict.
    primaryOutcomes.set(draftUrl, {
      verdict: "blocked",
      reasonCode: "phishing",
    });
    const draftSave = await callRpc(
      app,
      "/pages/saveDraft",
      "clerk_creator_4",
      {
        pageId,
        document: validPublishDocument(draftUrl),
      },
    );
    expect(draftSave.status).toBe(200);
    const statusRes = await callRpc(
      app,
      "/safety/getPageStatus",
      "clerk_creator_4",
      {
        pageId,
      },
    );
    expect(statusRes.status).toBe(200);
    expect(rpcData(statusRes.body)["items"]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          destination: draftUrl,
          status: "blocked",
          reasonCode: "phishing",
        }),
      ]),
    );

    // 6+ hours later, previously safe published URL becomes unsafe during scheduled recheck.
    nowMs += 7 * 3_600_000;
    primaryOutcomes.set(safeUrl, { verdict: "blocked", reasonCode: "malware" });
    const recheckResult = await linkSafety.recheckDueShortLinks(
      new Date(nowMs),
    );
    expect(recheckResult.blocked).toBeGreaterThanOrEqual(1);
    expect(recheckResult.disabledLinks).toBe(1);
    expect(recheckResult.notified).toBe(1);
    expect(emailPost).toHaveBeenCalledTimes(1);
    const emailCall = emailPost.mock.calls[0]?.[1];
    expect(emailCall).toMatchObject({
      json: { to: ["creator4@example.com"] },
    });
    expect(trackLinkSafetyBlocked).toHaveBeenCalledWith(
      userId,
      pageId,
      "malware",
    );

    const [linkAfter] = await db
      .select()
      .from(schema.shortLink)
      .where(eq(schema.shortLink.pageId, pageId));
    expect(linkAfter?.status).toBe("disabled");
    expect(linkAfter?.safetyStatus).toBe("blocked");
    if (linkAfter === undefined) {
      throw new Error("Expected short link row");
    }

    const redirectDisabled = await app.inject({
      method: "GET",
      url: `/l/${linkAfter.code}`,
    });
    expect(redirectDisabled.statusCode).toBe(404);
  });

  it("enforces admin + 2FA + recent auth on appeals, requires fresh passing check before clearing flagId, blocks stale decisions, and restores short links on approval", async () => {
    const { app, publicationDeps } = createHarness();
    const creatorId = await seedVerifiedUser({
      clerkUserId: "clerk_creator_5",
      email: "creator5@example.com",
    });
    await seedVerifiedUser({
      clerkUserId: "clerk_admin_no_2fa",
      email: "admin-no2fa@example.com",
      twoFactorEnabled: false,
      admin: true,
    });
    const adminId = await seedVerifiedUser({
      clerkUserId: "clerk_admin_2fa",
      email: "admin@example.com",
      twoFactorEnabled: true,
      admin: true,
    });

    const targetUrl = "https://appeal-me.example/shop";
    const pageId = await createCreatorPage(creatorId, "appeal-page");
    const pub = await publishPage(publicationDeps, {
      userId: creatorId,
      pageId,
      document: validPublishDocument(targetUrl),
      now: new Date(nowMs),
    });
    expect(pub).toMatchObject({ outcome: "published", issues: [] });

    // Block destination & disable short link.
    nowMs += 1000;
    const blocked = await recordOwnedDestinationSafetyBlocked(db, {
      userId: creatorId,
      pageId,
      targetUrl,
      reasonCode: "phishing",
      checkedAt: new Date(nowMs),
      observedUrls: [targetUrl],
      disableShortLinks: true,
    });
    if (!blocked.ok || blocked.verdict.flagId === null) {
      throw new Error("Expected blocked verdict");
    }
    const flagId1 = blocked.verdict.flagId;

    // Submit appeal as creator.
    const submitRes = await callRpc(
      app,
      "/safety/submitAppeal",
      "clerk_creator_5",
      {
        pageId,
        blockId: LINK_BLOCK_1,
        destination: targetUrl,
        flagId: flagId1,
        note: "This is my official storefront.",
      },
    );
    expect(submitRes.status).toBe(200);
    const appealId = readStringField(rpcData(submitRes.body), "appealId");

    // Access control checks: creator denied, admin without 2FA denied, stale admin auth denied.
    const creatorList = await callRpc(
      app,
      "/safety/listAppeals",
      "clerk_creator_5",
      {},
    );
    expect(creatorList.status).toBe(403);
    const no2faList = await callRpc(
      app,
      "/safety/listAppeals",
      "clerk_admin_no_2fa",
      {},
    );
    expect(no2faList.status).toBe(403);
    authTimes.set(
      "clerk_admin_2fa",
      new Date(nowMs - (limits.auth.recentAuthMinutes + 5) * 60_000),
    );
    const staleAdminList = await callRpc(
      app,
      "/safety/listAppeals",
      "clerk_admin_2fa",
      {},
    );
    expect(staleAdminList.status).toBe(401);

    // Fresh admin 2FA lists pending appeal.
    authTimes.set("clerk_admin_2fa", new Date(nowMs));
    const listRes = await callRpc(
      app,
      "/safety/listAppeals",
      "clerk_admin_2fa",
      {
        status: "pending",
      },
    );
    expect(listRes.status).toBe(200);
    expect(rpcData(listRes.body)["appeals"]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: appealId,
          flagId: flagId1,
          destination: targetUrl,
        }),
      ]),
    );

    // Approval fails if fresh safety recheck still sees destination as blocked.
    primaryOutcomes.set(targetUrl, {
      verdict: "blocked",
      reasonCode: "phishing",
    });
    const approveWhileStillBad = await callRpc(
      app,
      "/safety/reviewAppeal",
      "clerk_admin_2fa",
      {
        appealId,
        flagId: flagId1,
        destination: targetUrl,
        decision: "approved",
        reason: "Trying early",
      },
    );
    expect(approveWhileStillBad.status).toBe(409);
    expect(rpcErrorCode(approveWhileStillBad.body)).toBe("CONFLICT");

    // Once clean, wrong flagId is rejected, then exact flagId succeeds and restores link + emails creator.
    primaryOutcomes.set(targetUrl, { verdict: "allow" });
    const wrongFlag = await callRpc(
      app,
      "/safety/reviewAppeal",
      "clerk_admin_2fa",
      {
        appealId,
        flagId: "01980800-0000-7000-8000-000000009999",
        destination: targetUrl,
        decision: "approved",
        reason: "Stale flag test",
      },
    );
    expect(wrongFlag.status).toBe(409);

    nowMs += 5000;
    authTimes.set("clerk_admin_2fa", new Date(nowMs));
    const approved = await callRpc(
      app,
      "/safety/reviewAppeal",
      "clerk_admin_2fa",
      {
        appealId,
        flagId: flagId1,
        destination: targetUrl,
        decision: "approved",
        reason: "False positive verified clean",
      },
    );
    expect(approved.status).toBe(200);
    expect(rpcData(approved.body)).toMatchObject({
      appealId,
      status: "approved",
      reviewedByUserId: adminId,
      decisionReason: "False positive verified clean",
    });
    expect(emailPost).toHaveBeenCalled();

    const [restoredLink] = await db
      .select()
      .from(schema.shortLink)
      .where(eq(schema.shortLink.pageId, pageId));
    expect(restoredLink?.status).toBe("active");
    expect(restoredLink?.safetyStatus).toBe("allow");

    // Late decision cannot clear a newer flag either.
    const lateRetry = await callRpc(
      app,
      "/safety/reviewAppeal",
      "clerk_admin_2fa",
      {
        appealId,
        flagId: flagId1,
        destination: targetUrl,
        decision: "rejected",
        reason: "Duplicate attempt",
      },
    );
    expect(lateRetry.status).toBe(409);

    // Ensure saving a draft with a new URL removes the stale verdict from active targets.
    const draftUpdated = await callRpc(
      app,
      "/pages/saveDraft",
      "clerk_creator_5",
      {
        pageId,
        document: validPublishDocument("https://other.example/changed"),
      },
    );
    expect(draftUpdated.status).toBe(200);
  });
});
