/**
 * Real Postgres 18 + Fastify + Clerk contract for the publish-review RPC
 * (T06.12, D231–D233, D237–D238, D241): owner-scoped readiness review of the
 * submitted current working state, every ticket-listed issue kind surfaced
 * field-linked, referenced assets revalidated through the readiness port (and
 * failing closed without one, D228/D238), a refused review preserving the
 * draft backup untouched, and no analytics events for a review (D240). The
 * asset-readiness port is an injected `vi.fn()` double (the sanctioned
 * port-double pattern).
 */
import { site } from "@saas/config/site";
import { schema } from "@saas/db";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";
import type { ReferencedAssetReadiness } from "../src/pages/asset-readiness";
import { loggerOptions } from "../src/logger";
import type { DraftCache, DraftCacheRefreshInput } from "../src/cache/drafts";
import { buildApp, type AppDeps } from "../src/server";
import {
  createDraftBackupStorage,
  type DraftBackupStorage,
} from "../src/storage/r2-drafts";
import { createTestClerkAuth, seedClerkUserCookie } from "./clerk-test-auth";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });
const APP_ORIGIN = site.urls.app;
const FIXED_NOW_MS = new Date("2026-12-22T10:00:00.000Z").getTime();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const BLOCK_ID = "01980600-0000-7000-8000-000000000001";
const ASSET_ID = "01980600-0000-7000-8000-0000000000f1";
const OTHER_ASSET_ID = "01980600-0000-7000-8000-0000000000f2";

interface ReviewDoubles {
  readonly analytics: ReturnType<typeof buildAnalyticsDouble>;
  readonly storage: DraftBackupStorage;
  readonly putDraft: ReturnType<typeof vi.fn>;
  readonly getDraft: ReturnType<typeof vi.fn>;
  readonly deleteDraft: ReturnType<typeof vi.fn>;
  readonly resolveReferencedAssets: (
    ownerId: string,
    assetIds: readonly string[],
  ) => Promise<ReadonlyMap<string, ReferencedAssetReadiness>>;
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

function buildReviewDoubles(
  readiness?: ReadonlyMap<string, ReferencedAssetReadiness>,
): ReviewDoubles {
  const putDraft = vi
    .fn()
    .mockResolvedValue({ status: "written", etag: "etag-1" });
  const getDraft = vi.fn().mockResolvedValue({ status: "absent" });
  const deleteDraft = vi.fn().mockResolvedValue({ status: "deleted" });
  const resolveReferencedAssets = vi.fn(
    (
      _ownerId: string,
      _assetIds: readonly string[],
    ): Promise<ReadonlyMap<string, ReferencedAssetReadiness>> =>
      Promise.resolve(readiness ?? new Map<string, ReferencedAssetReadiness>()),
  );
  return {
    analytics: buildAnalyticsDouble(),
    putDraft,
    getDraft,
    deleteDraft,
    resolveReferencedAssets,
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

function buildReviewApp(
  doubles: ReviewDoubles,
  withAssetReadiness: boolean,
  overrides: Partial<AppDeps> = {},
) {
  const draftCache: DraftCache = {
    refresh: vi.fn((_input: DraftCacheRefreshInput): Promise<void> =>
      Promise.resolve(),
    ),
  };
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
    auth: createTestClerkAuth(() => FIXED_NOW_MS),
    authEnv: {},
    analytics: doubles.analytics,
    cachePurger: {
      purgeSlug: (_slug: string) =>
        Promise.resolve({ status: "sent" } as const),
    },
    draftBackupStorage: doubles.storage,
    draftCache,
    ...(withAssetReadiness
      ? {
          assetReadiness: {
            resolveReferencedAssets: doubles.resolveReferencedAssets,
          },
        }
      : {}),
    ...overrides,
  });
}

async function signUpAndCookie(
  _app: ReturnType<typeof buildReviewApp>,
  email: string,
): Promise<string> {
  return seedClerkUserCookie(db, {
    email,
    now: new Date(FIXED_NOW_MS),
  });
}

async function callRpc(
  app: ReturnType<typeof buildReviewApp>,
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

async function createPage(
  app: ReturnType<typeof buildReviewApp>,
  cookie: string,
): Promise<string> {
  const created = await callRpc(app, cookie, "create", {
    title: "Studio",
    slug: `studio-${Math.random().toString(36).slice(2, 8)}`,
  });
  expect(created.statusCode).toBe(200);
  return String(rpcData(created.body)["id"]);
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});

const READY_DOCUMENT = {
  schemaVersion: 1,
  profile: { displayName: "Asha Brown", bio: "Sound designer." },
  blocks: [
    {
      id: BLOCK_ID,
      placement: {},
      visibility: { hidden: false, pinned: false },
      type: "divider",
      data: {},
    },
  ],
};

describe("pages.reviewPublish RPC on Postgres 18 (T06.12)", () => {
  it("reviews a complete current state as ready without touching drafts or events", async () => {
    const doubles = buildReviewDoubles();
    const app = buildReviewApp(doubles, false);
    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);

    const review = await callRpc(app, cookie, "reviewPublish", {
      pageId,
      document: READY_DOCUMENT,
    });
    expect(review.statusCode).toBe(200);
    expect(rpcData(review.body)).toStrictEqual({
      status: "ready",
      issues: [],
    });
    // A review is read-only: no backup write, no cache refresh, no new events
    // beyond the create's own page_created (D240).
    expect(doubles.putDraft).not.toHaveBeenCalled();
    expect(doubles.analytics.trackPageDraftSaved).not.toHaveBeenCalled();
    expect(doubles.analytics.trackPageCreated).toHaveBeenCalledTimes(1);
  });

  it("blocks incomplete and invalid content with field-linked issues and preserves the draft", async () => {
    const doubles = buildReviewDoubles();
    const app = buildReviewApp(doubles, false);
    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);

    // Seed a confirmed remote backup the refused review must preserve.
    const savedDocument = {
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [],
    };
    const saved = await callRpc(app, cookie, "saveDraft", {
      pageId,
      document: savedDocument,
    });
    expect(saved.statusCode).toBe(200);

    const review = await callRpc(app, cookie, "reviewPublish", {
      pageId,
      document: {
        schemaVersion: 1,
        profile: {},
        blocks: [
          {
            id: BLOCK_ID,
            placement: {},
            visibility: { hidden: false, pinned: false },
            type: "link",
            data: {},
          },
        ],
      },
    });
    expect(review.statusCode).toBe(200);
    const body = rpcData(review.body);
    expect(body["status"]).toBe("blocked");
    expect(body["issues"]).toEqual([
      {
        kind: "incomplete-input",
        blockId: null,
        field: "profile.displayName",
      },
      { kind: "incomplete-input", blockId: BLOCK_ID, field: "data.title" },
      {
        kind: "incomplete-input",
        blockId: BLOCK_ID,
        field: "data.destination",
      },
    ]);
    // The refused review performed no writes: the backup stays as saved.
    expect(doubles.putDraft).toHaveBeenCalledTimes(1);
  });

  it("reviews the submitted current state, not the last confirmed backup", async () => {
    const doubles = buildReviewDoubles();
    const app = buildReviewApp(doubles, false);
    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);

    // No backup exists at all; the current state still reviews ready.
    const review = await callRpc(app, cookie, "reviewPublish", {
      pageId,
      document: READY_DOCUMENT,
    });
    expect(review.statusCode).toBe(200);
    expect(rpcData(review.body)).toStrictEqual({ status: "ready", issues: [] });
    expect(doubles.getDraft).not.toHaveBeenCalled();
  });

  it("fails closed for referenced assets without an asset authority (D228, D238)", async () => {
    const doubles = buildReviewDoubles();
    const app = buildReviewApp(doubles, false);
    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);

    const review = await callRpc(app, cookie, "reviewPublish", {
      pageId,
      document: {
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [
          {
            id: BLOCK_ID,
            placement: {},
            visibility: { hidden: false, pinned: false },
            type: "image",
            data: { assetId: ASSET_ID, role: "decorative", alt: "" },
          },
        ],
      },
    });
    expect(review.statusCode).toBe(200);
    expect(rpcData(review.body)["issues"]).toEqual([
      { kind: "asset", blockId: BLOCK_ID, field: "data.assetId" },
    ]);
  });

  it("fails closed for a referenced page-profile avatar without an asset authority (T06.13, D238)", async () => {
    const doubles = buildReviewDoubles();
    const app = buildReviewApp(doubles, false);
    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);

    const review = await callRpc(app, cookie, "reviewPublish", {
      pageId,
      document: {
        schemaVersion: 1,
        profile: { displayName: "Asha", avatarAssetId: ASSET_ID },
        blocks: [],
      },
    });
    expect(review.statusCode).toBe(200);
    expect(rpcData(review.body)).toStrictEqual({
      status: "blocked",
      issues: [
        {
          kind: "asset",
          blockId: null,
          field: "profile.avatarAssetId",
        },
      ],
    });
  });

  it("revalidates referenced assets through the readiness port owner-scoped", async () => {
    const readiness = new Map<string, ReferencedAssetReadiness>([
      [ASSET_ID, "ready"],
      [OTHER_ASSET_ID, "unready"],
    ]);
    const doubles = buildReviewDoubles(readiness);
    const app = buildReviewApp(doubles, true);
    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);

    const review = await callRpc(app, cookie, "reviewPublish", {
      pageId,
      document: {
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [
          {
            id: BLOCK_ID,
            placement: {},
            visibility: { hidden: false, pinned: false },
            type: "image",
            data: { assetId: ASSET_ID, role: "decorative", alt: "" },
          },
          {
            id: OTHER_ASSET_ID,
            placement: {},
            visibility: { hidden: false, pinned: false },
            type: "image",
            data: {
              assetId: OTHER_ASSET_ID,
              role: "decorative",
              alt: "",
            },
          },
        ],
      },
    });
    expect(review.statusCode).toBe(200);
    expect(rpcData(review.body)["issues"]).toEqual([
      {
        kind: "asset",
        blockId: OTHER_ASSET_ID,
        field: "data.assetId",
      },
    ]);
    expect(doubles.resolveReferencedAssets).toHaveBeenCalledTimes(1);
    expect(doubles.resolveReferencedAssets).toHaveBeenCalledWith(
      expect.any(String),
      [ASSET_ID, OTHER_ASSET_ID],
    );
  });

  it("rejects an unowned asset verdict as an asset issue", async () => {
    const readiness = new Map<string, ReferencedAssetReadiness>([
      [ASSET_ID, "unowned"],
    ]);
    const doubles = buildReviewDoubles(readiness);
    const app = buildReviewApp(doubles, true);
    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);

    const review = await callRpc(app, cookie, "reviewPublish", {
      pageId,
      document: {
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [
          {
            id: BLOCK_ID,
            placement: {},
            visibility: { hidden: false, pinned: false },
            type: "link",
            data: {
              title: "Latest album",
              destination: "https://asha.example/album",
              thumbnailAssetId: ASSET_ID,
            },
          },
        ],
      },
    });
    expect(rpcData(review.body)["issues"]).toEqual([
      { kind: "asset", blockId: BLOCK_ID, field: "data.thumbnailAssetId" },
    ]);
  });

  it("requires an authenticated session and scopes the page to its owner", async () => {
    const doubles = buildReviewDoubles();
    const app = buildReviewApp(doubles, false);

    const unauthenticated = await callRpc(app, "", "reviewPublish", {
      pageId: BLOCK_ID,
      document: READY_DOCUMENT,
    });
    expect(unauthenticated.statusCode).toBe(401);

    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);
    const benCookie = await signUpAndCookie(app, "ben@example.com");
    const foreign = await callRpc(app, benCookie, "reviewPublish", {
      pageId,
      document: READY_DOCUMENT,
    });
    expect(foreign.statusCode).toBe(404);
  });

  it("reports destination and schedule issues with their kinds", async () => {
    const doubles = buildReviewDoubles();
    const app = buildReviewApp(doubles, false);
    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);

    const review = await callRpc(app, cookie, "reviewPublish", {
      pageId,
      document: {
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [
          {
            id: BLOCK_ID,
            placement: {},
            visibility: {
              hidden: false,
              pinned: false,
              startsAt: "2026-12-23T10:00:00Z",
              endsAt: "2026-12-23T09:00:00Z",
              timeZone: "Europe/Berlin",
            },
            type: "link",
            data: {
              title: "Latest album",
              destination: "ftp://asha.example/album",
            },
          },
        ],
      },
    });
    expect(review.statusCode).toBe(200);
    const issues = rpcData(review.body)["issues"];
    expect(issues).toContainEqual({
      kind: "destination",
      blockId: BLOCK_ID,
      field: "data.destination",
    });
    expect(issues).toContainEqual({
      kind: "schedule",
      blockId: BLOCK_ID,
      field: "visibility.endsAt",
    });
  });

  it("reviews a preserved future-version document as structurally unvalidatable", async () => {
    const doubles = buildReviewDoubles();
    const app = buildReviewApp(doubles, false);
    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);

    const review = await callRpc(app, cookie, "reviewPublish", {
      pageId,
      document: { schemaVersion: 9, blocks: [] },
    });
    expect(review.statusCode).toBe(200);
    expect(rpcData(review.body)["issues"]).toEqual([
      { kind: "structural", blockId: null, field: "schemaVersion" },
    ]);
  });

  it("rejects a malformed document at the contract boundary", async () => {
    const doubles = buildReviewDoubles();
    const app = buildReviewApp(doubles, false);
    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);

    const review = await callRpc(app, cookie, "reviewPublish", {
      pageId,
      document: { nope: true },
    });
    expect(review.statusCode).toBeGreaterThanOrEqual(400);
  });
});

describe("pages.reviewPublish with a scene (T08.02)", () => {
  it("reviews a complete document carrying a visitor-local scene as ready", async () => {
    const doubles = buildReviewDoubles();
    const app = buildReviewApp(doubles, false);
    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);

    const review = await callRpc(app, cookie, "reviewPublish", {
      pageId,
      document: { ...READY_DOCUMENT, scene: { timing: "visitor-local" } },
    });
    expect(review.statusCode).toBe(200);
    expect(rpcData(review.body)).toStrictEqual({
      status: "ready",
      issues: [],
    });
  });

  it("refuses a locked scene without its creator-selected phase", async () => {
    const doubles = buildReviewDoubles();
    const app = buildReviewApp(doubles, false);
    const cookie = await signUpAndCookie(app, "asha@example.com");
    const pageId = await createPage(app, cookie);

    const review = await callRpc(app, cookie, "reviewPublish", {
      pageId,
      document: { ...READY_DOCUMENT, scene: { timing: "locked" } },
    });
    // Review classifies the invalid scene into field-linked blocked issues
    // instead of rejecting generically (D233).
    expect(review.statusCode).toBe(200);
    expect(rpcData(review.body)).toStrictEqual({
      status: "blocked",
      issues: [
        expect.objectContaining({ kind: "structural", field: "scene.phase" }),
      ],
    });
  });
});
