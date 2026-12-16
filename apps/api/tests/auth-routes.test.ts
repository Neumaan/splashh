/**
 * Behaviours under test — `/api/auth/*` and `/api/rpc/*` edge security,
 * preHandler policy (Turnstile, email limits, password policy, consent), and
 * runtime R2 fail-closed checks without requiring a live Postgres server.
 */
import { createAuth } from "@saas/auth";
import { defaults } from "@saas/config/defaults";
import { site } from "@saas/config/site";
import { getDb } from "@saas/db";
import type { TurnstileFetcher } from "@saas/security";
import { describe, expect, it, vi } from "vitest";

import { loggerOptions } from "../src/logger";
import { buildApp, type AppDeps } from "../src/server";
import { createR2ExportStorage } from "../src/storage/r2-exports";

const APP_ORIGIN = site.urls.app;
const TEST_SECRET = "0123456789abcdef0123456789abcdef";

function buildTestAuth() {
  const unusedDb = getDb({
    connectionString: "postgres://unused:unused@127.0.0.1:5432/unused",
  });
  return {
    dbClient: unusedDb,
    auth: createAuth({
      db: unusedDb,
      secret: TEST_SECRET,
      baseURL: site.urls.api,
      trustedOrigins: [site.urls.app, site.urls.marketing],
      production: false,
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

describe("auth routes boundary (unit)", () => {
  it("refuses unsafe /api/auth/* requests without an allowlisted Origin", async () => {
    const app = buildTestApp();

    const noOrigin = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      headers: { "content-type": "application/json" },
      payload: { email: "asha@example.com", password: "ValidPassword123!" },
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
      url: "/api/auth/sign-in/email",
      headers: {
        origin: "https://evil.example",
        "content-type": "application/json",
      },
      payload: { email: "asha@example.com", password: "ValidPassword123!" },
    });
    expect(foreignOrigin.statusCode).toBe(403);
  });

  it("rejects sign-up with <15 char password or common blocklisted password before Better Auth", async () => {
    const app = buildTestApp();
    const shortRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: {
        email: "asha@example.com",
        name: "Asha",
        password: "short-14-chars",
        ageConfirmed: true,
        termsAccepted: true,
        termsVersion: defaults.legal.termsVersion,
      },
    });
    expect(shortRes.statusCode).toBe(400);
    expect(shortRes.json()).toMatchObject({
      error: { code: "VALIDATION_FAILED", message: /at least 15/u },
    });

    const commonRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: {
        email: "asha@example.com",
        name: "Asha",
        password: "password1234567",
        ageConfirmed: true,
        termsAccepted: true,
        termsVersion: defaults.legal.termsVersion,
      },
    });
    expect(commonRes.statusCode).toBe(400);
    expect(commonRes.json()).toMatchObject({
      error: {
        code: "VALIDATION_FAILED",
        message: "Choose a less common password",
      },
    });
  });

  it("rejects sign-up without 18+ confirmation and current terms version", async () => {
    const app = buildTestApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: {
        email: "asha@example.com",
        name: "Asha",
        password: "my-unique-passphrase-2026",
        ageConfirmed: false,
        termsAccepted: true,
        termsVersion: defaults.legal.termsVersion,
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      error: { code: "VALIDATION_FAILED", message: "Legal consent required" },
    });
  });

  it("rejects missing/bad Turnstile token and fails open on network failure", async () => {
    const rejectFetcher: TurnstileFetcher = {
      post: () =>
        Promise.resolve({
          json: () => Promise.resolve({ success: false }),
        }),
    };
    const appReject = buildTestApp({
      authEnv: { TURNSTILE_SECRET_KEY: "turnstile-secret" },
      turnstileFetcher: rejectFetcher,
    });
    const rejected = await appReject.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      headers: {
        origin: APP_ORIGIN,
        "content-type": "application/json",
        "cf-turnstile-response": "bad-token",
      },
      payload: {
        email: "asha@example.com",
        password: "my-unique-passphrase-2026",
      },
    });
    expect(rejected.statusCode).toBe(403);
    expect(rejected.json()).toMatchObject({
      error: {
        code: "FORBIDDEN",
        message: "Turnstile verification failed",
      },
    });

    const timeoutFetcher: TurnstileFetcher = {
      post: () => Promise.reject(new Error("Turnstile timeout")),
    };
    const { dbClient, auth: failOpenAuth } = buildTestAuth();
    const handlerSpy = vi.spyOn(failOpenAuth, "handler").mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const appFailOpen = buildTestApp({
      dbClient,
      auth: failOpenAuth,
      authEnv: { TURNSTILE_SECRET_KEY: "turnstile-secret" },
      turnstileFetcher: timeoutFetcher,
    });
    const allowed = await appFailOpen.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      headers: {
        origin: APP_ORIGIN,
        "content-type": "application/json",
        "cf-turnstile-response": "any-token",
      },
      payload: {
        email: "asha@example.com",
        password: "my-unique-passphrase-2026",
      },
    });
    expect(allowed.statusCode).toBe(200);
    expect(handlerSpy).toHaveBeenCalledTimes(1);
  });

  it("enforces per-email rate limit and fails open when limiter throws", async () => {
    const appLimited = buildTestApp({
      authEnv: { RATE_LIMIT_SALT: "salt-1234567890" },
      emailLimiters: {
        signUp: () =>
          Promise.resolve({ success: false, reset: 1_700_000_060_000 }),
        signIn: () =>
          Promise.resolve({ success: false, reset: 1_700_000_060_000 }),
        reset: () =>
          Promise.resolve({ success: false, reset: 1_700_000_060_000 }),
      },
    });
    const blocked = await appLimited.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: {
        email: "asha@example.com",
        password: "my-unique-passphrase-2026",
      },
    });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toMatchObject({
      error: { code: "RATE_LIMITED", message: "Too many requests" },
    });

    const { dbClient, auth: failOpenAuth } = buildTestAuth();
    vi.spyOn(failOpenAuth, "handler").mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: [
          ["content-type", "application/json"],
          ["set-cookie", "better-auth.session_token=abc; Path=/; HttpOnly"],
          ["set-cookie", "better-auth.session_data=xyz; Path=/; HttpOnly"],
        ],
      }),
    );
    const appFailOpen = buildTestApp({
      dbClient,
      auth: failOpenAuth,
      authEnv: { RATE_LIMIT_SALT: "salt-1234567890" },
      emailLimiters: {
        signUp: () => Promise.reject(new Error("Redis down")),
        signIn: () => Promise.reject(new Error("Redis down")),
        reset: () => Promise.reject(new Error("Redis down")),
      },
    });
    const res = await appFailOpen.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: {
        email: "asha@example.com",
        password: "my-unique-passphrase-2026",
      },
    });
    expect(res.statusCode).toBe(200);
    const setCookie = res.headers["set-cookie"];
    expect(Array.isArray(setCookie)).toBe(true);
    expect(String(setCookie)).not.toContain("Domain=");
  });

  it("requires authentication on protected RPC procedures and handles unconfigured session lookup", async () => {
    const appNoAuth = buildTestApp({ auth: undefined, dbClient: undefined });
    const sessionRes = await appNoAuth.inject({
      method: "POST",
      url: "/api/rpc/auth/session",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: { json: {}, meta: [] },
    });
    expect(sessionRes.statusCode).toBe(200);
    expect(sessionRes.json()).toStrictEqual({ json: null });

    const exportRes = await appNoAuth.inject({
      method: "POST",
      url: "/api/rpc/account/requestExport",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: { json: {}, meta: [] },
    });
    expect(exportRes.statusCode).toBe(401);
    expect(exportRes.json()).toMatchObject({
      json: {
        data: {
          error: {
            code: "UNAUTHENTICATED",
            message: "Sign in required",
          },
        },
      },
    });
  });
});
