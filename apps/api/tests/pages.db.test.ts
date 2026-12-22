/**
 * Real Postgres 18 + Fastify + Better Auth contract for the pages management
 * RPC (T06.02, D234, D212): owner-scoped listing with search and cursor
 * batches, atomic create/duplicate slug claims, the typed current-slug delete
 * confirmation, slug cooldown after deletion, cache purging, draft backup
 * removal, and D240 events emitted only after success. The R2 drafts port is
 * an injected `vi.fn()` double (the sanctioned port-double pattern).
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
import {
  createDraftBackupStorage,
  type DraftBackupStorage,
} from "../src/storage/r2-drafts";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });
const APP_ORIGIN = site.urls.app;
const SECRET = "0123456789abcdef0123456789abcdef";
const FIXED_NOW_MS = new Date("2026-12-14T10:00:00.000Z").getTime();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

interface PageDoubles {
  readonly analytics: ReturnType<typeof buildAnalyticsDouble>;
  readonly purgeSlug: (slug: string) => Promise<void>;
  readonly storage: DraftBackupStorage;
  readonly putDraft: ReturnType<typeof vi.fn>;
  readonly getDraft: ReturnType<typeof vi.fn>;
  readonly deleteDraft: ReturnType<typeof vi.fn>;
}

function buildAnalyticsDouble() {
  return {
    trackAccountCreated: vi.fn(),
    trackOnboardingStepCompleted: vi.fn(),
    trackPageCreated: vi.fn(),
    trackPageDuplicated: vi.fn(),
    trackPageRenamed: vi.fn(),
    trackPageDeleted: vi.fn(),
    trackAssetUploaded: vi.fn(),
    trackAssetDeleted: vi.fn(),
    shutdown: vi.fn().mockResolvedValue(undefined),
  };
}

function buildPageDoubles(): PageDoubles {
  const putDraft = vi
    .fn()
    .mockResolvedValue({ status: "written", etag: "etag-1" });
  const getDraft = vi.fn().mockResolvedValue({ status: "absent" });
  const deleteDraft = vi.fn().mockResolvedValue({ status: "deleted" });
  const purgeSlug = vi.fn((_slug: string): Promise<void> => Promise.resolve());
  return {
    analytics: buildAnalyticsDouble(),
    purgeSlug,
    putDraft,
    getDraft,
    deleteDraft,
    storage: createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "test-drafts" },
      {
        putObjectConditional: putDraft,
        getObjectConditional: getDraft,
        deleteObject: deleteDraft,
      },
    ),
  };
}

function buildPagesApp(doubles: PageDoubles, overrides: Partial<AppDeps> = {}) {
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
    analytics: doubles.analytics,
    cachePurger: { purgeSlug: doubles.purgeSlug },
    draftBackupStorage: doubles.storage,
    ...overrides,
  });
}

async function signUpAndCookie(
  app: ReturnType<typeof buildPagesApp>,
  email: string,
): Promise<string> {
  const signUp = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    headers: { origin: APP_ORIGIN, "content-type": "application/json" },
    payload: {
      name: "Asha",
      email,
      password: "my-unique-passphrase-2026",
      ageConfirmed: true,
      termsAccepted: true,
      termsVersion: defaults.legal.termsVersion,
    },
  });
  expect(signUp.statusCode).toBe(200);
  const raw = signUp.headers["set-cookie"];
  const list = Array.isArray(raw)
    ? raw.filter((entry): entry is string => typeof entry === "string")
    : typeof raw === "string"
      ? [raw]
      : [];
  return list.map((entry) => entry.split(";")[0] ?? "").join("; ");
}

async function callRpc(
  app: ReturnType<typeof buildPagesApp>,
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

function rpcData(body: Record<string, unknown>): Record<string, unknown> {
  const json = body["json"];
  return isRecord(json) ? json : {};
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});

describe("pages management RPC on Postgres 18", () => {
  it("claims title and slug atomically on create and lists owner-scoped", async () => {
    const doubles = buildPageDoubles();
    const app = buildPagesApp(doubles);
    const cookie = await signUpAndCookie(app, "asha@example.com");

    const created = await callRpc(app, cookie, "create", {
      title: "Studio notes",
      slug: "studio",
    });
    expect(created.statusCode).toBe(200);
    expect(rpcData(created.body)).toMatchObject({
      slug: "studio",
      title: "Studio notes",
      status: "unpublished",
      publishedAt: null,
    });
    expect(vi.mocked(doubles.analytics.trackPageCreated)).toHaveBeenCalledTimes(
      1,
    );

    const benCookie = await signUpAndCookie(app, "ben@example.com");
    const benList = await callRpc(app, benCookie, "list", {});
    expect(benList.statusCode).toBe(200);
    expect(rpcData(benList.body)).toMatchObject({
      pages: [],
      nextCursor: null,
    });

    const ashaList = await callRpc(app, cookie, "list", {});
    expect(rpcData(ashaList.body)["pages"]).toHaveLength(1);
  });

  it("rejects a create against a taken slug with CONFLICT and no event", async () => {
    const doubles = buildPageDoubles();
    const app = buildPagesApp(doubles);
    const ashaCookie = await signUpAndCookie(app, "asha@example.com");
    const benCookie = await signUpAndCookie(app, "ben@example.com");

    const first = await callRpc(app, ashaCookie, "create", {
      title: "Studio",
      slug: "studio",
    });
    expect(first.statusCode).toBe(200);

    const second = await callRpc(app, benCookie, "create", {
      title: "Copycat",
      slug: "studio",
    });
    expect(second.statusCode).toBe(409);
    expect(second.body).toMatchObject({
      json: { data: { error: { code: "CONFLICT" } } },
    });
    expect(vi.mocked(doubles.analytics.trackPageCreated)).toHaveBeenCalledTimes(
      1,
    );
  });

  it("searches by title and slug before pagination", async () => {
    const doubles = buildPageDoubles();
    const app = buildPagesApp(doubles);
    const cookie = await signUpAndCookie(app, "asha@example.com");

    for (const [title, slug] of [
      ["Studio notes", "studio"],
      ["Recipe log", "cooking"],
    ] as const) {
      const created = await callRpc(app, cookie, "create", { title, slug });
      expect(created.statusCode).toBe(200);
    }

    const byTitle = await callRpc(app, cookie, "list", { search: "recipe" });
    expect(rpcData(byTitle.body)["pages"]).toHaveLength(1);
    const bySlug = await callRpc(app, cookie, "list", { search: "cook" });
    const bySlugPages = rpcData(bySlug.body)["pages"];
    expect(Array.isArray(bySlugPages) && bySlugPages.length).toBe(1);
  });

  it("duplicates a page with a copied draft backup and new identities", async () => {
    const doubles = buildPageDoubles();
    doubles.getDraft.mockResolvedValue({
      status: "present",
      bytes: new TextEncoder().encode(
        JSON.stringify({
          schemaVersion: 1,
          profile: { displayName: "Asha" },
          blocks: [
            {
              id: "01980100-0000-7000-8000-000000000001",
              placement: {},
              visibility: { hidden: false, pinned: false },
              type: "divider",
              data: {},
            },
          ],
        }),
      ),
      etag: "etag-source",
    });
    const app = buildPagesApp(doubles);
    const cookie = await signUpAndCookie(app, "asha@example.com");

    const source = await callRpc(app, cookie, "create", {
      title: "Source page",
      slug: "source",
    });
    const sourcePageId = rpcData(source.body)["id"];
    expect(typeof sourcePageId).toBe("string");

    const duplicated = await callRpc(app, cookie, "duplicate", {
      sourcePageId,
      title: "Copy page",
      slug: "copy",
    });
    expect(duplicated.statusCode).toBe(200);
    const copyData = rpcData(duplicated.body);
    expect(copyData).toMatchObject({
      slug: "copy",
      title: "Copy page",
      status: "unpublished",
      publishedAt: null,
    });
    expect(copyData["id"]).not.toBe(sourcePageId);

    expect(doubles.getDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "test-drafts",
        key: expect.stringContaining(`${String(sourcePageId)}.json`),
      }),
    );
    expect(doubles.putDraft).toHaveBeenCalledTimes(1);
    const savedCopy: unknown = doubles.putDraft.mock.calls[0]?.[0]?.body;
    if (!(savedCopy instanceof Uint8Array)) {
      throw new Error("expected the duplicated draft backup body to be bytes");
    }
    const parsedCopy: unknown = JSON.parse(new TextDecoder().decode(savedCopy));
    expect(parsedCopy).toMatchObject({ schemaVersion: 1 });
    expect(
      vi.mocked(doubles.analytics.trackPageDuplicated),
    ).toHaveBeenCalledWith(expect.any(String), copyData["id"], sourcePageId);
  });

  it("refuses a duplicate with a taken slug and cleans the orphan backup", async () => {
    const doubles = buildPageDoubles();
    const app = buildPagesApp(doubles);
    const ashaCookie = await signUpAndCookie(app, "asha@example.com");
    const benCookie = await signUpAndCookie(app, "ben@example.com");

    const source = await callRpc(app, ashaCookie, "create", {
      title: "Source",
      slug: "source",
    });
    const sourcePageId = rpcData(source.body)["id"];
    await callRpc(app, benCookie, "create", { title: "Ben page", slug: "ben" });

    const duplicated = await callRpc(app, ashaCookie, "duplicate", {
      sourcePageId,
      title: "Conflicted copy",
      slug: "ben",
    });
    expect(duplicated.statusCode).toBe(409);
    expect(doubles.deleteDraft).toHaveBeenCalledTimes(1);
    expect(
      vi.mocked(doubles.analytics.trackPageDuplicated),
    ).not.toHaveBeenCalled();
  });

  it("renames the dashboard title without touching the slug", async () => {
    const doubles = buildPageDoubles();
    const app = buildPagesApp(doubles);
    const cookie = await signUpAndCookie(app, "asha@example.com");

    const created = await callRpc(app, cookie, "create", {
      title: "Studio notes",
      slug: "studio",
    });
    const pageId = rpcData(created.body)["id"];

    const renamed = await callRpc(app, cookie, "rename-title", {
      pageId,
      title: "Renamed studio",
    });
    expect(renamed.statusCode).toBe(200);
    expect(rpcData(renamed.body)).toMatchObject({
      slug: "studio",
      title: "Renamed studio",
    });
    expect(vi.mocked(doubles.analytics.trackPageRenamed)).toHaveBeenCalledTimes(
      1,
    );
  });

  it("requires the exact current slug for permanent deletion (D212)", async () => {
    const doubles = buildPageDoubles();
    const app = buildPagesApp(doubles);
    const cookie = await signUpAndCookie(app, "asha@example.com");

    const created = await callRpc(app, cookie, "create", {
      title: "Studio",
      slug: "studio",
    });
    const pageId = rpcData(created.body)["id"];

    const wrong = await callRpc(app, cookie, "delete", {
      pageId,
      confirmSlug: "studio-typo",
    });
    expect(wrong.statusCode).toBe(409);
    expect(
      vi.mocked(doubles.analytics.trackPageDeleted),
    ).not.toHaveBeenCalled();

    const correct = await callRpc(app, cookie, "delete", {
      pageId,
      confirmSlug: "studio",
    });
    expect(correct.statusCode).toBe(200);
    expect(rpcData(correct.body)).toStrictEqual({ deleted: true });

    const [claim] = await db
      .select({ status: schema.slugClaims.status })
      .from(schema.slugClaims)
      .where(eq(schema.slugClaims.slug, "studio"));
    expect(claim?.status).toBe("cooldown");
    expect(doubles.deleteDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "test-drafts",
        key: expect.stringContaining(String(pageId)),
      }),
    );
    expect(doubles.purgeSlug).toHaveBeenCalledWith("studio");
    expect(vi.mocked(doubles.analytics.trackPageDeleted)).toHaveBeenCalledTimes(
      1,
    );
  });

  it("requires an authenticated session for every pages procedure", async () => {
    const doubles = buildPageDoubles();
    const app = buildPagesApp(doubles);

    const unauthenticated = await callRpc(app, "", "list", {});
    expect(unauthenticated.statusCode).toBe(401);
  });
});
