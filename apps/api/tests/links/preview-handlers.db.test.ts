/**
 * Real Postgres 18 + Fastify + Clerk session contract for `links.preview`
 * (T07.04): authentication, strict input validation, guarded preview fetching,
 * one-hour metadata cache, manual refresh, rate-limit mapping, and unavailable
 * outcomes. The preview store and guarded HTTP transport are injected ports;
 * session/user lookups run against real Postgres.
 */
import { createAuth } from "@saas/auth";
import { site } from "@saas/config/site";
import { completeUserConsent, schema, upsertClerkUser } from "@saas/db";
import type {
  GuardedHopBody,
  GuardedTransport,
  ResolvedAddress,
} from "@saas/security";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { testPool, truncatePublicTables } from "../../../../tests/setup/db-url";
import { loggerOptions } from "../../src/logger";
import type {
  CachedLinkPreviewMetadata,
  CachedRobotsPermission,
  LinkPreviewJobDecision,
  LinkPreviewJobRequest,
  LinkPreviewStore,
} from "../../src/links/store";
import { buildApp } from "../../src/server";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

const NOW = new Date("2026-12-22T10:00:00.000Z");
const PUBLIC: ResolvedAddress = { address: "93.184.216.34", family: 4 };
const CLERK_USER_ID = "user_clerk_preview_test";
const encoder = new TextEncoder();

function body(
  text: string,
  options: {
    readonly status?: number;
    readonly location?: string | null;
    readonly contentType?: string | null;
    readonly headers?: Readonly<Record<string, string>>;
  } = {},
): GuardedHopBody {
  return {
    status: options.status ?? 200,
    location: options.location ?? null,
    contentType:
      options.contentType === undefined ? "text/html" : options.contentType,
    headers: options.headers ?? {},
    body: encoder.encode(text),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function rpcJson(payload: Record<string, unknown>): Record<string, unknown> {
  const json = payload["json"];
  return isRecord(json) ? json : {};
}

function rpcError(payload: Record<string, unknown>): Record<string, unknown> {
  const data = rpcJson(payload)["data"];
  if (!isRecord(data) || !isRecord(data["error"])) {
    return {};
  }
  return data["error"];
}

function cookieFor(clerkUserId: string): string {
  return `__session=${encodeURIComponent(clerkUserId)}`;
}

async function seedCreator(clerkUserId: string): Promise<string> {
  const userId = await upsertClerkUser(db, {
    clerkUserId,
    email: "asha@example.com",
    emailVerified: true,
    name: "Asha",
    twoFactorEnabled: false,
    now: NOW,
  });
  await completeUserConsent(db, {
    userId,
    termsVersion: "2026-01-01",
    timezone: "UTC",
    now: NOW,
  });
  return userId;
}

async function callPreview(
  app: ReturnType<typeof buildApp>,
  json: unknown,
  cookie: string | null = cookieFor(CLERK_USER_ID),
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  const headers: Record<string, string> = {
    origin: site.urls.app,
    "content-type": "application/json",
  };
  if (cookie !== null) {
    headers["cookie"] = cookie;
  }
  const response = await app.inject({
    method: "POST",
    url: "/api/rpc/links/preview",
    headers,
    payload: { json, meta: [] },
  });
  return { statusCode: response.statusCode, body: response.json() };
}

function fakeStore(options: { readonly deny?: boolean | undefined } = {}) {
  const metadata = new Map<string, CachedLinkPreviewMetadata>();
  const robots = new Map<string, CachedRobotsPermission>();
  const jobs: LinkPreviewJobRequest[] = [];
  const store: LinkPreviewStore = {
    getMetadata: (ownerId, digest) =>
      Promise.resolve(metadata.get(`${ownerId}:${digest}`) ?? null),
    setMetadata: (ownerId, digest, value) => {
      metadata.set(`${ownerId}:${digest}`, value);
      return Promise.resolve();
    },
    getRobots: (originDigest) =>
      Promise.resolve(robots.get(originDigest) ?? null),
    setRobots: (originDigest, value) => {
      robots.set(originDigest, value);
      return Promise.resolve();
    },
    consumeJob: (input): Promise<LinkPreviewJobDecision> => {
      jobs.push(input);
      if (options.deny === true) {
        return Promise.resolve({ allowed: false, retryAfterSeconds: 17 });
      }
      return Promise.resolve({ allowed: true });
    },
  };
  return { store, jobs };
}

function makeApp(
  linkOptions: {
    readonly deny?: boolean;
    readonly transport?: GuardedTransport;
  } = {},
) {
  const storeState = fakeStore({ deny: linkOptions.deny });
  const transport: GuardedTransport =
    linkOptions.transport ??
    ((url) => {
      if (url.pathname === "/robots.txt") {
        return Promise.resolve(
          body("User-agent: *\nAllow: /", {
            contentType: "text/plain",
            headers: {
              "cache-control": "max-age=3600",
              "content-type": "text/plain",
            },
          }),
        );
      }
      return Promise.resolve(
        body(
          '<html><head><meta property="og:title" content="Example preview"></head></html>',
        ),
      );
    });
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
      return Promise.resolve({
        clerkUserId,
        sessionId: `sess_${clerkUserId}`,
        authTime: NOW,
        expiresAt: new Date(NOW.getTime() + 86_400_000),
      });
    },
  });
  const app = buildApp({
    db: { ping: () => pool.query("select 1").then(() => undefined) },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 42, nowMs: () => NOW.getTime() },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    dbClient: db,
    auth,
    authEnv: {},
    linkPreviewStore: storeState.store,
    linkPreviewGuard: {
      resolve: () => Promise.resolve([PUBLIC]),
      transport,
    },
  });
  return { app, storeState };
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});

afterAll(async () => {
  await pool.end();
});

describe("links.preview HTTP RPC handler (real Postgres)", () => {
  it("requires an authenticated session", async () => {
    const { app, storeState } = makeApp();
    const response = await callPreview(
      app,
      { url: "https://example.test/article", mode: "automatic" },
      null,
    );
    expect(response.statusCode).toBe(401);
    expect(rpcError(response.body)["code"]).toBe("UNAUTHENTICATED");
    expect(storeState.jobs).toHaveLength(0);
  });

  it("validates strict input before any work", async () => {
    await seedCreator(CLERK_USER_ID);
    const { app, storeState } = makeApp();
    for (const json of [
      { url: "https://example.test/article" },
      { url: "https://example.test/article", mode: "refresh", extra: true },
      { url: "", mode: "automatic" },
    ]) {
      const response = await callPreview(app, json);
      expect(response.statusCode).toBe(400);
      expect(rpcJson(response.body)["code"]).toBe("BAD_REQUEST");
    }
    expect(storeState.jobs).toHaveLength(0);
  });

  it("serves the guarded preview and one-hour metadata cache through HTTP", async () => {
    const ownerId = await seedCreator(CLERK_USER_ID);
    const { app, storeState } = makeApp();
    const url = "https://example.test/article";

    const first = await callPreview(app, { url, mode: "automatic" });
    expect(first.statusCode, JSON.stringify(first.body)).toBe(200);
    expect(rpcJson(first.body)).toStrictEqual({
      url,
      status: "ready",
      title: "Example preview",
      image: null,
    });
    expect(storeState.jobs).toHaveLength(1);
    expect(storeState.jobs[0]).toMatchObject({
      ownerId,
      kind: "automatic",
    });

    const second = await callPreview(app, { url, mode: "automatic" });
    expect(second.statusCode).toBe(200);
    expect(rpcJson(second.body)).toStrictEqual(rpcJson(first.body));
    expect(storeState.jobs).toHaveLength(1);
  });

  it("bypasses cache for manual refresh and maps limit denials with retry availability", async () => {
    await seedCreator(CLERK_USER_ID);
    const { app, storeState } = makeApp();
    const url = "https://example.test/article";
    await callPreview(app, { url, mode: "automatic" });

    const refreshed = await callPreview(app, { url, mode: "refresh" });
    expect(refreshed.statusCode).toBe(200);
    expect(storeState.jobs.map((job) => job.kind)).toStrictEqual([
      "automatic",
      "manual",
    ]);

    const denied = makeApp({ deny: true });
    const limited = await callPreview(denied.app, {
      url,
      mode: "refresh",
    });
    expect(limited.statusCode).toBe(429);
    expect(rpcError(limited.body)["code"]).toBe("RATE_LIMITED");
    expect(rpcError(limited.body)["details"]).toStrictEqual({
      retryAfter: 17,
    });
  });

  it("returns unavailable for ineligible URLs and upstream failures without errors", async () => {
    await seedCreator(CLERK_USER_ID);
    const transport = vi.fn<GuardedTransport>(() =>
      Promise.resolve(body("upstream error", { status: 500 })),
    );
    const { app, storeState } = makeApp({ transport });
    const invalid = await callPreview(app, {
      url: "http://example.test/article",
      mode: "automatic",
    });
    expect(invalid.statusCode).toBe(200);
    expect(rpcJson(invalid.body)).toMatchObject({
      status: "unavailable",
      title: null,
      image: null,
    });
    expect(storeState.jobs).toHaveLength(0);
    expect(transport).not.toHaveBeenCalled();

    const failed = await callPreview(app, {
      url: "https://example.test/article",
      mode: "automatic",
    });
    expect(failed.statusCode).toBe(200);
    expect(rpcJson(failed.body)).toMatchObject({ status: "unavailable" });
    expect(storeState.jobs).toHaveLength(1);
  });
});
