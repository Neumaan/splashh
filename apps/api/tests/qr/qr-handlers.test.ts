import type { AuthInstance } from "@saas/auth";
import { site } from "@saas/config/site";
import type * as DbModule from "@saas/db";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { loggerOptions } from "../../src/logger";
import { buildApp } from "../../src/server";
import { decodeQr } from "./support";

const mocks = vi.hoisted(() => ({
  findUserByClerkId: vi.fn(),
  findClerkSessionVerifiedAt: vi.fn(),
  findUserSessionState: vi.fn(),
  findOwnedPageById: vi.fn(),
  findOwnedShortLinkForBlock: vi.fn(),
}));

vi.mock("@saas/db", async (importOriginal) => {
  const actual = await importOriginal<typeof DbModule>();
  return { ...actual, ...mocks };
});

const ownerId = "01980000-0000-7000-8000-000000000001";
const pageId = "01980000-0000-7000-8000-000000000011";
const blockId = "01980000-0000-7000-8000-0000000000a1";
const now = new Date("2026-12-14T10:00:00.000Z");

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

function pageRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: pageId,
    userId: ownerId,
    slug: "ada",
    title: "Ada",
    status: "draft",
    publishedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function linkRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: "01980000-0000-7000-8000-0000000000b1",
    userId: ownerId,
    pageId,
    blockId,
    code: "ab12cd34",
    targetUrl: "https://example.com/portfolio",
    status: "active",
    ...overrides,
  };
}

async function callQr(
  app: ReturnType<typeof buildApp>,
  path: "profile" | "link",
  json: unknown,
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  const response = await app.inject({
    method: "POST",
    url: `/api/rpc/qr/${path}`,
    headers: {
      origin: site.urls.app,
      cookie: "session=test",
      "content-type": "application/json",
    },
    payload: { json, meta: [] },
  });
  return { statusCode: response.statusCode, body: response.json() };
}

function makeApp(options: { readonly unauthenticated?: boolean } = {}) {
  const auth = {
    provider: "clerk" as const,
    verifySession: vi.fn().mockResolvedValue(
      options.unauthenticated === true
        ? null
        : {
            clerkUserId: "user_clerk_test",
            sessionId: "sess_test_1",
            authTime: now,
            expiresAt: new Date(now.getTime() + 86_400_000),
          },
    ),
    getUserProfile: vi.fn().mockResolvedValue(null),
    listSessions: vi.fn().mockResolvedValue([]),
    revokeSession: vi.fn().mockResolvedValue(false),
    deleteUser: vi.fn().mockResolvedValue(undefined),
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unsafe-class-instance-assignment -- the router reads mocked database helpers through this boundary double
  const db = {} as DbModule.PlatformDb;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- fake auth port satisfies the fields session resolution reads
  const authPort = auth as unknown as AuthInstance;
  return buildApp({
    db: { ping: () => Promise.resolve() },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 1, nowMs: () => now.getTime() },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    dbClient: db,
    auth: authPort,
    authEnv: {},
  });
}

describe("QR RPC handlers (T07.07)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findUserByClerkId.mockResolvedValue({ id: ownerId });
    mocks.findClerkSessionVerifiedAt.mockResolvedValue(now);
    mocks.findUserSessionState.mockResolvedValue({
      id: ownerId,
      email: "ada@example.com",
      name: "Ada",
      role: "creator",
      timezone: "UTC",
      twoFactorEnabled: false,
      hasPassword: true,
      linkedProviders: [],
      onboardingStep: "completed",
      onboardingCompletedAt: now,
      termsAcceptedAt: now,
      ageConfirmedAt: now,
      deletionRequestedAt: null,
      deletionScheduledFor: null,
      banned: false,
      banReason: null,
    });
    mocks.findOwnedPageById.mockResolvedValue(pageRecord());
  });

  it("returns the default 512 PNG profile QR carrying src=qr", async () => {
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
    expect(mocks.findOwnedPageById).toHaveBeenCalledWith(expect.anything(), {
      pageId,
      userId: ownerId,
    });
    const bytes = Buffer.from(String(result["dataBase64"]), "base64");
    expect(bytes.byteLength).toBe(result["byteLength"]);
    const decoded = await decodeQr(bytes, "png");
    expect(decoded.data).toBe("https://splashh.me/@ada?src=qr");
  });

  it("honours explicit SVG format and size preset for the profile QR", async () => {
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
    mocks.findOwnedShortLinkForBlock.mockResolvedValue(linkRecord());
    const app = makeApp();
    const response = await callQr(app, "link", {
      pageId,
      blockId,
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
    expect(mocks.findOwnedShortLinkForBlock).toHaveBeenCalledWith(
      expect.anything(),
      { userId: ownerId, pageId, blockId },
    );
    const decoded = await decodeQr(
      Buffer.from(String(result["dataBase64"]), "base64"),
      "png",
    );
    expect(decoded.data).toBe("https://splashh.me/l/ab12cd34?src=qr");
  });

  it("returns NOT_FOUND when the link has no active stable code yet", async () => {
    mocks.findOwnedShortLinkForBlock.mockResolvedValue(undefined);
    const app = makeApp();
    const response = await callQr(app, "link", { pageId, blockId });
    expect(response.statusCode).toBe(404);
    expect(rpcErrorCode(response.body)).toBe("NOT_FOUND");
  });

  it("keeps pages and links owner-scoped and requires authentication", async () => {
    mocks.findOwnedPageById.mockResolvedValueOnce(undefined);
    const app = makeApp();
    const foreignPage = await callQr(app, "profile", { pageId });
    expect(foreignPage.statusCode).toBe(404);
    expect(rpcErrorCode(foreignPage.body)).toBe("NOT_FOUND");

    const anonymous = makeApp({ unauthenticated: true });
    const unauth = await callQr(anonymous, "profile", { pageId });
    expect(unauth.statusCode).toBe(401);
    expect(rpcErrorCode(unauth.body)).toBe("UNAUTHENTICATED");
  });

  it("validates configured format and size bounds before generating", async () => {
    const app = makeApp();
    const badSize = await callQr(app, "profile", {
      pageId,
      format: "png",
      sizePx: 300,
    });
    expect(badSize.statusCode).toBe(400);
    expect(rpcJson(badSize.body)).toMatchObject({
      code: "BAD_REQUEST",
      status: 400,
      message: "Input validation failed",
    });
    expect(mocks.findOwnedPageById).not.toHaveBeenCalled();

    const badFormat = await callQr(app, "link", {
      pageId,
      blockId,
      format: "gif",
    });
    expect(badFormat.statusCode).toBe(400);
    expect(rpcJson(badFormat.body)).toMatchObject({
      code: "BAD_REQUEST",
      status: 400,
    });
    expect(mocks.findOwnedShortLinkForBlock).not.toHaveBeenCalled();
  });
});
