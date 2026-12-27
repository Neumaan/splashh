/**
 * Real Postgres 18 + Fastify + Clerk RPC boundary contract (`T04.07`):
 * verifies consented session view, slug claim with title (D234), deletion-grace
 * lock with immediate billing cancel and explicit reactivation, stale-session
 * freshness guards on sensitive account/auth RPCs, and trimmed timezone storage
 * on `completeConsent` and `updateProfile`.
 *
 * Sign-up, credential cookies, and raw IP suppression are owned by Clerk after
 * the Better Auth -> Clerk migration (see `packages/auth`).
 */
import { defaults } from "@saas/config/defaults";
import { site } from "@saas/config/site";
import { schema } from "@saas/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";
import { loggerOptions } from "../src/logger";
import { buildApp, type AppDeps } from "../src/server";
import { createR2ExportStorage } from "../src/storage/r2-exports";
import { createTestClerkAuth, seedClerkUserCookie } from "./clerk-test-auth";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });
const APP_ORIGIN = site.urls.app;
const FIXED_NOW_MS = new Date("2026-12-14T10:00:00.000Z").getTime();
const FIXED_NOW = new Date(FIXED_NOW_MS);

function buildRealAuthApp(
  overrides: Partial<AppDeps> = {},
  authTimeMs: () => number = () => FIXED_NOW_MS,
) {
  return buildApp({
    db: { ping: () => pool.query("select 1").then(() => undefined) },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 1, nowMs: () => FIXED_NOW_MS },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    dbClient: db,
    auth: createTestClerkAuth(authTimeMs),
    authEnv: {},
    exportStorage: createR2ExportStorage({}),
    ...overrides,
  });
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});

describe("Spec 4 API + Postgres 18 boundary", () => {
  it("serves the consented Clerk session view and claims slug with title", async () => {
    const app = buildRealAuthApp();
    const cookie = await seedClerkUserCookie(db, {
      email: "asha@example.com",
      timezone: "Asia/Kolkata",
      now: FIXED_NOW,
    });

    const sessionRes = await app.inject({
      method: "POST",
      url: "/api/rpc/auth/session",
      headers: {
        origin: APP_ORIGIN,
        cookie,
        "content-type": "application/json",
      },
      payload: { json: {}, meta: [] },
    });
    expect(sessionRes.statusCode).toBe(200);
    expect(sessionRes.json()).toMatchObject({
      json: {
        email: "asha@example.com",
        consentRequired: false,
        timezone: "Asia/Kolkata",
        onboardingStep: "slug",
      },
    });

    const claimed = await app.inject({
      method: "POST",
      url: "/api/rpc/onboarding/claimSlug",
      headers: {
        origin: APP_ORIGIN,
        cookie,
        "content-type": "application/json",
      },
      payload: { json: { title: "Asha Studio", slug: "asha" }, meta: [] },
    });
    expect(claimed.statusCode).toBe(200);
    expect(claimed.json()).toMatchObject({
      json: {
        slug: "asha",
        session: { onboardingStep: "theme" },
      },
    });
  });

  it("blocks protected RPC calls during deletion grace, cancels billing immediately, and restores on reactivate", async () => {
    const cancelBilling = vi.fn().mockResolvedValue(undefined);
    const app = buildRealAuthApp({ cancelBilling });
    const cookie = await seedClerkUserCookie(db, {
      email: "asha-del@example.com",
      now: FIXED_NOW,
    });

    const exportRes = await app.inject({
      method: "POST",
      url: "/api/rpc/account/requestExport",
      headers: {
        origin: APP_ORIGIN,
        cookie,
        "content-type": "application/json",
      },
      payload: { json: {}, meta: [] },
    });
    expect(exportRes.statusCode).toBe(503);
    expect(exportRes.json()).toMatchObject({
      json: { data: { error: { code: "UPSTREAM_UNAVAILABLE" } } },
    });

    const delRes = await app.inject({
      method: "POST",
      url: "/api/rpc/account/requestDeletion",
      headers: {
        origin: APP_ORIGIN,
        cookie,
        "content-type": "application/json",
      },
      payload: { json: { confirm: true }, meta: [] },
    });
    expect(delRes.statusCode).toBe(200);
    expect(cancelBilling).toHaveBeenCalledTimes(1);

    const blocked = await app.inject({
      method: "POST",
      url: "/api/rpc/account/updateProfile",
      headers: {
        origin: APP_ORIGIN,
        cookie,
        "content-type": "application/json",
      },
      payload: { json: { name: "Blocked", timezone: "UTC" }, meta: [] },
    });
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json()).toMatchObject({
      json: { data: { error: { code: "FORBIDDEN" } } },
    });

    const reactivated = await app.inject({
      method: "POST",
      url: "/api/rpc/account/reactivate",
      headers: {
        origin: APP_ORIGIN,
        cookie,
        "content-type": "application/json",
      },
      payload: { json: {}, meta: [] },
    });
    expect(reactivated.statusCode).toBe(200);
    expect(reactivated.json()).toMatchObject({
      json: { deletionScheduledFor: null },
    });

    const users = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.email, "asha-del@example.com"));
    expect(users[0]?.deletionRequestedAt).toBeNull();
  });

  it("refuses stale session changes on sensitive account and auth RPCs", async () => {
    let clockMs = FIXED_NOW_MS;
    const app = buildRealAuthApp(
      { clock: { uptimeSeconds: () => 1, nowMs: () => clockMs } },
      () => FIXED_NOW_MS,
    );
    const cookie = await seedClerkUserCookie(db, {
      email: "asha-fresh@example.com",
      now: FIXED_NOW,
    });

    clockMs += 11 * 60 * 1000;
    const staleEmailChange = await app.inject({
      method: "POST",
      url: "/api/rpc/account/changeEmail",
      headers: {
        origin: APP_ORIGIN,
        cookie,
        "content-type": "application/json",
      },
      payload: { json: { newEmail: "new@example.com" }, meta: [] },
    });
    expect(staleEmailChange.statusCode).toBe(401);

    const adminDisableAttempt = await app.inject({
      method: "POST",
      url: "/api/rpc/auth/disableTwoFactor",
      headers: {
        origin: APP_ORIGIN,
        cookie,
        "content-type": "application/json",
      },
      payload: { json: { code: "123456" }, meta: [] },
    });
    expect(adminDisableAttempt.statusCode).toBe(401);
  });

  it("persists trimmed account timezone from padded completeConsent and updateProfile inputs", async () => {
    const app = buildRealAuthApp();
    const cookie = await seedClerkUserCookie(db, {
      email: "asha-consent-tz@example.com",
      consent: false,
      now: FIXED_NOW,
    });

    const consentRes = await app.inject({
      method: "POST",
      url: "/api/rpc/auth/completeConsent",
      headers: {
        origin: APP_ORIGIN,
        cookie,
        "content-type": "application/json",
      },
      payload: {
        json: {
          ageConfirmed: true,
          termsAccepted: true,
          termsVersion: defaults.legal.termsVersion,
          timezone: "  America/New_York  ",
        },
        meta: [],
      },
    });
    expect(consentRes.statusCode).toBe(200);
    expect(consentRes.json()).toMatchObject({
      json: { timezone: "America/New_York" },
    });

    const profileRes = await app.inject({
      method: "POST",
      url: "/api/rpc/account/updateProfile",
      headers: {
        origin: APP_ORIGIN,
        cookie,
        "content-type": "application/json",
      },
      payload: {
        json: { name: "Asha Verma", timezone: "  Asia/Kolkata  " },
        meta: [],
      },
    });
    expect(profileRes.statusCode).toBe(200);
    expect(profileRes.json()).toMatchObject({
      json: { name: "Asha Verma", timezone: "Asia/Kolkata" },
    });

    const users = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.email, "asha-consent-tz@example.com"));
    expect(users[0]?.timezone).toBe("Asia/Kolkata");
  });
});
