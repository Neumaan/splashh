/**
 * Real Postgres 18 + Fastify + Clerk contract for the T07.02 publish
 * pipeline: owner isolation, immutable snapshot activation, all-enabled
 * destination validation, no-op republish, denied entitlement preserving
 * draft/live state, injected purge failure with recoverable failure inside the
 * 60-second budget and same-revision resume, queued C with late-B retry
 * fencing, autonomous delayed-follow-up retry and C advance without a read,
 * disabled purge never reporting success, non-blocking async
 * share-image/sitemap work, and image media placement promotion with lost-live
 * media purge before activation.
 *
 * Upstream owners (T13.01 entitlement, T07.05 destination evidence, T07.03
 * short-link provisioning, T07.09/T07.10 async executors and cache purge) are
 * injected `vi.fn()` port doubles; every row, lock, fence and transaction runs
 * against the real database. The real billing fixture (D241) remains open
 * until T13.01 ships.
 */
import { createAuth } from "@saas/auth";
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import { schema, upsertClerkUser, upsertDraftMediaPlacement } from "@saas/db";
import { and, asc, eq } from "drizzle-orm";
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

import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";
import type { DraftCache, DraftCacheRefreshInput } from "../src/cache/drafts";
import type { PurgeResult } from "../src/cache/purge";
import { loggerOptions } from "../src/logger";
import { createJobPorts } from "../src/jobs/ports";
import type { ReferencedAssetReadiness } from "../src/pages/asset-readiness";
import { processOwnedPublicationAsyncStep } from "../src/publish/async-job";
import type {
  PublicationDestinationVerdict,
  ShortLinkProvisionResult,
} from "../src/publish/ports";
import {
  advanceOwnedPublication,
  type PublicationServiceDeps,
} from "../src/publish/service";
import { buildApp, type AppDeps } from "../src/server";
import {
  createDraftBackupStorage,
  type DraftBackupStorage,
} from "../src/storage/r2-drafts";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });
const APP_ORIGIN = site.urls.app;
const BASE_NOW_MS = new Date("2026-12-23T10:00:00.000Z").getTime();
const BUDGET_PLUS_ONE_MS = (limits.publish.automaticBudgetSeconds + 1) * 1000;

const LINK_BLOCK_A = "01980700-0000-7000-8000-000000000001";
const LINK_BLOCK_B = "01980700-0000-7000-8000-000000000002";
const DIVIDER_BLOCK = "01980700-0000-7000-8000-000000000003";
const IMAGE_BLOCK = "01980700-0000-7000-8000-000000000004";
const STALE_IMAGE_BLOCK = "01980700-0000-7000-8000-000000000005";
const ASSET_ID = "01980700-0000-7000-8000-0000000000f1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function rpcJson(body: Record<string, unknown>): Record<string, unknown> {
  const json = body["json"];
  return isRecord(json) ? json : {};
}

function rpcData(body: Record<string, unknown>): Record<string, unknown> {
  return rpcJson(body);
}

function rpcError(body: Record<string, unknown>): Record<string, unknown> {
  const json = rpcJson(body);
  for (const candidate of [
    json["error"],
    isRecord(json["data"]) ? json["data"]["error"] : undefined,
    body["error"],
  ]) {
    if (isRecord(candidate)) {
      return candidate;
    }
  }
  return {};
}

function rpcErrorCode(body: Record<string, unknown>): unknown {
  const direct = rpcError(body);
  if (direct["code"] !== undefined) {
    return direct["code"];
  }
  const data = direct["data"];
  if (isRecord(data) && isRecord(data["error"])) {
    return data["error"]["code"];
  }
  return undefined;
}

function rpcErrorMessage(body: Record<string, unknown>): unknown {
  const direct = rpcError(body);
  if (direct["message"] !== undefined) {
    return direct["message"];
  }
  const data = direct["data"];
  if (isRecord(data) && isRecord(data["error"])) {
    return data["error"]["message"];
  }
  return undefined;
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

interface MutablePorts {
  nowMs: number;
  entitled: boolean;
  withPurger: boolean;
  scheduleAdvance: (input: ScheduledAdvance) => Promise<void>;
  purgeSlug: (slug: string) => Promise<PurgeResult>;
  purgeMediaAssets: (
    assetIds: readonly string[],
    slugs: readonly string[],
  ) => Promise<PurgeResult>;
  shortLinks: () => Promise<ShortLinkProvisionResult>;
  destinations: (
    destinations: readonly string[],
  ) => ReadonlyMap<string, PublicationDestinationVerdict>;
  assetReadiness: ReadonlyMap<string, ReferencedAssetReadiness>;
}

interface ScheduledAdvance {
  readonly userId: string;
  readonly pageId: string;
  readonly dueAt: Date;
}

interface DelayedScheduler {
  readonly schedule: (input: ScheduledAdvance) => Promise<void>;
  readonly pending: Map<string, ScheduledAdvance>;
  takeNext(): ScheduledAdvance | undefined;
}

function createDelayedScheduler(
  scheduleImpl: (input: ScheduledAdvance) => Promise<void>,
): DelayedScheduler {
  const pending = new Map<string, ScheduledAdvance>();
  const schedule = vi.fn(async (input: ScheduledAdvance): Promise<void> => {
    await scheduleImpl(input);
    pending.set(`${input.pageId}:${input.dueAt.getTime()}`, input);
  });
  return {
    schedule,
    pending,
    takeNext(): ScheduledAdvance | undefined {
      const next = [...pending.values()].toSorted(
        (left, right) => left.dueAt.getTime() - right.dueAt.getTime(),
      )[0];
      if (next === undefined) {
        return undefined;
      }
      pending.delete(`${next.pageId}:${next.dueAt.getTime()}`);
      return next;
    },
  };
}

let ports: MutablePorts;

function resetPorts(): void {
  ports = {
    nowMs: BASE_NOW_MS,
    entitled: true,
    withPurger: true,
    scheduleAdvance: () => Promise.resolve(),
    purgeSlug: () => Promise.resolve({ status: "sent" }),
    purgeMediaAssets: () => Promise.resolve({ status: "sent" }),
    shortLinks: () => Promise.resolve({ ok: true }),
    destinations: (destinations) =>
      new Map(destinations.map((destination) => [destination, "allow"])),
    assetReadiness: new Map(),
  };
}

interface PublishDoubles {
  readonly app: ReturnType<typeof buildApp>;
  readonly analytics: ReturnType<typeof buildAnalyticsDouble>;
  readonly purgeSlug: ReturnType<typeof vi.fn>;
  readonly purgeMediaAssets: ReturnType<typeof vi.fn>;
  readonly shortLinks: ReturnType<typeof vi.fn>;
  readonly destinationCheck: ReturnType<typeof vi.fn>;
  readonly queue: ReturnType<typeof vi.fn>;
  readonly alert: ReturnType<typeof vi.fn>;
  readonly scheduler: DelayedScheduler;
  readonly publication: Omit<PublicationServiceDeps, "db" | "logger">;
  readonly putDraft: ReturnType<typeof vi.fn>;
  readonly getDraft: ReturnType<typeof vi.fn>;
  readonly deleteDraft: ReturnType<typeof vi.fn>;
  readonly storage: DraftBackupStorage;
}

function buildPublishDoubles(overrides: Partial<AppDeps> = {}): PublishDoubles {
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
      const now = new Date(ports.nowMs);
      return Promise.resolve({
        clerkUserId,
        sessionId: `sess_${clerkUserId}`,
        authTime: now,
        expiresAt: new Date(now.getTime() + 86_400_000),
      });
    },
  });
  const analytics = buildAnalyticsDouble();
  const purgeSlug = vi.fn((slug: string) => ports.purgeSlug(slug));
  const purgeMediaAssets = vi.fn(
    (assetIds: readonly string[], slugs: readonly string[]) =>
      ports.purgeMediaAssets(assetIds, slugs),
  );
  const shortLinks = vi.fn(() => ports.shortLinks());
  const destinationCheck = vi.fn((input: { destinations: readonly string[] }) =>
    Promise.resolve(ports.destinations(input.destinations)),
  );
  const queue = vi.fn(() => Promise.resolve());
  const alert = vi.fn(() => Promise.resolve());
  const scheduler = createDelayedScheduler((input) =>
    ports.scheduleAdvance(input),
  );
  const putDraft = vi
    .fn()
    .mockResolvedValue({ status: "written", etag: "etag-1" });
  const getDraft = vi.fn().mockResolvedValue({ status: "absent" });
  const deleteDraft = vi.fn().mockResolvedValue({ status: "deleted" });
  const storage = createDraftBackupStorage(
    { R2_DRAFTS_BUCKET: "test-drafts" },
    {
      putObjectConditional: putDraft,
      getObjectConditional: getDraft,
      deleteObject: deleteDraft,
    },
  );
  const draftCache: DraftCache = {
    refresh: vi.fn((_input: DraftCacheRefreshInput): Promise<void> =>
      Promise.resolve(),
    ),
  };
  const assetReadiness =
    ports.assetReadiness.size > 0
      ? {
          resolveReferencedAssets: (
            _ownerId: string,
            assetIds: readonly string[],
          ) =>
            Promise.resolve(
              new Map(
                assetIds
                  .filter((id) => ports.assetReadiness.has(id))
                  .map((id) => [id, ports.assetReadiness.get(id) ?? "unready"]),
              ),
            ),
        }
      : undefined;
  const publication: Omit<PublicationServiceDeps, "db" | "logger"> = {
    analytics,
    ...(ports.withPurger
      ? { cachePurger: { purgeSlug, purgeMediaAssets } }
      : {}),
    ...(assetReadiness === undefined ? {} : { assetReadiness }),
    publicationEntitlement: {
      evaluatePublicationEntitlement: () =>
        Promise.resolve(
          ports.entitled
            ? { entitled: true as const }
            : { entitled: false as const, reason: "subscription_inactive" },
        ),
    },
    destinationSafety: { checkDestinations: destinationCheck },
    shortLinks: { ensureShortLinks: shortLinks },
    publicationQueue: { enqueue: queue },
    alert: { alert },
    publicationScheduler: { schedule: scheduler.schedule },
  };
  const app = buildApp({
    db: { ping: () => pool.query("select 1").then(() => undefined) },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 1, nowMs: () => ports.nowMs },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    dbClient: db,
    auth,
    authEnv: {},
    analytics,
    ...(ports.withPurger
      ? { cachePurger: { purgeSlug, purgeMediaAssets } }
      : {}),
    draftBackupStorage: storage,
    draftCache,
    publicationEntitlement: publication.publicationEntitlement,
    destinationSafety: publication.destinationSafety,
    shortLinks: publication.shortLinks,
    publicationQueue: publication.publicationQueue,
    publicationAlert: publication.alert,
    publicationScheduler: publication.publicationScheduler,
    ...(assetReadiness === undefined ? {} : { assetReadiness }),
    ...overrides,
  });
  return {
    app,
    analytics,
    purgeSlug,
    purgeMediaAssets,
    shortLinks,
    destinationCheck,
    queue,
    alert,
    scheduler,
    publication,
    putDraft,
    getDraft,
    deleteDraft,
    storage,
  };
}

async function signUpAndCookie(
  _app: ReturnType<typeof buildApp>,
  email: string,
): Promise<string> {
  const clerkUserId = `user_test_${email.split("@")[0] ?? "creator"}`;
  await upsertClerkUser(db, {
    clerkUserId,
    email,
    emailVerified: true,
    name: "Asha",
    now: new Date(ports.nowMs),
  });
  return `__session=${encodeURIComponent(clerkUserId)}`;
}

async function userIdByEmail(email: string): Promise<string> {
  const [row] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.email, email.toLowerCase()))
    .limit(1);
  if (row === undefined) {
    throw new Error(`expected a signed-up user for ${email}`);
  }
  return row.id;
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

function linkBlock(
  id: string,
  destination: string,
  title = "Album",
): Record<string, unknown> {
  return {
    id,
    placement: {},
    visibility: { hidden: false, pinned: false },
    type: "link",
    data: { title, destination },
  };
}

function dividerDocument(displayName = "Asha Brown", bio = "Sound designer.") {
  return {
    schemaVersion: 1,
    profile: { displayName, bio },
    blocks: [
      {
        id: DIVIDER_BLOCK,
        placement: {},
        visibility: { hidden: false, pinned: false },
        type: "divider",
        data: {},
      },
    ],
  };
}

function linkDocument(destination: string) {
  return {
    schemaVersion: 1,
    profile: { displayName: "Asha Brown" },
    blocks: [linkBlock(LINK_BLOCK_A, destination)],
  };
}

async function revisionsFor(pageId: string) {
  return db
    .select()
    .from(schema.pageRevisions)
    .where(eq(schema.pageRevisions.pageId, pageId))
    .orderBy(asc(schema.pageRevisions.revisionNumber));
}

async function publicationsFor(pageId: string) {
  return db
    .select()
    .from(schema.pagePublications)
    .where(eq(schema.pagePublications.pageId, pageId))
    .orderBy(asc(schema.pagePublications.revisionNumber));
}

async function publicationSteps(publicationId: string) {
  return db
    .select()
    .from(schema.pagePublicationSteps)
    .where(eq(schema.pagePublicationSteps.publicationId, publicationId))
    .orderBy(asc(schema.pagePublicationSteps.kind));
}

async function pageRow(pageId: string) {
  const [row] = await db
    .select()
    .from(schema.pages)
    .where(eq(schema.pages.id, pageId))
    .limit(1);
  if (row === undefined) {
    throw new Error("expected page row");
  }
  return row;
}

async function publish(
  app: ReturnType<typeof buildApp>,
  cookie: string,
  pageId: string,
  document: unknown,
) {
  const response = await callRpc(app, cookie, "publish", { pageId, document });
  return {
    statusCode: response.statusCode,
    data: rpcData(response.body),
    body: response.body,
  };
}

beforeEach(async () => {
  resetPorts();
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});
afterAll(async () => {
  await pool.end();
});

describe("publish pipeline RPC on Postgres 18 (T07.02)", () => {
  it("publishes revision-atomically, no-ops unchanged republish, isolates owners and copies the live snapshot fallback", async () => {
    const doubles = buildPublishDoubles();
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const userId = await userIdByEmail("asha@example.com");
    const pageId = await createPage(doubles.app, cookie, "studio");
    const document = dividerDocument();

    const first = await publish(doubles.app, cookie, pageId, document);
    expect(first.statusCode).toBe(200);
    expect(first.data["outcome"]).toBe("published");
    expect(first.data["issues"]).toEqual([]);
    const firstPublication = first.data["publication"];
    expect(firstPublication).toMatchObject({
      status: "published",
      revisionNumber: 1,
      failureReason: null,
    });
    if (!isRecord(firstPublication)) {
      throw new Error("expected publication view");
    }
    const publicationId = String(firstPublication["id"]);

    const live = await pageRow(pageId);
    expect(live.status).toBe("live");
    expect(live.publishedAt).not.toBeNull();
    const revisions = await revisionsFor(pageId);
    expect(revisions).toHaveLength(1);
    expect(live.publishedVersionId).toBe(revisions[0]?.id);
    expect(revisions[0]?.document).toStrictEqual(document);
    expect(revisions[0]?.contentHash.length).toBeGreaterThan(0);

    const steps = await publicationSteps(publicationId);
    expect(
      steps
        .filter((step) => step.required)
        .map((step) => [step.kind, step.status]),
    ).toEqual([
      ["short_links", "completed"],
      ["origin_activation", "completed"],
      ["cache_purge", "completed"],
    ]);
    expect(doubles.shortLinks).toHaveBeenCalledTimes(1);
    expect(doubles.shortLinks).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        pageId,
        revisionId: revisions[0]?.id,
        document,
      }),
    );
    expect(doubles.purgeSlug).toHaveBeenCalledTimes(1);
    expect(doubles.purgeSlug).toHaveBeenCalledWith("studio");
    expect(doubles.queue).toHaveBeenCalledTimes(2);
    expect(doubles.queue).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        pageId,
        publicationId,
        kind: "share_image",
      }),
    );
    expect(doubles.queue).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        pageId,
        publicationId,
        kind: "sitemap",
      }),
    );
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(1);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledWith(
      userId,
      pageId,
    );

    const noop = await publish(doubles.app, cookie, pageId, document);
    expect(noop.statusCode).toBe(200);
    expect(noop.data["outcome"]).toBe("noop");
    expect(noop.data["issues"]).toEqual([]);
    expect(noop.data["publication"]).toMatchObject({ id: publicationId });
    expect(await revisionsFor(pageId)).toHaveLength(1);
    expect(await publicationsFor(pageId)).toHaveLength(1);
    expect(doubles.purgeSlug).toHaveBeenCalledTimes(1);
    expect(doubles.shortLinks).toHaveBeenCalledTimes(1);
    expect(doubles.queue).toHaveBeenCalledTimes(2);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(1);

    // Owner isolation across every publication entry point.
    const benCookie = await signUpAndCookie(doubles.app, "ben@example.com");
    const foreignPublish = await publish(
      doubles.app,
      benCookie,
      pageId,
      dividerDocument("Ben", "Not mine."),
    );
    expect(foreignPublish.statusCode).toBe(404);
    const foreignPublication = await callRpc(
      doubles.app,
      benCookie,
      "publication",
      {
        pageId,
      },
    );
    expect(foreignPublication.statusCode).toBe(404);
    const foreignRetry = await callRpc(doubles.app, benCookie, "retryPublish", {
      pageId,
      publicationId,
    });
    expect(foreignRetry.statusCode).toBe(404);
    const foreignUnpublish = await callRpc(
      doubles.app,
      benCookie,
      "unpublish",
      {
        pageId,
      },
    );
    expect(foreignUnpublish.statusCode).toBe(404);

    const unauthenticated = await callRpc(doubles.app, "", "publish", {
      pageId,
      document,
    });
    expect(unauthenticated.statusCode).toBe(401);

    const view = await callRpc(doubles.app, cookie, "publication", { pageId });
    expect(view.statusCode).toBe(200);
    expect(rpcData(view.body)).toMatchObject({
      pageId,
      pageStatus: "live",
      publishedVersionId: revisions[0]?.id,
      publication: { id: publicationId, status: "published" },
    });

    // Duplicate falls back to the immutable published snapshot when no draft
    // backup is present (D234): it copies the live document, never empty.
    const duplicated = await callRpc(doubles.app, cookie, "duplicate", {
      sourcePageId: pageId,
      title: "Copy",
      slug: "copy",
    });
    expect(duplicated.statusCode).toBe(200);
    const savedCopy = doubles.putDraft.mock.calls.at(-1)?.[0]?.body;
    if (!(savedCopy instanceof Uint8Array)) {
      throw new Error("expected duplicate draft backup to be written");
    }
    const parsedCopy: unknown = JSON.parse(new TextDecoder().decode(savedCopy));
    expect(parsedCopy).toMatchObject({
      schemaVersion: 1,
      profile: document.profile,
      blocks: [{ type: "divider" }],
    });
    if (!isRecord(parsedCopy) || !Array.isArray(parsedCopy["blocks"])) {
      throw new Error("expected duplicate copy blocks");
    }
    const firstCopiedBlock = parsedCopy["blocks"][0];
    expect(
      isRecord(firstCopiedBlock) ? firstCopiedBlock["id"] : undefined,
    ).not.toBe(DIVIDER_BLOCK);
  });

  it("validates every enabled destination, explains unresolved destinations and allows removal", async () => {
    const doubles = buildPublishDoubles();
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const pageId = await createPage(doubles.app, cookie, "destinations");

    const allowedDestination = "https://asha.example/album";
    const unresolvedDestination = "https://asha.example/unresolved";
    const first = await publish(
      doubles.app,
      cookie,
      pageId,
      linkDocument(allowedDestination),
    );
    expect(first.data["outcome"]).toBe("published");
    const liveAfterFirst = await pageRow(pageId);
    expect(liveAfterFirst.status).toBe("live");
    expect(doubles.destinationCheck).toHaveBeenCalledWith(
      expect.objectContaining({
        destinations: [allowedDestination],
        recheckAfterHours: limits.publish.destinationRecheckHours,
        evidenceHours: limits.publish.destinationEvidenceHours,
      }),
    );

    const bothLinks = {
      schemaVersion: 1,
      profile: { displayName: "Asha Brown" },
      blocks: [
        linkBlock(LINK_BLOCK_A, allowedDestination),
        linkBlock(LINK_BLOCK_B, unresolvedDestination, "Second"),
      ],
    };
    ports.destinations = (destinations) =>
      new Map(
        destinations.map((destination) => [
          destination,
          destination === unresolvedDestination ? "unresolved" : "allow",
        ]),
      );
    const blocked = await publish(doubles.app, cookie, pageId, bothLinks);
    expect(blocked.statusCode).toBe(200);
    expect(blocked.data["outcome"]).toBe("blocked");
    expect(blocked.data["issues"]).toEqual([
      {
        kind: "destination",
        blockId: LINK_BLOCK_B,
        field: "data.destination",
        reason: "destination_safety.unverified",
      },
    ]);
    const liveAfterBlocked = await pageRow(pageId);
    expect(liveAfterBlocked.publishedVersionId).toBe(
      liveAfterFirst.publishedVersionId,
    );
    expect(await revisionsFor(pageId)).toHaveLength(1);
    expect(await publicationsFor(pageId)).toHaveLength(1);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(1);

    // Explicit unsafe match blocks immediately and reports its own reason.
    ports.destinations = (destinations) =>
      new Map(
        destinations.map((destination) => [
          destination,
          destination === unresolvedDestination ? "block" : "allow",
        ]),
      );
    const blockedVerdict = await publish(
      doubles.app,
      cookie,
      pageId,
      bothLinks,
    );
    expect(blockedVerdict.data["outcome"]).toBe("blocked");
    expect(blockedVerdict.data["issues"]).toEqual([
      {
        kind: "destination",
        blockId: LINK_BLOCK_B,
        field: "data.destination",
        reason: "destination_safety.blocked",
      },
    ]);

    // Non-HTTPS/443 destinations fail the publication boundary before any
    // provider evidence lookup.
    const insecure = await publish(
      doubles.app,
      cookie,
      pageId,
      linkDocument("http://insecure.example/album"),
    );
    expect(insecure.data["outcome"]).toBe("blocked");
    expect(insecure.data["issues"]).toEqual([
      {
        kind: "destination",
        blockId: LINK_BLOCK_A,
        field: "data.destination",
        reason: "destination_safety.insecure",
      },
    ]);
    for (const call of doubles.destinationCheck.mock.calls) {
      const input: unknown = call[0];
      if (!isRecord(input) || !Array.isArray(input["destinations"])) {
        throw new Error("expected destination check input");
      }
      expect(input["destinations"]).not.toContain(
        "http://insecure.example/album",
      );
    }

    // Removing the unresolved destination allows a new revision to publish.
    const removed = await publish(
      doubles.app,
      cookie,
      pageId,
      dividerDocument("Asha Brown", "Without the unresolved link."),
    );
    expect(removed.data["outcome"]).toBe("published");
    const liveAfterRemoval = await pageRow(pageId);
    expect(liveAfterRemoval.publishedVersionId).not.toBe(
      liveAfterFirst.publishedVersionId,
    );
    expect(await revisionsFor(pageId)).toHaveLength(2);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(2);
  });

  it("denies publish without active entitlement while preserving draft and live state", async () => {
    const doubles = buildPublishDoubles();
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const pageId = await createPage(doubles.app, cookie, "entitled");
    expect(
      (await publish(doubles.app, cookie, pageId, dividerDocument())).data[
        "outcome"
      ],
    ).toBe("published");
    const liveBefore = await pageRow(pageId);
    const revisionCountBefore = (await revisionsFor(pageId)).length;

    const draftDocument = dividerDocument("Asha Brown", "Saved draft.");
    const saved = await callRpc(doubles.app, cookie, "saveDraft", {
      pageId,
      document: draftDocument,
    });
    expect(saved.statusCode).toBe(200);
    const putCountBefore = doubles.putDraft.mock.calls.length;

    ports.entitled = false;
    const denied = await publish(
      doubles.app,
      cookie,
      pageId,
      dividerDocument("Asha Brown", "Refused edit."),
    );
    expect(denied.statusCode).toBe(403);
    expect(rpcErrorCode(denied.body)).toBe("FORBIDDEN");
    expect(rpcErrorMessage(denied.body)).toBe(
      "Active subscription required to publish",
    );
    expect(doubles.putDraft.mock.calls.length).toBe(putCountBefore);
    expect(doubles.deleteDraft).not.toHaveBeenCalled();
    const liveAfter = await pageRow(pageId);
    expect(liveAfter.status).toBe("live");
    expect(liveAfter.publishedVersionId).toBe(liveBefore.publishedVersionId);
    expect(await revisionsFor(pageId)).toHaveLength(revisionCountBefore);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(1);

    // An unsubscribed creator with an unpublished page gets the same refusal
    // and no revision, publication or side-effect is written.
    const secondPageId = await createPage(doubles.app, cookie, "refused");
    const refused = await publish(
      doubles.app,
      cookie,
      secondPageId,
      dividerDocument("Asha", "Never live."),
    );
    expect(refused.statusCode).toBe(403);
    expect(rpcErrorCode(refused.body)).toBe("FORBIDDEN");
    const unpublished = await pageRow(secondPageId);
    expect(unpublished.status).toBe("unpublished");
    expect(unpublished.publishedVersionId).toBeNull();
    expect(unpublished.publishedAt).toBeNull();
    expect(await revisionsFor(secondPageId)).toHaveLength(0);
    expect(await publicationsFor(secondPageId)).toHaveLength(0);
    expect(doubles.shortLinks).toHaveBeenCalledTimes(1);
    expect(doubles.purgeSlug).toHaveBeenCalledTimes(1);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(1);
  });

  it("shows Publishing then recoverable failure within 60s and resumes completed steps on same-revision retry", async () => {
    let purgeAttempts = 0;
    let purgeShouldSucceed = false;
    ports.purgeSlug = () => {
      purgeAttempts += 1;
      return Promise.resolve(
        purgeShouldSucceed
          ? { status: "sent" }
          : { status: "failed", code: "UPSTREAM_TIMEOUT" },
      );
    };
    const doubles = buildPublishDoubles();
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const pageId = await createPage(doubles.app, cookie, "retry");
    const document = dividerDocument();

    const first = await publish(doubles.app, cookie, pageId, document);
    expect(first.statusCode).toBe(200);
    expect(first.data["outcome"]).toBe("publishing");
    const view = first.data["publication"];
    if (!isRecord(view)) {
      throw new Error("expected publication view");
    }
    const publicationId = String(view["id"]);
    expect(view["status"]).toBe("publishing");
    expect(doubles.analytics.trackPagePublished).not.toHaveBeenCalled();
    expect(doubles.shortLinks).toHaveBeenCalledTimes(1);

    const failedSteps = await publicationSteps(publicationId);
    expect(
      failedSteps
        .filter((step) => step.required)
        .map((step) => [step.kind, step.status, step.lastError]),
    ).toEqual([
      ["short_links", "completed", null],
      ["origin_activation", "completed", null],
      ["cache_purge", "failed", "cache_purge_failed:UPSTREAM_TIMEOUT"],
    ]);
    const revisions = await revisionsFor(pageId);
    expect(revisions).toHaveLength(1);
    expect((await pageRow(pageId)).publishedVersionId).toBe(revisions[0]?.id);

    // A crash after beginning the step leaves it pending; still Publishing
    // inside the budget and reading it resumes the incomplete required step
    // without repeating completed work.
    await db
      .update(schema.pagePublicationSteps)
      .set({ status: "pending" })
      .where(
        and(
          eq(schema.pagePublicationSteps.pageId, pageId),
          eq(schema.pagePublicationSteps.kind, "cache_purge"),
        ),
      );
    expect(doubles.purgeSlug).toHaveBeenCalledTimes(1);
    ports.nowMs = BASE_NOW_MS + BUDGET_PLUS_ONE_MS / 2;
    const inBudget = await callRpc(doubles.app, cookie, "publication", {
      pageId,
    });
    expect(inBudget.statusCode).toBe(200);
    expect(rpcData(inBudget.body)).toMatchObject({
      pageStatus: "live",
      publication: { id: publicationId, status: "publishing" },
    });
    expect(doubles.purgeSlug).toHaveBeenCalledTimes(2);
    expect(doubles.shortLinks).toHaveBeenCalledTimes(1);

    // Past the automatic budget the attempt becomes a recoverable failure.
    ports.nowMs = BASE_NOW_MS + BUDGET_PLUS_ONE_MS;
    const expired = await callRpc(doubles.app, cookie, "publication", {
      pageId,
    });
    expect(expired.statusCode).toBe(200);
    expect(rpcData(expired.body)).toMatchObject({
      pageStatus: "live",
      publication: {
        id: publicationId,
        status: "failed",
        failureReason: "automatic_budget_exhausted",
      },
    });

    purgeShouldSucceed = true;
    const retried = await callRpc(doubles.app, cookie, "retryPublish", {
      pageId,
      publicationId,
    });
    expect(retried.statusCode).toBe(200);
    expect(rpcData(retried.body)).toMatchObject({
      outcome: "published",
      issues: [],
      publication: { id: publicationId, status: "published" },
    });
    // Same immutable revision, completed steps preserved, only purge retried.
    expect(await revisionsFor(pageId)).toHaveLength(1);
    expect(doubles.shortLinks).toHaveBeenCalledTimes(1);
    expect(doubles.purgeSlug).toHaveBeenCalledTimes(3);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(1);
    const live = await pageRow(pageId);
    expect(live.status).toBe("live");
    expect(live.publishedVersionId).toBe(revisions[0]?.id);
    const stepAfter = await publicationSteps(publicationId);
    expect(
      stepAfter
        .filter((step) => step.required)
        .every((step) => step.status === "completed"),
    ).toBe(true);
    expect(
      stepAfter.find((step) => step.kind === "short_links")?.attempts,
    ).toBe(1);
    expect(
      stepAfter.find((step) => step.kind === "cache_purge")?.attempts,
    ).toBe(3);
    expect(doubles.queue).toHaveBeenCalledTimes(2);
  });

  it("queues C behind B, advances C after B exhausts and fences late B retries and jobs", async () => {
    let purgeAttempts = 0;
    ports.purgeSlug = () => {
      purgeAttempts += 1;
      return Promise.resolve(
        purgeAttempts === 1
          ? { status: "failed", code: "UPSTREAM_UNAVAILABLE" }
          : { status: "sent" },
      );
    };
    const doubles = buildPublishDoubles();
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const userId = await userIdByEmail("asha@example.com");
    const pageId = await createPage(doubles.app, cookie, "queued");
    const documentB = dividerDocument("Asha B", "Revision B.");
    const documentC = dividerDocument("Asha C", "Revision C.");

    const b = await publish(doubles.app, cookie, pageId, documentB);
    expect(b.data["outcome"]).toBe("publishing");
    const viewB = b.data["publication"];
    if (!isRecord(viewB)) {
      throw new Error("expected B publication view");
    }
    const publicationB = String(viewB["id"]);
    const revisionB = (await revisionsFor(pageId))[0]?.id;

    // C is accepted as queued while B is still publishing.
    const c = await publish(doubles.app, cookie, pageId, documentC);
    expect(c.statusCode).toBe(200);
    expect(c.data["outcome"]).toBe("queued");
    const viewC = c.data["publication"];
    if (!isRecord(viewC)) {
      throw new Error("expected C publication view");
    }
    const publicationC = String(viewC["id"]);
    expect(viewC["status"]).toBe("queued");
    expect(viewC["revisionNumber"]).toBe(2);
    expect((await publicationsFor(pageId)).map((row) => row.status)).toEqual([
      "publishing",
      "queued",
    ]);
    expect(doubles.shortLinks).toHaveBeenCalledTimes(1);

    // Once B exhausts its automatic budget C starts and takes control.
    ports.nowMs = BASE_NOW_MS + BUDGET_PLUS_ONE_MS;
    const advanced = await callRpc(doubles.app, cookie, "publication", {
      pageId,
    });
    expect(advanced.statusCode).toBe(200);
    const rows = await publicationsFor(pageId);
    expect(rows.map((row) => [row.id, row.status])).toEqual([
      [publicationB, "superseded"],
      [publicationC, "published"],
    ]);
    expect(rows[0]?.failureReason).toBe("automatic_budget_exhausted");
    const liveC = await pageRow(pageId);
    expect(liveC.status).toBe("live");
    const revisions = await revisionsFor(pageId);
    expect(revisions).toHaveLength(2);
    expect(liveC.publishedVersionId).toBe(revisions[1]?.id);
    expect(liveC.publishedVersionId).not.toBe(revisionB);
    expect(revisions[1]?.document).toStrictEqual(documentC);
    expect(rpcData(advanced.body)).toMatchObject({
      pageId,
      pageStatus: "live",
      publishedVersionId: revisions[1]?.id,
      publication: { id: publicationC, status: "published" },
    });
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(1);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledWith(
      userId,
      pageId,
    );
    expect(doubles.queue).toHaveBeenCalledTimes(2);
    expect(doubles.queue).toHaveBeenCalledWith(
      expect.objectContaining({ publicationId: publicationC }),
    );

    // A delayed or manual retry of B cannot alter revision, destinations or
    // dashboard status once C took control.
    const purgeCallsBefore = doubles.purgeSlug.mock.calls.length;
    const shortLinkCallsBefore = doubles.shortLinks.mock.calls.length;
    const queueCallsBefore = doubles.queue.mock.calls.length;
    const lateB = await callRpc(doubles.app, cookie, "retryPublish", {
      pageId,
      publicationId: publicationB,
    });
    expect(lateB.statusCode).toBe(200);
    expect(rpcData(lateB.body)).toMatchObject({
      outcome: "stale",
      issues: [],
      publication: { id: publicationC, status: "published" },
    });
    expect((await pageRow(pageId)).publishedVersionId).toBe(revisions[1]?.id);
    expect((await publicationsFor(pageId)).map((row) => row.status)).toEqual([
      "superseded",
      "published",
    ]);
    expect(doubles.purgeSlug).toHaveBeenCalledTimes(purgeCallsBefore);
    expect(doubles.shortLinks).toHaveBeenCalledTimes(shortLinkCallsBefore);
    expect(doubles.queue).toHaveBeenCalledTimes(queueCallsBefore);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(1);

    // A late async job for the superseded revision B is skipped entirely.
    const shareImage = vi.fn(() => Promise.resolve());
    const lateJob = await processOwnedPublicationAsyncStep(
      { db, asyncPublication: { shareImage: { regenerate: shareImage } } },
      {
        userId,
        pageId,
        publicationId: publicationB,
        kind: "share_image",
        now: new Date(ports.nowMs),
      },
    );
    expect(lateJob).toStrictEqual({ processed: false });
    expect(shareImage).not.toHaveBeenCalled();
    expect(
      (await publicationSteps(publicationB)).find(
        (step) => step.kind === "share_image",
      )?.status,
    ).toBe("pending");
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(1);
  });

  it("automatically retries an incomplete required step and starts queued C after B succeeds from a scheduled follow-up", async () => {
    let purgeAttempts = 0;
    ports.purgeSlug = () => {
      purgeAttempts += 1;
      return Promise.resolve(
        purgeAttempts === 1
          ? { status: "failed", code: "UPSTREAM_TIMEOUT" }
          : { status: "sent" },
      );
    };
    const doubles = buildPublishDoubles();
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const userId = await userIdByEmail("asha@example.com");
    const pageId = await createPage(doubles.app, cookie, "auto-success");
    const documentB = dividerDocument("Asha B", "Revision B.");
    const documentC = dividerDocument("Asha C", "Revision C.");

    const b = await publish(doubles.app, cookie, pageId, documentB);
    expect(b.data["outcome"]).toBe("publishing");
    const viewB = b.data["publication"];
    if (!isRecord(viewB)) {
      throw new Error("expected B publication view");
    }
    const publicationB = String(viewB["id"]);

    const c = await publish(doubles.app, cookie, pageId, documentC);
    expect(c.data["outcome"]).toBe("queued");
    const viewC = c.data["publication"];
    if (!isRecord(viewC)) {
      throw new Error("expected C publication view");
    }
    const publicationC = String(viewC["id"]);

    const followUp = doubles.scheduler.takeNext();
    if (followUp === undefined) {
      throw new Error("expected scheduled publication follow-up");
    }
    expect(followUp.userId).toBe(userId);
    expect(followUp.pageId).toBe(pageId);
    expect(followUp.dueAt.getTime()).toBeGreaterThan(BASE_NOW_MS);
    expect(followUp.dueAt.getTime()).toBeLessThanOrEqual(
      BASE_NOW_MS + limits.publish.automaticBudgetSeconds * 1000,
    );

    ports.nowMs = followUp.dueAt.getTime();
    const jobPorts = createJobPorts(
      db,
      {},
      () => ports.nowMs,
      false,
      undefined,
      {
        advancePublication: (input) =>
          advanceOwnedPublication({ db, ...doubles.publication }, input),
      },
    );
    await expect(
      jobPorts.advancePublication({ userId, pageId }),
    ).resolves.toStrictEqual({ advanced: true });

    // Neither a publication read, manual retry nor new publish happened.
    expect(
      (await publicationsFor(pageId)).map((row) => [row.id, row.status]),
    ).toEqual([
      [publicationB, "published"],
      [publicationC, "published"],
    ]);
    const live = await pageRow(pageId);
    const revisions = await revisionsFor(pageId);
    expect(revisions).toHaveLength(2);
    expect(live.publishedVersionId).toBe(revisions[1]?.id);
    expect(revisions[1]?.document).toStrictEqual(documentC);
    expect(doubles.purgeSlug).toHaveBeenCalledTimes(3);
    expect(doubles.shortLinks).toHaveBeenCalledTimes(2);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(2);
    expect(doubles.scheduler.takeNext()).toBeUndefined();
  });

  it("exhausts B within the automatic budget and starts queued C from scheduled follow-ups without a read", async () => {
    let purgeAttempts = 0;
    ports.purgeSlug = () => {
      purgeAttempts += 1;
      return Promise.resolve(
        purgeAttempts <= 4
          ? { status: "failed", code: "UPSTREAM_TIMEOUT" }
          : { status: "sent" },
      );
    };
    const doubles = buildPublishDoubles();
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const userId = await userIdByEmail("asha@example.com");
    const pageId = await createPage(doubles.app, cookie, "auto-exhaust");
    const documentB = dividerDocument("Asha B", "Revision B.");
    const documentC = dividerDocument("Asha C", "Revision C.");

    const b = await publish(doubles.app, cookie, pageId, documentB);
    expect(b.data["outcome"]).toBe("publishing");
    const viewB = b.data["publication"];
    if (!isRecord(viewB)) {
      throw new Error("expected B publication view");
    }
    const publicationB = String(viewB["id"]);

    const c = await publish(doubles.app, cookie, pageId, documentC);
    expect(c.data["outcome"]).toBe("queued");
    const viewC = c.data["publication"];
    if (!isRecord(viewC)) {
      throw new Error("expected C publication view");
    }
    const publicationC = String(viewC["id"]);

    const deadlineMs =
      BASE_NOW_MS + limits.publish.automaticBudgetSeconds * 1000;
    const jobPorts = createJobPorts(
      db,
      {},
      () => ports.nowMs,
      false,
      undefined,
      {
        advancePublication: (input) =>
          advanceOwnedPublication({ db, ...doubles.publication }, input),
      },
    );
    let followUps = 0;
    for (;;) {
      const next = doubles.scheduler.takeNext();
      if (next === undefined) {
        break;
      }
      expect(next.userId).toBe(userId);
      expect(next.pageId).toBe(pageId);
      expect(next.dueAt.getTime()).toBeGreaterThan(ports.nowMs);
      expect(next.dueAt.getTime()).toBeLessThanOrEqual(deadlineMs);
      ports.nowMs = next.dueAt.getTime();
      followUps += 1;
      await expect(
        jobPorts.advancePublication({ userId, pageId }),
      ).resolves.toStrictEqual({ advanced: true });
      if (followUps > 10) {
        throw new Error("automatic publication follow-up did not settle");
      }
    }

    expect(followUps).toBeGreaterThanOrEqual(2);
    const rows = await publicationsFor(pageId);
    expect(rows.map((row) => [row.id, row.status])).toEqual([
      [publicationB, "superseded"],
      [publicationC, "published"],
    ]);
    expect(rows[0]?.failureReason).toBe("automatic_budget_exhausted");
    const live = await pageRow(pageId);
    const revisions = await revisionsFor(pageId);
    expect(live.publishedVersionId).toBe(revisions[1]?.id);
    expect(doubles.purgeSlug).toHaveBeenCalledTimes(5);
    expect(doubles.shortLinks).toHaveBeenCalledTimes(2);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(1);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledWith(
      userId,
      pageId,
    );
  });

  it("never reports success with disabled purge and unpublishes with the same result-aware path", async () => {
    ports.withPurger = false;
    const doubles = buildPublishDoubles();
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const pageId = await createPage(doubles.app, cookie, "disabled");
    const document = dividerDocument();

    const attempted = await publish(doubles.app, cookie, pageId, document);
    expect(attempted.statusCode).toBe(200);
    expect(attempted.data["outcome"]).toBe("publishing");
    const view = attempted.data["publication"];
    if (!isRecord(view)) {
      throw new Error("expected publication view");
    }
    const publicationId = String(view["id"]);
    expect(view["status"]).toBe("publishing");
    const cachePurge = (await publicationSteps(publicationId)).find(
      (step) => step.kind === "cache_purge",
    );
    expect(cachePurge?.status).toBe("failed");
    expect(cachePurge?.lastError).toBe(
      "cache_purge_disabled:cache.purge.not_configured",
    );
    expect(doubles.analytics.trackPagePublished).not.toHaveBeenCalled();

    ports.nowMs = BASE_NOW_MS + BUDGET_PLUS_ONE_MS;
    const expired = await callRpc(doubles.app, cookie, "publication", {
      pageId,
    });
    expect(rpcData(expired.body)).toMatchObject({
      publication: {
        id: publicationId,
        status: "failed",
        failureReason: "automatic_budget_exhausted",
      },
    });
    expect((await pageRow(pageId)).status).toBe("live");
    expect(doubles.analytics.trackPagePublished).not.toHaveBeenCalled();

    const unpublished = await callRpc(doubles.app, cookie, "unpublish", {
      pageId,
    });
    expect(unpublished.statusCode).toBe(200);
    expect(rpcData(unpublished.body)).toStrictEqual({
      pageId,
      status: "unpublished",
      purged: {
        status: "disabled",
        reason: "cache.purge.not_configured",
      },
    });
    const row = await pageRow(pageId);
    expect(row.status).toBe("unpublished");
    expect(row.publishedVersionId).toBeNull();
    expect(row.publishedAt).toBeNull();
    expect((await publicationsFor(pageId))[0]?.status).toBe("superseded");
    expect(doubles.analytics.trackPagePublished).not.toHaveBeenCalled();
  });

  it("keeps async share-image and sitemap failures non-blocking and retries them idempotently", async () => {
    const doubles = buildPublishDoubles();
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const userId = await userIdByEmail("asha@example.com");
    const pageId = await createPage(doubles.app, cookie, "async");
    const first = await publish(doubles.app, cookie, pageId, dividerDocument());
    expect(first.data["outcome"]).toBe("published");
    const view = first.data["publication"];
    if (!isRecord(view)) {
      throw new Error("expected publication view");
    }
    const publicationId = String(view["id"]);
    const now = new Date(ports.nowMs);

    const failingShareImage = vi.fn(() =>
      Promise.reject(new Error("renderer unavailable Bearer topsecret")),
    );
    await expect(
      processOwnedPublicationAsyncStep(
        {
          db,
          asyncPublication: {
            shareImage: { regenerate: failingShareImage },
          },
        },
        {
          userId,
          pageId,
          publicationId,
          kind: "share_image",
          now,
        },
      ),
    ).rejects.toThrow("renderer unavailable");
    expect(failingShareImage).toHaveBeenCalledTimes(1);
    // Required publish confirmation is untouched by async failure.
    expect((await pageRow(pageId)).status).toBe("live");
    expect((await publicationsFor(pageId))[0]?.status).toBe("published");
    const failedShare = (await publicationSteps(publicationId)).find(
      (step) => step.kind === "share_image",
    );
    expect(failedShare?.required).toBe(false);
    expect(failedShare?.status).toBe("failed");
    expect(failedShare?.lastError).not.toContain("topsecret");
    expect(failedShare?.lastError).toContain("Bearer [TOKEN]");
    expect(failedShare?.attempts).toBe(1);

    const succeedingShareImage = vi.fn(() => Promise.resolve());
    const retried = await processOwnedPublicationAsyncStep(
      {
        db,
        asyncPublication: {
          shareImage: { regenerate: succeedingShareImage },
        },
      },
      {
        userId,
        pageId,
        publicationId,
        kind: "share_image",
        now,
      },
    );
    expect(retried).toStrictEqual({ processed: true });
    expect(succeedingShareImage).toHaveBeenCalledTimes(1);
    const completedShare = (await publicationSteps(publicationId)).find(
      (step) => step.kind === "share_image",
    );
    expect(completedShare?.status).toBe("completed");
    expect(completedShare?.attempts).toBe(2);

    // Running the same completed job again is an idempotent skip.
    const again = await processOwnedPublicationAsyncStep(
      {
        db,
        asyncPublication: {
          shareImage: { regenerate: succeedingShareImage },
        },
      },
      {
        userId,
        pageId,
        publicationId,
        kind: "share_image",
        now,
      },
    );
    expect(again).toStrictEqual({ processed: false });
    expect(succeedingShareImage).toHaveBeenCalledTimes(1);

    // Missing sitemap executor fails closed and records the failure.
    await expect(
      processOwnedPublicationAsyncStep(
        { db },
        { userId, pageId, publicationId, kind: "sitemap", now },
      ),
    ).rejects.toThrow("Sitemap service unconfigured");
    const failedSitemap = (await publicationSteps(publicationId)).find(
      (step) => step.kind === "sitemap",
    );
    expect(failedSitemap?.status).toBe("failed");
    expect((await publicationsFor(pageId))[0]?.status).toBe("published");
  });

  it("promotes immutable revision media placements, not stale drafts, and blocks activation when lost-live media purge fails", async () => {
    ports.assetReadiness = new Map([[ASSET_ID, "ready"]]);
    const doubles = buildPublishDoubles();
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const userId = await userIdByEmail("asha@example.com");
    const pageId = await createPage(doubles.app, cookie, "media");
    const now = new Date(ports.nowMs);
    await db.insert(schema.mediaAssets).values({
      id: ASSET_ID,
      userId,
      filename: "Cover.png",
      kind: "image",
      status: "ready",
      contentType: "image/png",
      byteLength: 100,
      width: 10,
      height: 10,
      suggestedAlt: "Cover",
      uploadKey: `media/${userId}/${ASSET_ID}/upload`,
      originalKey: `media/${userId}/${ASSET_ID}/original`,
      confirmedAt: now,
      readyAt: now,
      createdAt: now,
      updatedAt: now,
    });
    const attached = await upsertDraftMediaPlacement(db, {
      userId,
      assetId: ASSET_ID,
      pageId,
      blockId: STALE_IMAGE_BLOCK,
      now,
    });
    expect(attached).toStrictEqual({ ok: true });
    const imageDocument = {
      schemaVersion: 1,
      profile: { displayName: "Asha Brown" },
      blocks: [
        {
          id: IMAGE_BLOCK,
          placement: {},
          visibility: { hidden: false, pinned: false },
          type: "image",
          data: { assetId: ASSET_ID, role: "decorative", alt: "" },
        },
      ],
    };
    const first = await publish(doubles.app, cookie, pageId, imageDocument);
    expect(first.data["outcome"]).toBe("published");
    const revisions = await revisionsFor(pageId);
    expect(revisions).toHaveLength(1);
    const livePlacementsAfterFirst = await db
      .select()
      .from(schema.mediaPlacements)
      .where(
        and(
          eq(schema.mediaPlacements.pageId, pageId),
          eq(schema.mediaPlacements.kind, "live"),
        ),
      );
    expect(livePlacementsAfterFirst).toHaveLength(1);
    expect(livePlacementsAfterFirst[0]?.assetId).toBe(ASSET_ID);
    expect(livePlacementsAfterFirst[0]?.blockId).toBe(IMAGE_BLOCK);
    expect(
      livePlacementsAfterFirst.some((row) => row.blockId === STALE_IMAGE_BLOCK),
    ).toBe(false);
    expect(doubles.purgeMediaAssets).not.toHaveBeenCalled();

    // The draft drops the image; publishing the new revision must purge the
    // lost live media before activation removes the live placement.
    await db
      .delete(schema.mediaPlacements)
      .where(
        and(
          eq(schema.mediaPlacements.pageId, pageId),
          eq(schema.mediaPlacements.kind, "draft"),
        ),
      );
    ports.purgeMediaAssets = () =>
      Promise.resolve({ status: "failed", code: "UPSTREAM_TIMEOUT" });
    const blocked = await publish(
      doubles.app,
      cookie,
      pageId,
      dividerDocument("Asha Brown", "No image now."),
    );
    expect(blocked.data["outcome"]).toBe("publishing");
    const blockedView = blocked.data["publication"];
    if (!isRecord(blockedView)) {
      throw new Error("expected blocked publication view");
    }
    const blockedPublicationId = String(blockedView["id"]);
    const activationStep = (await publicationSteps(blockedPublicationId)).find(
      (step) => step.kind === "origin_activation",
    );
    expect(activationStep?.status).toBe("failed");
    expect(activationStep?.lastError).toBe(
      "media_purge_failed:UPSTREAM_TIMEOUT",
    );
    expect((await pageRow(pageId)).publishedVersionId).toBe(revisions[0]?.id);
    const livePlacementsAfterFailure = await db
      .select()
      .from(schema.mediaPlacements)
      .where(
        and(
          eq(schema.mediaPlacements.pageId, pageId),
          eq(schema.mediaPlacements.kind, "live"),
        ),
      );
    expect(livePlacementsAfterFailure).toHaveLength(1);
    expect(doubles.purgeMediaAssets).toHaveBeenCalledWith(
      [ASSET_ID],
      ["media"],
    );
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(1);

    ports.purgeMediaAssets = () => Promise.resolve({ status: "sent" });
    const retried = await callRpc(doubles.app, cookie, "retryPublish", {
      pageId,
      publicationId: blockedPublicationId,
    });
    expect(retried.statusCode).toBe(200);
    expect(rpcData(retried.body)).toMatchObject({
      outcome: "published",
      publication: { id: blockedPublicationId, status: "published" },
    });
    const revisionsAfter = await revisionsFor(pageId);
    expect(revisionsAfter).toHaveLength(2);
    expect((await pageRow(pageId)).publishedVersionId).toBe(
      revisionsAfter[1]?.id,
    );
    const livePlacementsAfterRetry = await db
      .select()
      .from(schema.mediaPlacements)
      .where(
        and(
          eq(schema.mediaPlacements.pageId, pageId),
          eq(schema.mediaPlacements.kind, "live"),
        ),
      );
    expect(livePlacementsAfterRetry).toHaveLength(0);
    expect(doubles.purgeMediaAssets).toHaveBeenCalledTimes(2);
    expect(doubles.analytics.trackPagePublished).toHaveBeenCalledTimes(2);
  });
});
