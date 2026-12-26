/**
 * Real Postgres 18 + Fastify + Clerk contract for the T07.03 redirect path:
 *
 * - Publish A through the real pages/publish RPC, provisioner, safety service
 *   and Postgres writes, then warm the identity lookup cache through `GET /l/:code`.
 * - Saving B as a draft leaves the live target A unchanged, including on the
 *   next click with the warmed lookup cache.
 * - Publishing B switches the same code (same link identity) to B on the very
 *   next click without replacing the cached identity.
 * - An operator `page_suspended` moderation decision stops the warmed code
 *   with the generic no-store 404, and lifting the suspension restores the
 *   same code; click counting happens only for issued eligible redirects.
 *
 * Only the external R2 draft port, the Upstash/Redis lookup port, and the
 * safety provider network calls are injected doubles. Fastify, Clerk session
 * parsing, the publish pipeline, LinkSafetyService, the short-link provisioner,
 * lookup cache adapter, route resolver, Postgres queries and migrations all run
 * for real.
 */
import { createAuth } from "@saas/auth";
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import {
  findShortLinkForRedirectByCode,
  findShortLinkForRedirectById,
  resolveAbuseCase,
  schema,
  upsertClerkUser,
} from "@saas/db";
import { and, eq, isNull } from "drizzle-orm";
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
import { loggerOptions } from "../../src/logger";
import {
  LinkSafetyService,
  type ChainCheckOutcome,
} from "../../src/safety/service";
import type {
  PrimarySafetyProvider,
  SupplementalSafetyProvider,
} from "../../src/safety/providers";
import { buildApp } from "../../src/server";
import {
  createShortLinkLookupCache,
  shortLinkLookupKey,
  type LookupRedisPort,
} from "../../src/short-links/lookup-cache";
import { createShortLinkProvisioner } from "../../src/short-links/provisioner";
import { createDraftBackupStorage } from "../../src/storage/r2-drafts";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });
const APP_ORIGIN = site.urls.app;
const NOW_MS = new Date("2026-12-26T10:00:00.000Z").getTime();
const LINK_BLOCK_A = "01980900-0000-7000-8000-000000000001";
const REAL_USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15";
const ALLOW_WINDOW_MS = limits.shortLinks.safetyAllowVerdictHours * 3_600_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function rpcData(body: Record<string, unknown>): Record<string, unknown> {
  const json = body["json"];
  return isRecord(json) ? json : {};
}

class MemoryLookupRedis implements LookupRedisPort {
  readonly values = new Map<string, string>();
  readonly getKeys: string[] = [];
  readonly setCalls: {
    readonly key: string;
    readonly value: string;
    readonly ttlSeconds: number;
  }[] = [];

  get(key: string): Promise<unknown> {
    this.getKeys.push(key);
    return Promise.resolve(this.values.get(key));
  }

  set(
    key: string,
    value: string,
    options: { readonly ex: number },
  ): Promise<unknown> {
    this.values.set(key, value);
    this.setCalls.push({ key, value, ttlSeconds: options.ex });
    return Promise.resolve("OK");
  }
}

interface ClickCall {
  readonly linkId: string;
  readonly source: string;
  readonly atMs: number;
}

function buildAnalyticsDouble() {
  return {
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
    trackLinkSafetyBlocked: vi.fn(),
    shutdown: vi.fn().mockResolvedValue(undefined),
  };
}

interface RedirectHarness {
  readonly app: ReturnType<typeof buildApp>;
  readonly redis: MemoryLookupRedis;
  readonly clicks: ClickCall[];
  readonly analytics: ReturnType<typeof buildAnalyticsDouble>;
}

function inspectChain(url: string): Promise<ChainCheckOutcome> {
  return Promise.resolve({ ok: true, observedUrls: [url] });
}

function createHarness(): RedirectHarness {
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
      const now = new Date(NOW_MS);
      return Promise.resolve({
        clerkUserId,
        sessionId: `sess_${clerkUserId}`,
        authTime: now,
        expiresAt: new Date(now.getTime() + 86_400_000),
      });
    },
  });
  const analytics = buildAnalyticsDouble();
  const redis = new MemoryLookupRedis();
  const clicks: ClickCall[] = [];
  const storage = createDraftBackupStorage(
    { R2_DRAFTS_BUCKET: "test-drafts" },
    {
      putObjectConditional: vi.fn().mockResolvedValue({
        status: "written",
        etag: "etag-1",
      }),
      getObjectConditional: vi.fn().mockResolvedValue({ status: "absent" }),
      deleteObject: vi.fn().mockResolvedValue({ status: "deleted" }),
    },
  );
  const primary: PrimarySafetyProvider = {
    checkUrl: () => Promise.resolve({ verdict: "allow" }),
  };
  const supplemental: SupplementalSafetyProvider = {
    checkUrl: () =>
      Promise.resolve({
        verdict: "unknown",
        reason: "supplemental_stale",
      }),
    refresh: () =>
      Promise.resolve({
        ok: true,
        degraded: false,
        changed: false,
        alertSent: false,
      }),
  };
  const linkSafety = new LinkSafetyService({
    db,
    primary,
    supplemental,
    inspectChain,
    analytics,
  });
  const shortLinks = createShortLinkProvisioner(db);
  const lookupCache = createShortLinkLookupCache(redis);
  const cachePurger = {
    purgeSlug: vi.fn().mockResolvedValue({ status: "sent" }),
    purgeMediaAssets: vi.fn().mockResolvedValue({ status: "sent" }),
  };
  const app = buildApp({
    db: { ping: () => pool.query("select 1").then(() => undefined) },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 0, nowMs: () => NOW_MS },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    dbClient: db,
    auth,
    authEnv: {},
    analytics,
    draftBackupStorage: storage,
    destinationSafety: linkSafety,
    linkSafety,
    shortLinks,
    cachePurger,
    publicationEntitlement: {
      evaluatePublicationEntitlement: () =>
        Promise.resolve({ entitled: true as const }),
    },
    publicationQueue: { enqueue: () => Promise.resolve() },
    publicationScheduler: { schedule: () => Promise.resolve() },
    publicationAlert: { alert: () => Promise.resolve() },
    shortLinkRoutes: {
      resolver: {
        findById: (id, code) => findShortLinkForRedirectById(db, id, code),
        findByCode: (code) => findShortLinkForRedirectByCode(db, code),
        cache: lookupCache,
        clicks: {
          record: (input) => {
            clicks.push(input);
          },
        },
        logger: { warn: vi.fn() },
      },
      limit: () => Promise.resolve({ allowed: true }),
      nowMs: () => NOW_MS,
    },
  });
  return { app, redis, clicks, analytics };
}

interface SeededCreator {
  readonly userId: string;
  readonly cookie: string;
}

async function seedClerkUser(
  clerkUserId: string,
  email: string,
  name: string,
): Promise<string> {
  return upsertClerkUser(db, {
    clerkUserId,
    email,
    emailVerified: true,
    name,
    now: new Date(NOW_MS),
  });
}

async function seedCreator(email: string): Promise<SeededCreator> {
  const clerkUserId = `user_test_${email.split("@")[0] ?? "creator"}`;
  const userId = await seedClerkUser(clerkUserId, email, "Asha Brown");
  return {
    userId,
    cookie: `__session=${encodeURIComponent(clerkUserId)}`,
  };
}

async function callRpc(
  app: ReturnType<typeof buildApp>,
  cookie: string,
  path: string,
  json: unknown,
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  const response = await app.inject({
    method: "POST",
    url: `/api/rpc/pages/${path}`,
    headers: {
      origin: APP_ORIGIN,
      cookie,
      "content-type": "application/json",
    },
    payload: { json, meta: [] },
  });
  return { statusCode: response.statusCode, body: response.json() };
}

async function createPage(
  app: ReturnType<typeof buildApp>,
  cookie: string,
  slug: string,
): Promise<string> {
  const created = await callRpc(app, cookie, "create", {
    title: "Studio",
    slug,
  });
  expect(created.statusCode).toBe(200);
  const id = rpcData(created.body)["id"];
  if (typeof id !== "string") {
    throw new Error("expected pages/create to return an id");
  }
  return id;
}

function linkDocument(destination: string) {
  return {
    schemaVersion: 1,
    profile: { displayName: "Asha Brown" },
    blocks: [
      {
        id: LINK_BLOCK_A,
        placement: {},
        visibility: { hidden: false, pinned: false },
        type: "link",
        data: { title: "Album", destination },
      },
    ],
  };
}

async function publishDocument(
  app: ReturnType<typeof buildApp>,
  cookie: string,
  pageId: string,
  destination: string,
) {
  const response = await callRpc(app, cookie, "publish", {
    pageId,
    document: linkDocument(destination),
  });
  return {
    statusCode: response.statusCode,
    data: rpcData(response.body),
    body: response.body,
  };
}

async function linksForPage(pageId: string) {
  return db
    .select()
    .from(schema.shortLink)
    .where(eq(schema.shortLink.pageId, pageId));
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});
afterAll(async () => {
  await pool.end();
});

describe("short-link redirect through real publish/DB/cache seams (T07.03)", () => {
  it("keeps A live while draft B is saved, then switches the same warmed code to B on publish", async () => {
    const harness = createHarness();
    const creator = await seedCreator("asha@example.com");
    const pageId = await createPage(harness.app, creator.cookie, "studio");
    const urlA = "https://asha.example/album-a";
    const urlB = "https://asha.example/album-b";

    const first = await publishDocument(
      harness.app,
      creator.cookie,
      pageId,
      urlA,
    );
    expect(first.statusCode, JSON.stringify(first.body)).toBe(200);
    expect(first.data["outcome"]).toBe("published");

    const thenLinks = await linksForPage(pageId);
    expect(thenLinks).toHaveLength(1);
    const link = thenLinks[0];
    if (link === undefined) {
      throw new Error("expected a provisioned short link");
    }
    expect(link.code).toHaveLength(limits.shortLinks.codeLength);
    expect(link.code).toMatch(/^[0-9a-z]+$/u);
    expect(link).toMatchObject({
      userId: creator.userId,
      pageId,
      blockId: LINK_BLOCK_A,
      targetUrl: urlA,
      status: "active",
      safetyStatus: "allow",
      safetyCheckedUrl: urlA,
      safetyCheckedAt: new Date(NOW_MS),
      safetyExpiresAt: new Date(NOW_MS + ALLOW_WINDOW_MS),
    });

    // First click loads by code and warms only the code -> link identity cache.
    const firstClick = await harness.app.inject({
      method: "GET",
      url: `/l/${link.code}?src=qr`,
      headers: { "user-agent": REAL_USER_AGENT },
    });
    expect(firstClick.statusCode).toBe(302);
    expect(firstClick.headers["location"]).toBe(urlA);
    expect(firstClick.headers["cache-control"]).toBe("no-store");
    expect(firstClick.body).toBe("");
    expect(harness.redis.setCalls).toStrictEqual([
      {
        key: shortLinkLookupKey(link.code),
        value: link.id,
        ttlSeconds: limits.shortLinks.lookupCacheTtlSeconds,
      },
    ]);
    expect(harness.redis.getKeys).toStrictEqual([
      shortLinkLookupKey(link.code),
    ]);
    expect(harness.clicks).toStrictEqual([
      { linkId: link.id, source: "qr", atMs: NOW_MS },
    ]);

    // Saving B as a draft succeeds but never calls publish provisioning.
    const saved = await callRpc(harness.app, creator.cookie, "saveDraft", {
      pageId,
      document: linkDocument(urlB),
    });
    expect(saved.statusCode).toBe(200);
    expect(rpcData(saved.body)).toStrictEqual({
      status: "saved",
      etag: "etag-1",
      verified: false,
    });
    expect(await linksForPage(pageId)).toEqual(thenLinks);

    const afterDraftClick = await harness.app.inject({
      method: "GET",
      url: `/l/${link.code}`,
      headers: { "user-agent": REAL_USER_AGENT },
    });
    expect(afterDraftClick.statusCode).toBe(302);
    expect(afterDraftClick.headers["location"]).toBe(urlA);
    expect(afterDraftClick.headers["cache-control"]).toBe("no-store");
    expect(harness.redis.getKeys).toStrictEqual([
      shortLinkLookupKey(link.code),
      shortLinkLookupKey(link.code),
    ]);
    expect(harness.redis.setCalls).toHaveLength(1);
    expect(harness.redis.values.get(link.code)).toBeUndefined();
    expect(harness.clicks).toStrictEqual([
      { linkId: link.id, source: "qr", atMs: NOW_MS },
      { linkId: link.id, source: "direct", atMs: NOW_MS },
    ]);

    // Publishing B reuses the same row/code and resets safety to B's allow evidence.
    const second = await publishDocument(
      harness.app,
      creator.cookie,
      pageId,
      urlB,
    );
    expect(second.statusCode, JSON.stringify(second.body)).toBe(200);
    expect(second.data["outcome"]).toBe("published");
    const updatedLinks = await linksForPage(pageId);
    expect(updatedLinks).toHaveLength(1);
    const switched = updatedLinks[0];
    if (switched === undefined) {
      throw new Error("expected the switched short link");
    }
    expect(switched.id).toBe(link.id);
    expect(switched.code).toBe(link.code);
    expect(switched).toMatchObject({
      targetUrl: urlB,
      status: "active",
      safetyStatus: "allow",
      safetyCheckedUrl: urlB,
      safetyCheckedAt: new Date(NOW_MS),
      safetyExpiresAt: new Date(NOW_MS + ALLOW_WINDOW_MS),
    });

    // The warmed identity cache points at the same row, so the next click sees B.
    const switchedClick = await harness.app.inject({
      method: "GET",
      url: `/l/${switched.code}`,
      headers: { "user-agent": REAL_USER_AGENT },
    });
    expect(switchedClick.statusCode).toBe(302);
    expect(switchedClick.headers["location"]).toBe(urlB);
    expect(switchedClick.headers["cache-control"]).toBe("no-store");
    expect(harness.redis.getKeys).toStrictEqual([
      shortLinkLookupKey(link.code),
      shortLinkLookupKey(link.code),
      shortLinkLookupKey(link.code),
    ]);
    expect(harness.redis.setCalls).toHaveLength(1);
    expect(harness.clicks).toStrictEqual([
      { linkId: link.id, source: "qr", atMs: NOW_MS },
      { linkId: link.id, source: "direct", atMs: NOW_MS },
      { linkId: link.id, source: "direct", atMs: NOW_MS },
    ]);
    expect(harness.analytics.trackPagePublished).toHaveBeenCalledTimes(2);
  });

  it("stops a warmed code on operator page suspension and restores it after the suspension is lifted", async () => {
    const harness = createHarness();
    const creator = await seedCreator("creator@example.com");
    const operatorId = await seedClerkUser(
      "user_test_operator",
      "operator@example.com",
      "Operator",
    );
    const pageId = await createPage(harness.app, creator.cookie, "suspended");
    const urlA = "https://creator.example/landing";

    const published = await publishDocument(
      harness.app,
      creator.cookie,
      pageId,
      urlA,
    );
    expect(published.statusCode, JSON.stringify(published.body)).toBe(200);
    expect(published.data["outcome"]).toBe("published");
    const links = await linksForPage(pageId);
    const link = links[0];
    if (link === undefined) {
      throw new Error("expected a provisioned short link");
    }

    const warm = await harness.app.inject({
      method: "GET",
      url: `/l/${link.code}`,
      headers: { "user-agent": REAL_USER_AGENT },
    });
    expect(warm.statusCode).toBe(302);
    expect(warm.headers["location"]).toBe(urlA);
    expect(harness.clicks).toHaveLength(1);
    expect(harness.redis.setCalls).toHaveLength(1);

    // T07.06 operator decision suspends the page and records its audit trail.
    const [abuseCase] = await db
      .insert(schema.abuseCases)
      .values({
        pageId,
        ownerUserId: creator.userId,
        targetKind: "page",
        status: "open",
        firstSubmissionAt: new Date(NOW_MS),
        createdAt: new Date(NOW_MS),
        updatedAt: new Date(NOW_MS),
      })
      .returning({ id: schema.abuseCases.id });
    if (abuseCase === undefined) {
      throw new Error("expected an abuse case id");
    }
    const resolved = await resolveAbuseCase(db, {
      caseId: abuseCase.id,
      actorUserId: operatorId,
      decision: "page_suspended",
      reason: "Confirmed prohibited content",
      now: new Date(NOW_MS),
    });
    expect(resolved).toStrictEqual({
      caseId: abuseCase.id,
      outcome: "page_suspended",
      resolvedAt: new Date(NOW_MS),
      pageId,
      pageSlug: "suspended",
      disabledLinkCount: 0,
      pageSuspended: true,
    });
    const [resolvedCase] = await db
      .select()
      .from(schema.abuseCases)
      .where(eq(schema.abuseCases.id, abuseCase.id));
    expect(resolvedCase).toMatchObject({
      status: "resolved",
      outcome: "page_suspended",
      resolvedByUserId: operatorId,
      resolutionReason: "Confirmed prohibited content",
    });
    const suspensionRows = await db
      .select()
      .from(schema.pageSuspensions)
      .where(eq(schema.pageSuspensions.pageId, pageId));
    expect(suspensionRows).toHaveLength(1);
    expect(suspensionRows[0]).toMatchObject({
      suspendedByUserId: operatorId,
      reason: "Confirmed prohibited content",
      liftedAt: null,
    });

    const suspendedClick = await harness.app.inject({
      method: "GET",
      url: `/l/${link.code}`,
      headers: { "user-agent": REAL_USER_AGENT },
    });
    expect(suspendedClick.statusCode).toBe(404);
    expect(suspendedClick.headers["cache-control"]).toBe("no-store");
    expect(suspendedClick.headers["location"]).toBeUndefined();
    expect(suspendedClick.json()).toMatchObject({
      error: { code: "NOT_FOUND", message: "Not found" },
    });
    expect(harness.clicks).toHaveLength(1);
    expect(harness.redis.setCalls).toHaveLength(1);
    expect(harness.redis.getKeys).toHaveLength(2);
    expect(
      await findShortLinkForRedirectById(db, link.id, link.code),
    ).toMatchObject({ status: "active", pageSuspended: true });

    // Lifting the active suspension restores the original code with the warmed identity.
    await db
      .update(schema.pageSuspensions)
      .set({ liftedAt: new Date(NOW_MS + 1000), liftedByUserId: operatorId })
      .where(
        and(
          eq(schema.pageSuspensions.pageId, pageId),
          isNull(schema.pageSuspensions.liftedAt),
        ),
      );
    const restoredClick = await harness.app.inject({
      method: "GET",
      url: `/l/${link.code}`,
      headers: { "user-agent": REAL_USER_AGENT },
    });
    expect(restoredClick.statusCode).toBe(302);
    expect(restoredClick.headers["location"]).toBe(urlA);
    expect(restoredClick.headers["cache-control"]).toBe("no-store");
    expect(restoredClick.body).toBe("");
    expect(harness.clicks).toStrictEqual([
      { linkId: link.id, source: "direct", atMs: NOW_MS },
      { linkId: link.id, source: "direct", atMs: NOW_MS },
    ]);
    expect(harness.redis.setCalls).toHaveLength(1);
    expect(harness.redis.getKeys).toHaveLength(3);
    expect(await linksForPage(pageId)).toEqual(links);
  });
});
