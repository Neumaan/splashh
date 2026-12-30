/**
 * Real Postgres 18 + Fastify + Clerk session contract for the private theme
 * snapshot RPC (T08.01, CUS-01): owner-scoped list/get/save/delete, the
 * explicit name_taken outcome for Replace or Save as new, the 50-per-creator
 * quota, asset availability rechecks on save, NOT_FOUND for other creators'
 * snapshots and anonymous callers, and snapshot references blocking asset
 * deletion.
 */
import { createAuth } from "@saas/auth";
import { site } from "@saas/config/site";
import {
  claimOwnedMediaDeletion,
  completeUserConsent,
  schema,
  upsertClerkUser,
} from "@saas/db";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";
import { loggerOptions } from "../src/logger";
import { buildApp } from "../src/server";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

const NOW = new Date("2026-12-28T10:00:00.000Z");
const CLERK_OWNER = "user_clerk_theme_owner";
const CLERK_OTHER = "user_clerk_theme_other";

/** A complete snapshot document built from the confirmed Peach defaults. */
function snapshotTheme() {
  return {
    mode: "fixed-light",
    light: {
      palette: {
        page: "#fbeee4",
        text: "#43230f",
        accent: "#b94a28",
        onAccent: "#fff7f0",
      },
      typography: {
        headingFont: "bricolage-grotesque",
        bodyFont: "dm-sans",
        bodySize: 16,
      },
      controls: {
        corners: "pill",
        buttonHeight: 52,
        blockGap: 12,
        contentWidth: 560,
        alignment: "center",
        linkStyle: "filled",
        shadow: "none",
        entrance: "none",
      },
      surface: { paper: false, tape: false, hardShadow: false },
      backdrop: { kind: "solid", color: "#fbeee4" },
    },
    dark: {
      palette: {
        page: "#221410",
        text: "#f4e3d7",
        accent: "#f09a6f",
        onAccent: "#2a120a",
      },
      typography: {
        headingFont: "bricolage-grotesque",
        bodyFont: "dm-sans",
        bodySize: 16,
      },
      controls: {
        corners: "pill",
        buttonHeight: 52,
        blockGap: 12,
        contentWidth: 560,
        alignment: "center",
        linkStyle: "filled",
        shadow: "none",
        entrance: "none",
      },
      surface: { paper: false, tape: false, hardShadow: false },
      backdrop: { kind: "solid", color: "#221410" },
    },
  };
}

function imageBackdropTheme(assetId: string) {
  const theme = snapshotTheme();
  return {
    ...theme,
    dark: {
      ...theme.dark,
      backdrop: {
        kind: "image",
        assetId,
        fit: "cover",
        fallbackColor: "#221410",
        overlayColor: "#221410",
        overlayOpacityPercent: 0,
      },
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function rpcJson(body: Record<string, unknown>): Record<string, unknown> {
  const json = body["json"];
  return isRecord(json) ? json : {};
}

function snapshotIdOf(body: Record<string, unknown>): string {
  const snapshot = rpcJson(body)["snapshot"];
  return isRecord(snapshot) && typeof snapshot["id"] === "string"
    ? snapshot["id"]
    : "";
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

async function insertReadyAsset(
  userId: string,
  filename: string,
): Promise<string> {
  const [asset] = await db
    .insert(schema.mediaAssets)
    .values({
      userId,
      filename,
      kind: "image",
      status: "ready",
      contentType: "image/webp",
      byteLength: 1024,
      uploadKey: `uploads/${userId}/${filename}`,
      confirmedAt: NOW,
      readyAt: NOW,
    })
    .returning({ id: schema.mediaAssets.id });
  if (asset === undefined) {
    throw new Error("Expected inserted asset");
  }
  return asset.id;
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

type ThemesRoute = "list" | "get" | "save" | "delete";

async function callThemes(
  app: ReturnType<typeof buildApp>,
  route: ThemesRoute,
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
    url: `/api/rpc/themes/${route}`,
    headers,
    payload: { json, meta: [] },
  });
  return { statusCode: response.statusCode, body: response.json() };
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});

afterAll(async () => {
  await pool.end();
});

describe("theme snapshot RPC (T08.01, real Postgres)", () => {
  it("saves, lists, reads and deletes one private snapshot", async () => {
    await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    const app = makeApp();
    const saved = await callThemes(app, "save", {
      operation: "create",
      name: "Peach studio",
      theme: snapshotTheme(),
    });
    expect(saved.statusCode).toBe(200);
    const savedJson = rpcJson(saved.body);
    expect(savedJson["status"]).toBe("saved");
    const snapshotId = snapshotIdOf(saved.body);
    expect(snapshotId).not.toBe("");
    const got = await callThemes(app, "get", { themeId: snapshotId });
    expect(rpcJson(got.body)["name"]).toBe("Peach studio");

    const list = await callThemes(app, "list", {});
    const listed = rpcJson(list.body)["snapshots"];
    expect(Array.isArray(listed) && listed).toHaveLength(1);

    const deleted = await callThemes(app, "delete", { themeId: snapshotId });
    expect(rpcJson(deleted.body)).toStrictEqual({ deleted: true });
    const afterDelete = await callThemes(app, "get", { themeId: snapshotId });
    expect(afterDelete.statusCode).toBe(404);
    expect(rpcErrorCode(afterDelete.body)).toBe("NOT_FOUND");
  });

  it("returns the explicit name_taken outcome for Replace or Save as new", async () => {
    await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    const app = makeApp();
    const first = await callThemes(app, "save", {
      operation: "create",
      name: "Same name",
      theme: snapshotTheme(),
    });
    expect(rpcJson(first.body)["status"]).toBe("saved");
    const taken = await callThemes(app, "save", {
      operation: "create",
      name: "Same name",
      theme: snapshotTheme(),
    });
    expect(rpcJson(taken.body)).toStrictEqual({
      status: "name_taken",
      name: "Same name",
    });

    const snapshotId = snapshotIdOf(first.body);
    const replaced = await callThemes(app, "save", {
      operation: "replace",
      themeId: snapshotId,
      name: "Same name",
      theme: snapshotTheme(),
    });
    expect(rpcJson(replaced.body)["status"]).toBe("saved");
  });

  it("enforces the per-creator quota", async () => {
    await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    const app = makeApp();
    for (let index = 0; index < 50; index += 1) {
      const saved = await callThemes(app, "save", {
        operation: "create",
        name: `Theme ${index + 1}`,
        theme: snapshotTheme(),
      });
      expect(rpcJson(saved.body)["status"], `snapshot ${index + 1}`).toBe(
        "saved",
      );
    }
    const over = await callThemes(app, "save", {
      operation: "create",
      name: "Theme 51",
      theme: snapshotTheme(),
    });
    expect(rpcJson(over.body)).toStrictEqual({ status: "quota_exceeded" });
  });

  it("refuses an unavailable backdrop asset with the explicit outcome", async () => {
    const ownerId = await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    const [processing] = await db
      .insert(schema.mediaAssets)
      .values({
        userId: ownerId,
        filename: "processing.webp",
        kind: "image",
        status: "processing",
        contentType: "image/webp",
        byteLength: 512,
        uploadKey: "uploads/processing",
      })
      .returning({ id: schema.mediaAssets.id });
    if (processing === undefined) {
      throw new Error("Expected processing asset");
    }
    const app = makeApp();
    const saved = await callThemes(app, "save", {
      operation: "create",
      name: "With backdrop",
      theme: imageBackdropTheme(processing.id),
    });
    expect(rpcJson(saved.body)).toStrictEqual({
      status: "asset_unavailable",
      assetId: processing.id,
    });
  });

  it("blocks asset deletion while a snapshot references the backdrop", async () => {
    const ownerId = await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    const assetId = await insertReadyAsset(ownerId, "backdrop.webp");
    const app = makeApp();
    const saved = await callThemes(app, "save", {
      operation: "create",
      name: "With backdrop",
      theme: imageBackdropTheme(assetId),
    });
    expect(rpcJson(saved.body)["status"]).toBe("saved");
    expect(
      await claimOwnedMediaDeletion(db, { userId: ownerId, assetId, now: NOW }),
    ).toStrictEqual({ ok: false, reason: "referenced" });
  });

  it("keeps other creators' snapshots invisible and anonymous calls refused", async () => {
    await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    await seedCreator(CLERK_OTHER, "ben@example.com", "Ben");
    const app = makeApp();
    const saved = await callThemes(app, "save", {
      operation: "create",
      name: "Ada only",
      theme: snapshotTheme(),
    });
    const snapshotId = snapshotIdOf(saved.body);
    expect(snapshotId).not.toBe("");
    const foreignGet = await callThemes(
      app,
      "get",
      { themeId: snapshotId },
      cookieFor(CLERK_OTHER),
    );
    expect(foreignGet.statusCode).toBe(404);
    const foreignDelete = await callThemes(
      app,
      "delete",
      { themeId: snapshotId },
      cookieFor(CLERK_OTHER),
    );
    expect(foreignDelete.statusCode).toBe(404);
    const otherList = await callThemes(app, "list", {}, cookieFor(CLERK_OTHER));
    expect(rpcJson(otherList.body)["snapshots"]).toStrictEqual([]);
    const anonymous = await callThemes(app, "list", {}, null);
    expect(anonymous.statusCode).toBe(401);
    expect(rpcErrorCode(anonymous.body)).toBe("UNAUTHENTICATED");
  });

  it("rejects an invalid snapshot document before any write", async () => {
    await seedCreator(CLERK_OWNER, "ada@example.com", "Ada");
    const app = makeApp();
    const invalid = await callThemes(app, "save", {
      operation: "create",
      name: "Invalid",
      theme: { mode: "fixed-light" },
    });
    expect(invalid.statusCode).toBe(400);
    expect(rpcJson(invalid.body)).toMatchObject({
      code: "BAD_REQUEST",
      status: 400,
    });
    const list = await callThemes(app, "list", {});
    expect(rpcJson(list.body)["snapshots"]).toStrictEqual([]);
  });
});
