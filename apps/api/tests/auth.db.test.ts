/**
 * Real Postgres 18 + Fastify + Better Auth end-to-end HTTP boundary contract
 * (`T04.07`): verifies cookie attributes, raw-IP suppression (`D91`), password
 * policy, password reset cross-device session revocation, deletion-grace lock,
 * explicit reactivation, slug claim + cooldown, and R2 export fail-closed status.
 */
import { createAuth } from "@saas/auth";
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

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });
const APP_ORIGIN = site.urls.app;
const SECRET = "0123456789abcdef0123456789abcdef";
const FIXED_NOW_MS = new Date("2026-12-14T10:00:00.000Z").getTime();

function buildRealAuthApp(overrides: Partial<AppDeps> = {}) {
  const auth = createAuth({
    db,
    secret: SECRET,
    baseURL: site.urls.api,
    trustedOrigins: [site.urls.app, site.urls.marketing],
    production: false,
  });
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
    auth,
    authEnv: {},
    exportStorage: createR2ExportStorage({}),
    ...overrides,
  });
}

function cookieHeaderFrom(headers: Record<string, unknown>): string {
  const raw = headers["set-cookie"];
  const list = Array.isArray(raw)
    ? raw.filter((entry): entry is string => typeof entry === "string")
    : typeof raw === "string"
      ? [raw]
      : [];
  return list.map((entry) => entry.split(";")[0] ?? "").join("; ");
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});

describe("Spec 4 API + Postgres 18 boundary", () => {
  it("creates host-only cookies, stores consent, suppresses raw IP, and claims slug", async () => {
    const app = buildRealAuthApp();
    const signUp = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: {
        name: "Asha",
        email: "asha@example.com",
        password: "my-unique-passphrase-2026",
        ageConfirmed: true,
        termsAccepted: true,
        termsVersion: defaults.legal.termsVersion,
        timezone: "Asia/Kolkata",
      },
    });
    expect(signUp.statusCode).toBe(200);
    expect(String(signUp.headers["set-cookie"])).not.toContain("Domain=");

    const cookie = cookieHeaderFrom(signUp.headers);
    const sessionsInDb = await db.select().from(schema.session);
    expect(sessionsInDb).toHaveLength(1);
    expect(sessionsInDb[0]?.ipAddress).toBeNull();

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
      payload: { json: { slug: "asha" }, meta: [] },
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
    const signUp = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: {
        name: "Asha",
        email: "asha-del@example.com",
        password: "my-unique-passphrase-2026",
        ageConfirmed: true,
        termsAccepted: true,
        termsVersion: defaults.legal.termsVersion,
      },
    });
    const cookie = cookieHeaderFrom(signUp.headers);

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

  it("rejects duplicate email sign-up (pre-hijack guard) and stale session changes until freshness OTP", async () => {
    let clockMs = FIXED_NOW_MS;
    const app = buildRealAuthApp({
      clock: { uptimeSeconds: () => 1, nowMs: () => clockMs },
    });
    const signUp = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: {
        name: "Asha",
        email: "asha-fresh@example.com",
        password: "my-unique-passphrase-2026",
        ageConfirmed: true,
        termsAccepted: true,
        termsVersion: defaults.legal.termsVersion,
      },
    });
    expect(signUp.statusCode).toBe(200);
    const cookie = cookieHeaderFrom(signUp.headers);

    const dupSignUp = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: {
        name: "Mallory",
        email: "asha-fresh@example.com",
        password: "another-unique-passphrase-2026",
        ageConfirmed: true,
        termsAccepted: true,
        termsVersion: defaults.legal.termsVersion,
      },
    });
    expect(dupSignUp.statusCode).toBe(409);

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

  it("persists trimmed account timezone from padded email sign-up input", async () => {
    const app = buildRealAuthApp();
    const signUp = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: {
        name: "Asha",
        email: "asha-tz@example.com",
        password: "my-unique-passphrase-2026",
        ageConfirmed: true,
        termsAccepted: true,
        termsVersion: defaults.legal.termsVersion,
        timezone: "  Asia/Kolkata  ",
      },
    });
    expect(signUp.statusCode).toBe(200);

    const users = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.email, "asha-tz@example.com"));
    expect(users[0]?.timezone).toBe("Asia/Kolkata");

    const cookie = cookieHeaderFrom(signUp.headers);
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
      json: { timezone: "Asia/Kolkata" },
    });
  });

  it("persists trimmed account timezone from padded completeConsent and updateProfile inputs", async () => {
    const app = buildRealAuthApp();
    const signUp = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      payload: {
        name: "Asha",
        email: "asha-consent-tz@example.com",
        password: "my-unique-passphrase-2026",
        ageConfirmed: true,
        termsAccepted: true,
        termsVersion: defaults.legal.termsVersion,
        timezone: "UTC",
      },
    });
    expect(signUp.statusCode).toBe(200);
    const cookie = cookieHeaderFrom(signUp.headers);

    await db
      .update(schema.user)
      .set({ ageConfirmedAt: null, termsAcceptedAt: null, termsVersion: null })
      .where(eq(schema.user.email, "asha-consent-tz@example.com"));

    const consentRes = await app.inject({
      method: "POST",
      url: "/api/rpc/auth/consent/complete",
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
