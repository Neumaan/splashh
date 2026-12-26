import type { AuthInstance } from "@saas/auth";
import { site } from "@saas/config/site";
import type * as DbModule from "@saas/db";
import type {
  GuardedHopBody,
  GuardedTransport,
  ResolvedAddress,
} from "@saas/security";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { loggerOptions } from "../../src/logger";
import type {
  CachedLinkPreviewMetadata,
  CachedRobotsPermission,
  LinkPreviewJobDecision,
  LinkPreviewJobRequest,
  LinkPreviewStore,
} from "../../src/links/store";
import { buildApp } from "../../src/server";

const dbMocks = vi.hoisted(() => ({
  findUserByClerkId: vi.fn(),
  findClerkSessionVerifiedAt: vi.fn(),
  findUserSessionState: vi.fn(),
  findLiveSession: vi.fn(),
}));

vi.mock("@saas/db", async (importOriginal) => {
  const actual = await importOriginal<typeof DbModule>();
  return { ...actual, ...dbMocks };
});

const OWNER_ID = "01950000-0000-7000-8000-000000000001";
const NOW = new Date("2026-12-22T10:00:00.000Z");
const PUBLIC: ResolvedAddress = { address: "93.184.216.34", family: 4 };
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

async function callPreview(
  app: ReturnType<typeof buildApp>,
  json: unknown,
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  const response = await app.inject({
    method: "POST",
    url: "/api/rpc/links/preview",
    headers: {
      origin: site.urls.app,
      cookie: "session=test",
      "content-type": "application/json",
    },
    payload: { json, meta: [] },
  });
  return { statusCode: response.statusCode, body: response.json() };
}

function fakeStore(options: { readonly deny?: boolean } = {}) {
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
    getRobots: (digest) => Promise.resolve(robots.get(digest) ?? null),
    setRobots: (digest, value) => {
      robots.set(digest, value);
      return Promise.resolve();
    },
    consumeJob: (input): Promise<LinkPreviewJobDecision> => {
      jobs.push(input);
      return Promise.resolve(
        options.deny === true
          ? { allowed: false, retryAfterSeconds: 17 }
          : { allowed: true },
      );
    },
  };
  return { store, jobs, metadata, robots };
}

function makeApp(
  linkOptions: {
    readonly deny?: boolean;
    readonly transport?: GuardedTransport;
    readonly unauthenticated?: boolean;
  } = {},
) {
  const storeState = fakeStore(
    linkOptions.deny === undefined ? {} : { deny: linkOptions.deny },
  );
  const transport: GuardedTransport =
    linkOptions.transport ??
    ((url) => {
      if (url.pathname === "/robots.txt") {
        return Promise.resolve(
          body("User-agent: *\nAllow: /", {
            contentType: "text/plain",
            headers: {
              "content-type": "text/plain",
              "cache-control": "max-age=3600",
            },
          }),
        );
      }
      return Promise.resolve(
        body(
          '<html><head><meta property="og:title" content="Example preview"><title>Fallback</title></head></html>',
        ),
      );
    });
  const auth = {
    provider: "clerk" as const,
    verifySession: vi.fn().mockResolvedValue(
      linkOptions.unauthenticated === true
        ? null
        : {
            clerkUserId: "user_clerk_test",
            sessionId: "sess_test_1",
            authTime: NOW,
            expiresAt: new Date(NOW.getTime() + 86_400_000),
          },
    ),
    getUserProfile: vi.fn().mockResolvedValue(null),
    listSessions: vi.fn().mockResolvedValue([]),
    revokeSession: vi.fn().mockResolvedValue(false),
    deleteUser: vi.fn().mockResolvedValue(undefined),
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- fake auth port satisfies fields requireActiveSession reads
  const authPort = auth as unknown as AuthInstance;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unsafe-class-instance-assignment -- Drizzle client is wider than the mocked helpers
  const db = {} as DbModule.PlatformDb;
  const app = buildApp({
    db: { ping: () => Promise.resolve() },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 42, nowMs: () => NOW.getTime() },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    dbClient: db,
    auth: authPort,
    authEnv: {},
    linkPreviewStore: storeState.store,
    linkPreviewGuard: {
      resolve: () => Promise.resolve([PUBLIC]),
      transport,
    },
  });
  return { app, storeState, auth };
}

describe("links.preview HTTP RPC handler", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dbMocks.findUserByClerkId.mockResolvedValue({ id: OWNER_ID });
    dbMocks.findClerkSessionVerifiedAt.mockResolvedValue(NOW);
    dbMocks.findUserSessionState.mockResolvedValue({
      id: OWNER_ID,
      email: "asha@example.com",
      name: "Asha",
      role: "creator",
      timezone: "UTC",
      twoFactorEnabled: false,
      hasPassword: true,
      linkedProviders: [],
      onboardingStep: "completed",
      onboardingCompletedAt: NOW,
      termsAcceptedAt: NOW,
      ageConfirmedAt: NOW,
      deletionRequestedAt: null,
      deletionScheduledFor: null,
      banned: false,
      banReason: null,
    });
    dbMocks.findLiveSession.mockResolvedValue({
      id: "session-1",
      userId: OWNER_ID,
      lastVerifiedAt: NOW,
      expiresAt: new Date(NOW.getTime() + 86_400_000),
    });
  });

  it("requires an authenticated session", async () => {
    const { app, storeState } = makeApp({ unauthenticated: true });
    const response = await callPreview(app, {
      url: "https://example.test/article",
      mode: "automatic",
    });
    expect(response.statusCode).toBe(401);
    expect(rpcError(response.body)["code"]).toBe("UNAUTHENTICATED");
    expect(storeState.jobs).toHaveLength(0);
  });

  it("validates strict input before any work", async () => {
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
      ownerId: OWNER_ID,
      kind: "automatic",
    });

    const second = await callPreview(app, { url, mode: "automatic" });
    expect(second.statusCode).toBe(200);
    expect(rpcJson(second.body)).toStrictEqual(rpcJson(first.body));
    expect(storeState.jobs).toHaveLength(1);
  });

  it("bypasses cache for manual refresh and maps limit denials with retry availability", async () => {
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
