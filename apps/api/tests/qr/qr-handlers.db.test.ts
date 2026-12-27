/**
 * Real Postgres 18 + Fastify + Clerk session contract for QR RPC handlers
 * (T07.07): default 512 PNG profile QR with `src=qr`, explicit SVG/size preset,
 * stable short-link QR for an owned active link, NOT_FOUND before publish,
 * owner scoping across pages and links, authentication enforcement, and
 * format/size input validation before generation.
 */
import { createAuth } from "@saas/auth";
import { site } from "@saas/config/site";
import {
  claimInitialPageSlug,
  completeUserConsent,
  schema,
  upsertClerkUser,
} from "@saas/db";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { testPool, truncatePublicTables } from "../../../../tests/setup/db-url";
import { loggerOptions } from "../../src/logger";
import { buildApp } from "../../src/server";
import { decodeQr } from "./support";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

const NOW = new Date("2026-12-14T10:00:00.000Z");
const CLERK_OWNER = "user_clerk_qr_owner";
const CLERK_OTHER = "user_clerk_qr_other";
const BLOCK_ID = "01980000-0000-7000-8000-0000000000a1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function rpcJson(body: Record<string, unknown>): Record<string, unknown> {
  const json = body["json"];
  return isRecord(json) ? json : {};
}

function rpcErrorCode(body: Record<string, unknown>): unknown {
  const data = rpcJson(body)["data"];
  if (!isRecord(data) || !("error" in data)) {
    return undefined;
  }
  const error = data["error"];
  return isRecord(error) ? error["code"] : undefined;
}

function cookieFor(clerkUserId: string): string {
  return `__session=${encodeURIComponent(clerkUserId)}`;
}

async function seedCreator(
  clerkUserId: string,
  email: string,
  name: string,
): Promise<string> {
  const userId = await upsertClerkUser(db, {
    clerkUserId,
    email,
    emailVerified: true,
    name,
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

async function seedPage(userId: string, slug: string): Promise<string> {
  const claim = await claimInitialPageSlug(db, { userId, slug, now: NOW });
  if (!claim.ok) {
    throw new Error(`Expected initial slug claim for ${slug}`);
  }
  return claim.pageId;
}

async function seedActiveShortLink(input: {
  readonly userId: string;
  readonly pageId: string;
  readonly blockId: string;
  readonly code: string;
  readonly targetUrl: string;
}): Promise<void> {
  await db.insert(schema.shortCodeReservations).values({
    code: input.code,
    reservedAt: NOW,
  });
  await db.insert(schema.shortLink).values({
    userId: input.userId,
    pageId: input.pageId,
    blockId: input.blockId,
    code: input.code,
    targetUrl: input.targetUrl,
    status: "active",
    safetyStatus: "unknown",
    createdAt: NOW,
  });
}

async function callQr(
  app: ReturnType<typeof buildApp>,
  path: "profile" | "link",
  json: unknown,
  cookie: string | null = cookieFor(CLERK_OWNER),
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
    url: `/api/rpc/qr/${path}`,
    headers,
    payload: { json, meta: [] },
  });
  return { statusCode: response.statusCode, body: response.json() };
}

function makeApp() {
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
  return buildApp({
    db: { ping: () => pool.query("select 1").then(() => undefined) },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 1, nowMs: () => NOW.getTime() },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    dbClient: db,
    auth,
    authEnv: {},
  });
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});

afterAll(async () => {
  await pool.end();
});

describe("QR RPC handlers (T07.07, real Postgres)", () => {
  it("returns the default 512 PNG profile QR carrying src=qr", async () => {
    const ownerId = await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    const pageId = await seedPage(ownerId, "ada");
    const app = makeApp();
    const response = await callQr(app, "profile", { pageId });
    expect(response.statusCode).toBe(200);
    const result = rpcJson(response.body);
    expect(result).toMatchObject({
      url: "https://splashh.me/@ada?src=qr",
      format: "png",
      sizePx: 512,
      widthPx: 512,
      heightPx: 512,
      contentType: "image/png",
      filename: "page-ada-qr.png",
    });
    const bytes = Buffer.from(String(result["dataBase64"]), "base64");
    expect(bytes.byteLength).toBe(result["byteLength"]);
    const decoded = await decodeQr(bytes, "png");
    expect(decoded.data).toBe("https://splashh.me/@ada?src=qr");
  });

  it("honours explicit SVG format and size preset for the profile QR", async () => {
    const ownerId = await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    const pageId = await seedPage(ownerId, "ada");
    const app = makeApp();
    const response = await callQr(app, "profile", {
      pageId,
      format: "svg",
      sizePx: 256,
    });
    expect(response.statusCode).toBe(200);
    const result = rpcJson(response.body);
    expect(result).toMatchObject({
      format: "svg",
      sizePx: 256,
      widthPx: 256,
      heightPx: 256,
      contentType: "image/svg+xml",
      filename: "page-ada-qr.svg",
    });
    const bytes = Buffer.from(String(result["dataBase64"]), "base64");
    const decoded = await decodeQr(bytes, "svg");
    expect(decoded.data).toBe("https://splashh.me/@ada?src=qr");
  });

  it("returns the stable short-link QR for an owned active link", async () => {
    const ownerId = await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    const pageId = await seedPage(ownerId, "ada");
    await seedActiveShortLink({
      userId: ownerId,
      pageId,
      blockId: BLOCK_ID,
      code: "ab12cd34",
      targetUrl: "https://example.com/portfolio",
    });
    const app = makeApp();
    const response = await callQr(app, "link", {
      pageId,
      blockId: BLOCK_ID,
      format: "png",
      sizePx: 512,
    });
    expect(response.statusCode).toBe(200);
    const result = rpcJson(response.body);
    expect(result).toMatchObject({
      url: "https://splashh.me/l/ab12cd34?src=qr",
      format: "png",
      sizePx: 512,
      contentType: "image/png",
      filename: "link-ab12cd34-qr.png",
    });
    const decoded = await decodeQr(
      Buffer.from(String(result["dataBase64"]), "base64"),
      "png",
    );
    expect(decoded.data).toBe("https://splashh.me/l/ab12cd34?src=qr");
  });

  it("returns NOT_FOUND when the link has no active stable code yet", async () => {
    const ownerId = await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    const pageId = await seedPage(ownerId, "ada");
    const app = makeApp();
    const response = await callQr(app, "link", { pageId, blockId: BLOCK_ID });
    expect(response.statusCode).toBe(404);
    expect(rpcErrorCode(response.body)).toBe("NOT_FOUND");
  });

  it("keeps pages and links owner-scoped and requires authentication", async () => {
    const ownerId = await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    const otherId = await seedCreator(
      CLERK_OTHER,
      "grace@example.com",
      "Grace",
    );
    const pageId = await seedPage(ownerId, "ada");
    await seedActiveShortLink({
      userId: ownerId,
      pageId,
      blockId: BLOCK_ID,
      code: "ab12cd34",
      targetUrl: "https://example.com/portfolio",
    });
    const app = makeApp();

    const foreignPage = await callQr(
      app,
      "profile",
      { pageId },
      cookieFor(CLERK_OTHER),
    );
    expect(foreignPage.statusCode).toBe(404);
    expect(rpcErrorCode(foreignPage.body)).toBe("NOT_FOUND");

    const foreignLink = await callQr(
      app,
      "link",
      { pageId, blockId: BLOCK_ID },
      cookieFor(CLERK_OTHER),
    );
    expect(foreignLink.statusCode).toBe(404);
    expect(rpcErrorCode(foreignLink.body)).toBe("NOT_FOUND");

    const otherPageId = await seedPage(otherId, "grace");
    const wrongPageLink = await callQr(
      app,
      "link",
      { pageId: otherPageId, blockId: BLOCK_ID },
      cookieFor(CLERK_OTHER),
    );
    expect(wrongPageLink.statusCode).toBe(404);
    expect(rpcErrorCode(wrongPageLink.body)).toBe("NOT_FOUND");

    const unauth = await callQr(app, "profile", { pageId }, null);
    expect(unauth.statusCode).toBe(401);
    expect(rpcErrorCode(unauth.body)).toBe("UNAUTHENTICATED");
  });

  it("validates configured format and size bounds before generating", async () => {
    await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    const missingPageId = "01980000-0000-7000-8000-000000000099";
    const app = makeApp();

    const badSize = await callQr(app, "profile", {
      pageId: missingPageId,
      format: "png",
      sizePx: 300,
    });
    expect(badSize.statusCode).toBe(400);
    expect(rpcJson(badSize.body)).toMatchObject({
      code: "BAD_REQUEST",
      status: 400,
      message: "Input validation failed",
    });

    const badFormat = await callQr(app, "link", {
      pageId: missingPageId,
      blockId: BLOCK_ID,
      format: "gif",
    });
    expect(badFormat.statusCode).toBe(400);
    expect(rpcJson(badFormat.body)).toMatchObject({
      code: "BAD_REQUEST",
      status: 400,
    });
  });
});
