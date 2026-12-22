/**
 * Behaviours under test — `/api/rpc/*` boundary security, Origin check,
 * Clerk session verification seam, and runtime R2 fail-closed checks without
 * requiring a live Postgres server or Clerk API network call.
 */
import { createAuth } from "@saas/auth";
import { site } from "@saas/config/site";
import { getDb } from "@saas/db";
import { describe, expect, it } from "vitest";

import { loggerOptions } from "../src/logger";
import { buildApp, type AppDeps } from "../src/server";
import { createR2ExportStorage } from "../src/storage/r2-exports";

const APP_ORIGIN = site.urls.app;

function buildTestAuth() {
  const unusedDb = getDb({
    connectionString: "postgres://unused:unused@127.0.0.1:5432/unused",
  });
  return {
    dbClient: unusedDb,
    auth: createAuth({
      secretKey: "sk_test_local_secret",
      publishableKey: "pk_test_local_publishable",
      authorizedParties: [site.urls.app, site.urls.marketing],
      verifyRequest: () => Promise.resolve(null),
    }),
  };
}

function buildTestApp(overrides: Partial<AppDeps> = {}) {
  const { dbClient, auth } = buildTestAuth();
  return buildApp({
    db: { ping: () => Promise.resolve() },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 1, nowMs: () => 1_700_000_000_000 },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    dbClient,
    auth,
    authEnv: {},
    exportStorage: createR2ExportStorage({}),
    ...overrides,
  });
}

describe("Clerk auth boundary (unit)", () => {
  it("refuses unsafe /api/rpc/* requests without an allowlisted Origin", async () => {
    const app = buildTestApp();

    const noOrigin = await app.inject({
      method: "POST",
      url: "/api/rpc/auth/session",
      headers: { "content-type": "application/json" },
      payload: { json: {} },
    });
    expect(noOrigin.statusCode).toBe(403);
    expect(noOrigin.json()).toMatchObject({
      error: {
        code: "FORBIDDEN",
        message: "Origin required",
        requestId: expect.any(String),
      },
    });

    const foreignOrigin = await app.inject({
      method: "POST",
      url: "/api/rpc/auth/session",
      headers: {
        origin: "https://evil.example",
        "content-type": "application/json",
      },
      payload: { json: {} },
    });
    expect(foreignOrigin.statusCode).toBe(403);
  });

  it("allows CORS preflight with Authorization header for Clerk bearer tokens", async () => {
    const app = buildTestApp();
    const res = await app.inject({
      method: "OPTIONS",
      url: "/api/rpc/auth/session",
      headers: {
        origin: APP_ORIGIN,
        "access-control-request-method": "POST",
        "access-control-request-headers": "authorization,content-type",
      },
    });
    expect(res.statusCode).toBe(204);
    expect(
      String(res.headers["access-control-allow-headers"] ?? "").toLowerCase(),
    ).toContain("authorization");
  });

  it("returns null session when Clerk verification reports signed out", async () => {
    const app = buildTestApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/rpc/auth/session",
      headers: {
        origin: APP_ORIGIN,
        "content-type": "application/json",
      },
      payload: { json: {} },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ json: null });
  });

  it("does not mount legacy /api/auth/* routes", async () => {
    const app = buildTestApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      headers: {
        origin: APP_ORIGIN,
        "content-type": "application/json",
      },
      payload: { email: "asha@example.com", password: "ValidPassword123!" },
    });
    expect(res.statusCode).toBe(404);
  });
});
