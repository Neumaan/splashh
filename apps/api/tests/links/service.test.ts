import { limits } from "@saas/config/limits";
import type * as DbModule from "@saas/db";
import { RateLimitedError } from "@saas/errors";
import type {
  GuardedHopBody,
  GuardedHeaders,
  GuardedTransport,
  ResolvedAddress,
  SsrfBlockSink,
} from "@saas/security";
import { SsrfError } from "@saas/security";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createLinkPreviewService } from "../../src/links/service";
import {
  linkPreviewDestinationDigest,
  linkPreviewOriginDigest,
  type CachedLinkPreviewMetadata,
  type CachedRobotsPermission,
  type LinkPreviewJobDecision,
  type LinkPreviewJobRequest,
  type LinkPreviewStore,
} from "../../src/links/store";
import type { MediaStorage } from "../../src/storage/r2-media";

const dbMocks = vi.hoisted(() => ({
  reserveOwnedMediaUpload: vi.fn(),
  confirmOwnedMediaAsset: vi.fn(),
  failOwnedMediaAsset: vi.fn(),
  getOwnedMediaAssetDetail: vi.fn(),
}));

vi.mock("@saas/db", async (importOriginal) => {
  const actual = await importOriginal<typeof DbModule>();
  return { ...actual, ...dbMocks };
});

const OWNER = "01950000-0000-7000-8000-000000000001";
const OTHER_OWNER = "01950000-0000-7000-8000-000000000002";
const ASSET_ID = "01950000-0000-7000-8000-000000000101";
const PUBLIC: ResolvedAddress = { address: "93.184.216.34", family: 4 };
const NOW_START = 1_700_000_000_000;
const encoder = new TextEncoder();

function resolvePublic(): () => Promise<readonly ResolvedAddress[]> {
  return () => Promise.resolve([PUBLIC]);
}

function bytes(text: string): Uint8Array {
  return encoder.encode(text);
}

function hop(
  body: string | Uint8Array = "",
  options: {
    readonly status?: number;
    readonly location?: string | null;
    readonly contentType?: string | null;
    readonly headers?: GuardedHeaders;
  } = {},
): GuardedHopBody {
  return {
    status: options.status ?? 200,
    location: options.location ?? null,
    contentType:
      options.contentType === undefined ? "text/html" : options.contentType,
    headers: options.headers ?? {},
    body: typeof body === "string" ? bytes(body) : body,
  };
}

const timeoutTransport: GuardedTransport = (url) => {
  if (url.pathname === "/robots.txt") {
    return Promise.reject(new SsrfError("timeout", "timed out"));
  }
  throw new Error("page must not be fetched");
};

interface StoreState {
  readonly store: LinkPreviewStore;
  readonly metadata: Map<
    string,
    {
      readonly value: CachedLinkPreviewMetadata;
      readonly ttlSeconds: number;
    }
  >;
  readonly robots: Map<
    string,
    { readonly value: CachedRobotsPermission; readonly ttlSeconds: number }
  >;
  readonly jobs: LinkPreviewJobRequest[];
  decide: (input: LinkPreviewJobRequest) => LinkPreviewJobDecision;
}

function createStoreState(): StoreState {
  const metadata = new Map<
    string,
    { value: CachedLinkPreviewMetadata; ttlSeconds: number }
  >();
  const robots = new Map<
    string,
    { value: CachedRobotsPermission; ttlSeconds: number }
  >();
  const jobs: LinkPreviewJobRequest[] = [];
  const state: StoreState = {
    metadata,
    robots,
    jobs,
    decide: () => ({ allowed: true }),
    store: {
      getMetadata: (ownerId, destinationDigest) =>
        Promise.resolve(
          metadata.get(`${ownerId}:${destinationDigest}`)?.value ?? null,
        ),
      setMetadata: (ownerId, destinationDigest, value, ttlSeconds) => {
        metadata.set(`${ownerId}:${destinationDigest}`, {
          value,
          ttlSeconds,
        });
        return Promise.resolve();
      },
      getRobots: (originDigest) =>
        Promise.resolve(robots.get(originDigest)?.value ?? null),
      setRobots: (originDigest, value, ttlSeconds) => {
        robots.set(originDigest, { value, ttlSeconds });
        return Promise.resolve();
      },
      consumeJob: (input) => {
        jobs.push(input);
        return Promise.resolve(state.decide(input));
      },
    },
  };
  return state;
}

function makeStorage(overrides: Partial<MediaStorage> = {}): MediaStorage {
  return {
    isConfigured: () => true,
    createUploadAccess: vi.fn().mockResolvedValue({ status: "not-configured" }),
    readObject: vi.fn().mockResolvedValue({ status: "failed" }),
    putObject: vi.fn().mockResolvedValue({ status: "stored" }),
    deleteObject: vi.fn().mockResolvedValue({ status: "deleted" }),
    createPreviewAccess: vi.fn().mockResolvedValue({
      status: "ok",
      value: {
        url: "https://r2.test/preview/asset",
        expiresAt: new Date(NOW_START + 300_000),
      },
    }),
    ...overrides,
  };
}

function assetDetail(
  ownerId = OWNER,
  assetId = ASSET_ID,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    asset: {
      id: assetId,
      userId: ownerId,
      status: "ready",
      kind: "image",
      filename: "cover.png",
    },
    usage: { draftCount: 0, liveCount: 0, holdCount: 0 },
    placements: [],
    holds: [],
    variants: [
      {
        assetId,
        userId: ownerId,
        width: limits.media.previewWidth,
        height: 360,
        storageKey: `media/${ownerId}/${assetId}/w-${String(limits.media.previewWidth)}.webp`,
      },
    ],
    ...overrides,
  };
}

describe("createLinkPreviewService", () => {
  let pngBytes: Uint8Array;
  let nowMs: number;

  beforeAll(async () => {
    pngBytes = new Uint8Array(
      await sharp({
        create: {
          width: 800,
          height: 400,
          channels: 3,
          background: { r: 20, g: 120, b: 220 },
        },
      })
        .png()
        .toBuffer(),
    );
  });

  beforeEach(() => {
    vi.resetAllMocks();
    nowMs = NOW_START;
    dbMocks.reserveOwnedMediaUpload.mockImplementation(
      (_db: unknown, input: { uploadKeyFor: (assetId: string) => string }) =>
        Promise.resolve({
          ok: true,
          asset: {
            id: ASSET_ID,
            uploadKey: input.uploadKeyFor(ASSET_ID),
          },
        }),
    );
    dbMocks.confirmOwnedMediaAsset.mockResolvedValue({
      ok: true,
      asset: { id: ASSET_ID },
    });
    dbMocks.failOwnedMediaAsset.mockResolvedValue(true);
    dbMocks.getOwnedMediaAssetDetail.mockImplementation(
      (_db: unknown, input: { userId: string; assetId: string }) =>
        Promise.resolve(
          input.userId === OWNER && input.assetId === ASSET_ID
            ? assetDetail(input.userId, input.assetId)
            : undefined,
        ),
    );
  });

  function makeService(
    options: {
      readonly store?: StoreState;
      readonly storage?: MediaStorage;
      readonly transport?: GuardedTransport;
      readonly resolve?: () => Promise<readonly ResolvedAddress[]>;
      readonly onBlock?: SsrfBlockSink;
    } = {},
  ) {
    const storeState = options.store ?? createStoreState();
    const storage = options.storage ?? makeStorage();
    const service = createLinkPreviewService({
      store: storeState.store,
      // The service only calls the mocked db helpers.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unsafe-class-instance-assignment -- the service only calls mocked db helpers
      db: {} as DbModule.PlatformDb,
      storage,
      nowMs: () => nowMs,
      logger: { warn: vi.fn() },
      guard: {
        resolve: options.resolve ?? resolvePublic(),
        transport: options.transport,
        onBlock: options.onBlock,
      },
    });
    return { service, store: storeState, storage };
  }

  function defaultTransport(
    overrides: {
      readonly robots?: (url: URL, headers: GuardedHeaders) => GuardedHopBody;
      readonly page?: (url: URL) => GuardedHopBody;
      readonly image?: (url: URL) => GuardedHopBody;
    } = {},
  ): {
    readonly transport: GuardedTransport;
    readonly requests: {
      readonly url: URL;
      readonly headers: GuardedHeaders;
      readonly maxResponseBytes: number;
    }[];
  } {
    const requests: {
      url: URL;
      headers: GuardedHeaders;
      maxResponseBytes: number;
    }[] = [];
    const transport: GuardedTransport = (url, _target, _timeout, request) => {
      requests.push({
        url,
        headers: request.headers,
        maxResponseBytes: request.maxResponseBytes,
      });
      if (url.pathname === "/robots.txt") {
        return Promise.resolve(
          overrides.robots?.(url, request.headers) ??
            hop("User-agent: *\nAllow: /", {
              contentType: "text/plain",
              headers: {
                "cache-control": "max-age=3600",
                "content-type": "text/plain",
              },
            }),
        );
      }
      if (url.hostname === "cdn.example.test") {
        return Promise.resolve(
          overrides.image?.(url) ??
            hop(pngBytes, {
              contentType: "image/png",
              headers: { "content-type": "image/png" },
            }),
        );
      }
      return Promise.resolve(
        overrides.page?.(url) ??
          hop(
            '<html><head><meta property="og:title" content="OG Title"><title>Doc</title><meta property="og:image" content="https://cdn.example.test/cover.png"></head></html>',
          ),
      );
    };
    return { transport, requests };
  }

  it("fetches metadata and image, caches per creator, and serves cache hits without quota", async () => {
    const { transport, requests } = defaultTransport();
    const { service, store, storage } = makeService({ transport });
    const url = "https://example.test/article";

    const first = await service.preview({
      ownerId: OWNER,
      url,
      mode: "automatic",
    });

    expect(first).toStrictEqual({
      url,
      status: "ready",
      title: "OG Title",
      image: {
        assetId: ASSET_ID,
        url: "https://r2.test/preview/asset",
        expiresAt: new Date(NOW_START + 300_000).toISOString(),
      },
    });
    expect(store.jobs).toHaveLength(1);
    expect(store.jobs[0]).toMatchObject({ ownerId: OWNER, kind: "automatic" });
    expect(
      store.metadata.get(
        `${OWNER}:${linkPreviewDestinationDigest(new URL(url))}`,
      ),
    ).toMatchObject({
      ttlSeconds: limits.linkPreview.metadataCacheSeconds,
      value: { title: "OG Title", imageAssetId: ASSET_ID },
    });
    expect(
      store.robots.get(linkPreviewOriginDigest("https://example.test"))?.value
        .freshUntilMs,
    ).toBe(NOW_START + limits.linkPreview.robotsPermissionSeconds * 1000);
    expect(requests.map((entry) => entry.url.pathname)).toStrictEqual([
      "/robots.txt",
      "/article",
      "/robots.txt",
      "/cover.png",
    ]);
    for (const request of requests) {
      expect(request.headers["user-agent"]).toBe("Splashh/1.0");
      expect(request.maxResponseBytes).toBeGreaterThan(0);
      expect(request.maxResponseBytes).toBeLessThanOrEqual(
        limits.linkPreview.maxBytesMib * 1024 * 1024,
      );
    }
    expect(requests[0]?.maxResponseBytes).toBe(
      limits.linkPreview.maxBytesMib * 1024 * 1024,
    );
    expect(requests[1]?.maxResponseBytes).toBeLessThan(
      limits.linkPreview.maxBytesMib * 1024 * 1024,
    );
    expect(requests[3]?.maxResponseBytes).toBeLessThan(
      limits.linkPreview.maxBytesMib * 1024 * 1024,
    );
    expect(requests[0]?.headers["accept"]).toBe("text/plain, */*");
    expect(requests[1]?.headers["accept"]).toBe(
      "text/html,application/xhtml+xml",
    );
    expect(requests[2]?.headers["accept"]).toBe("text/plain, */*");
    expect(requests[3]?.headers["accept"]).toContain("image/");
    expect(dbMocks.getOwnedMediaAssetDetail).toHaveBeenCalledWith(
      expect.anything(),
      {
        assetId: ASSET_ID,
        userId: OWNER,
      },
    );
    expect(dbMocks.reserveOwnedMediaUpload).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ userId: OWNER, kind: "image" }),
    );

    const cached = await service.preview({
      ownerId: OWNER,
      url,
      mode: "automatic",
    });
    expect(cached).toStrictEqual(first);
    expect(store.jobs).toHaveLength(1);
    expect(requests).toHaveLength(4);
    expect(storage.createPreviewAccess).toHaveBeenCalledTimes(2);
  });

  it("keeps metadata caches separate for two creators", async () => {
    const { transport } = defaultTransport();
    const { service, store } = makeService({ transport });
    const url = "https://example.test/article";

    await service.preview({ ownerId: OWNER, url, mode: "automatic" });
    await service.preview({ ownerId: OTHER_OWNER, url, mode: "automatic" });

    expect(store.jobs).toHaveLength(2);
    expect(
      store.metadata.has(
        `${OWNER}:${linkPreviewDestinationDigest(new URL(url))}`,
      ),
    ).toBe(true);
    expect(
      store.metadata.has(
        `${OTHER_OWNER}:${linkPreviewDestinationDigest(new URL(url))}`,
      ),
    ).toBe(true);
    expect(dbMocks.getOwnedMediaAssetDetail).toHaveBeenCalledWith(
      expect.anything(),
      { assetId: ASSET_ID, userId: OTHER_OWNER },
    );
  });

  it("manual refresh bypasses the metadata cache and uses the manual allowance", async () => {
    let title = "First";
    const { transport, requests } = defaultTransport({
      page: () =>
        hop(
          `<html><head><meta property="og:title" content="${title}"></head></html>`,
        ),
    });
    const { service, store } = makeService({ transport });
    const url = "https://example.test/article";

    await service.preview({ ownerId: OWNER, url, mode: "automatic" });
    title = "Refreshed";
    const refreshed = await service.preview({
      ownerId: OWNER,
      url,
      mode: "refresh",
    });

    expect(refreshed.title).toBe("Refreshed");
    expect(store.jobs.map((job) => job.kind)).toStrictEqual([
      "automatic",
      "manual",
    ]);
    expect(
      requests.filter((entry) => entry.url.pathname === "/article"),
    ).toHaveLength(2);
    expect(
      store.metadata.get(
        `${OWNER}:${linkPreviewDestinationDigest(new URL(url))}`,
      )?.value.title,
    ).toBe("Refreshed");
  });

  it("returns unavailable for ineligible URLs with no quota or network work", async () => {
    const transport = vi.fn<GuardedTransport>();
    const { service, store } = makeService({ transport });
    for (const url of [
      "http://example.test/",
      "https://user:pass@example.test/",
      "https://example.test:8443/",
      "https://127.0.0.1/",
      "https://10.0.0.1/",
      "not a url",
      "mailto:hello@example.test",
    ]) {
      await expect(
        service.preview({ ownerId: OWNER, url, mode: "automatic" }),
      ).resolves.toStrictEqual({
        url,
        status: "unavailable",
        title: null,
        image: null,
      });
    }
    expect(store.jobs).toHaveLength(0);
    expect(transport).not.toHaveBeenCalled();
  });

  it("coalesces concurrent identical work and consumes one allowance", async () => {
    const pending: { resolve?: (value: GuardedHopBody) => void } = {};
    let markPageStarted: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      markPageStarted = resolve;
    });
    const { transport } = defaultTransport();
    let pageCalls = 0;
    const wrapped: GuardedTransport = (url, target, timeout, request) => {
      if (url.pathname === "/article") {
        pageCalls += 1;
        markPageStarted?.();
        return new Promise<GuardedHopBody>((resolve) => {
          pending.resolve = resolve;
        });
      }
      return transport(url, target, timeout, request);
    };
    const { service, store } = makeService({ transport: wrapped });
    const url = "https://example.test/article";

    const first = service.preview({ ownerId: OWNER, url, mode: "automatic" });
    const second = service.preview({ ownerId: OWNER, url, mode: "automatic" });
    await started;
    expect(store.jobs).toHaveLength(1);
    pending.resolve?.(
      hop(
        '<html><head><meta property="og:title" content="Coalesced"></head></html>',
      ),
    );
    const [a, b] = await Promise.all([first, second]);

    expect(a.title).toBe("Coalesced");
    expect(b.title).toBe("Coalesced");
    expect(store.jobs).toHaveLength(1);
    expect(pageCalls).toBe(1);
  });

  it("counts dispatched failures, does not cache them, and preserves existing previews on refresh failure", async () => {
    let pageStatus = 500;
    const { transport } = defaultTransport({
      page: () =>
        pageStatus === 500
          ? hop("server error", { status: 500 })
          : hop(
              '<html><head><meta property="og:title" content="Old"></head></html>',
            ),
    });
    const { service, store } = makeService({ transport });
    const url = "https://example.test/article";

    const failed = await service.preview({
      ownerId: OWNER,
      url,
      mode: "automatic",
    });
    expect(failed).toStrictEqual({
      url,
      status: "unavailable",
      title: null,
      image: null,
    });
    expect(store.jobs).toHaveLength(1);
    expect(
      store.metadata.has(
        `${OWNER}:${linkPreviewDestinationDigest(new URL(url))}`,
      ),
    ).toBe(false);

    pageStatus = 200;
    await service.preview({ ownerId: OWNER, url, mode: "automatic" });
    expect(store.jobs).toHaveLength(2);
    expect(
      store.metadata.get(
        `${OWNER}:${linkPreviewDestinationDigest(new URL(url))}`,
      )?.value.title,
    ).toBe("Old");

    pageStatus = 500;
    const refreshFailed = await service.preview({
      ownerId: OWNER,
      url,
      mode: "refresh",
    });
    expect(refreshFailed.status).toBe("unavailable");
    expect(store.jobs).toHaveLength(3);
    expect(
      store.metadata.get(
        `${OWNER}:${linkPreviewDestinationDigest(new URL(url))}`,
      )?.value.title,
    ).toBe("Old");

    const cached = await service.preview({
      ownerId: OWNER,
      url,
      mode: "automatic",
    });
    expect(cached.title).toBe("Old");
    expect(store.jobs).toHaveLength(3);
  });

  it("maps quota denial to RateLimitedError with retry availability", async () => {
    const { transport } = defaultTransport();
    const store = createStoreState();
    store.decide = (input) =>
      input.kind === "manual"
        ? { allowed: false, retryAfterSeconds: 42 }
        : { allowed: true };
    const { service } = makeService({ store, transport });
    const url = "https://example.test/article";

    await expect(
      service.preview({ ownerId: OWNER, url, mode: "refresh" }),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof RateLimitedError &&
        error.code === "RATE_LIMITED" &&
        error.status === 429 &&
        error.details !== undefined &&
        "retryAfter" in error.details &&
        error.details.retryAfter === 42,
    );
    expect(store.jobs).toHaveLength(1);

    const automatic = await service.preview({
      ownerId: OWNER,
      url,
      mode: "automatic",
    });
    expect(automatic.status).toBe("ready");
    expect(store.jobs).toHaveLength(2);
  });

  it("omits the image when the T06.11 pipeline fails and preserves editing", async () => {
    const storage = makeStorage({
      putObject: vi
        .fn()
        .mockResolvedValueOnce({ status: "stored" })
        .mockResolvedValueOnce({ status: "failed" }),
    });
    const { transport } = defaultTransport({
      page: () =>
        hop(
          '<html><head><meta property="og:title" content="Title only"><meta property="og:image" content="https://cdn.example.test/cover.png"></head></html>',
        ),
    });
    const { service, store } = makeService({ storage, transport });
    const url = "https://example.test/article";

    const result = await service.preview({
      ownerId: OWNER,
      url,
      mode: "automatic",
    });

    expect(result).toStrictEqual({
      url,
      status: "ready",
      title: "Title only",
      image: null,
    });
    expect(dbMocks.failOwnedMediaAsset).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        assetId: ASSET_ID,
        userId: OWNER,
        reason: "PROCESSING_FAILED",
      }),
    );
    expect(
      store.metadata.get(
        `${OWNER}:${linkPreviewDestinationDigest(new URL(url))}`,
      )?.value,
    ).toStrictEqual({ title: "Title only", imageAssetId: null });
    expect(storage.deleteObject).toHaveBeenCalledWith(
      `media/${OWNER}/${ASSET_ID}/original`,
    );
  });

  it("omits the image when preview access fails or is not owned", async () => {
    const store = createStoreState();
    const digest = linkPreviewDestinationDigest(
      new URL("https://example.test/a"),
    );
    store.metadata.set(`${OWNER}:${digest}`, {
      value: { title: "Cached", imageAssetId: ASSET_ID },
      ttlSeconds: 3600,
    });
    dbMocks.getOwnedMediaAssetDetail.mockResolvedValue(undefined);
    const { service } = makeService({ store });

    const result = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/a",
      mode: "automatic",
    });
    expect(result).toStrictEqual({
      url: "https://example.test/a",
      status: "ready",
      title: "Cached",
      image: null,
    });

    dbMocks.getOwnedMediaAssetDetail.mockResolvedValue(
      assetDetail(OWNER, ASSET_ID),
    );
    const failingStorage = makeStorage({
      createPreviewAccess: vi.fn().mockResolvedValue({ status: "failed" }),
    });
    const second = makeService({ store, storage: failingStorage });
    const withFailedAccess = await second.service.preview({
      ownerId: OWNER,
      url: "https://example.test/a",
      mode: "automatic",
    });
    expect(withFailedAccess.image).toBeNull();
    expect(withFailedAccess.status).toBe("ready");
    expect(store.jobs).toHaveLength(0);
  });

  it("honors robots exclusions before the page request", async () => {
    const { transport, requests } = defaultTransport({
      robots: () =>
        hop("User-agent: Splashh\nDisallow: /private", {
          contentType: "text/plain",
          headers: { "content-type": "text/plain" },
        }),
    });
    const { service, store } = makeService({ transport });

    const result = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/private/page",
      mode: "automatic",
    });

    expect(result.status).toBe("unavailable");
    expect(store.jobs).toHaveLength(1);
    expect(requests.map((entry) => entry.url.pathname)).toStrictEqual([
      "/robots.txt",
    ]);
  });

  it("honors the named fetcher group over the wildcard group", async () => {
    const { transport, requests } = defaultTransport({
      robots: () =>
        hop(
          "User-agent: *\nDisallow: /\n\nUser-agent: Splashh\nAllow: /article",
          {
            contentType: "text/plain",
            headers: { "content-type": "text/plain" },
          },
        ),
      page: () => hop("<html><head><title>Allowed</title></head></html>"),
    });
    const { service } = makeService({ transport });

    const result = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/article",
      mode: "automatic",
    });

    expect(result.title).toBe("Allowed");
    expect(requests.map((entry) => entry.url.pathname)).toContain("/article");
  });

  it.each([404, 410] as const)(
    "treats robots %i as absent, caches it with freshness and reuses it",
    async (status) => {
      const { transport, requests } = defaultTransport({
        robots: () =>
          hop("", {
            status,
            contentType: "text/plain",
            headers: {
              "content-type": "text/plain",
              "cache-control": "max-age=600",
              age: "100",
            },
          }),
        page: (url) =>
          hop(`<html><head><title>${url.pathname}</title></head></html>`),
      });
      const { service, store } = makeService({ transport });

      const first = await service.preview({
        ownerId: OWNER,
        url: "https://example.test/one",
        mode: "automatic",
      });
      const second = await service.preview({
        ownerId: OWNER,
        url: "https://example.test/two",
        mode: "automatic",
      });

      expect(first.title).toBe("/one");
      expect(second.title).toBe("/two");
      expect(store.jobs).toHaveLength(2);
      expect(
        requests.filter((entry) => entry.url.pathname === "/robots.txt"),
      ).toHaveLength(1);
      expect(
        store.robots.get(linkPreviewOriginDigest("https://example.test")),
      ).toMatchObject({
        ttlSeconds: 500,
        value: {
          absent: true,
          freshUntilMs: NOW_START + 500_000,
        },
      });
    },
  );

  it("caps robots freshness at one hour and subtracts inherited Age", async () => {
    const { transport } = defaultTransport({
      robots: () =>
        hop("User-agent: *\nAllow: /", {
          contentType: "text/plain",
          headers: {
            "content-type": "text/plain",
            "cache-control": "public, max-age=7200",
            age: "50",
          },
        }),
    });
    const { service, store } = makeService({ transport });

    await service.preview({
      ownerId: OWNER,
      url: "https://example.test/article",
      mode: "automatic",
    });

    expect(
      store.robots.get(linkPreviewOriginDigest("https://example.test")),
    ).toMatchObject({
      ttlSeconds: limits.linkPreview.robotsPermissionSeconds - 50,
      value: {
        freshUntilMs:
          NOW_START + (limits.linkPreview.robotsPermissionSeconds - 50) * 1000,
      },
    });
  });

  it("applies uncached no-store robots rules but never stores them", async () => {
    const { transport, requests } = defaultTransport({
      robots: () =>
        hop("User-agent: *\nAllow: /", {
          contentType: "text/plain",
          headers: {
            "content-type": "text/plain",
            "cache-control": "no-store",
          },
        }),
      page: (url) =>
        hop(`<html><head><title>${url.pathname}</title></head></html>`),
    });
    const { service, store } = makeService({ transport });

    await service.preview({
      ownerId: OWNER,
      url: "https://example.test/one",
      mode: "automatic",
    });
    await service.preview({
      ownerId: OWNER,
      url: "https://example.test/two",
      mode: "automatic",
    });

    expect(
      store.robots.has(linkPreviewOriginDigest("https://example.test")),
    ).toBe(false);
    expect(
      requests.filter((entry) => entry.url.pathname === "/robots.txt"),
    ).toHaveLength(2);
  });

  it("skips the optional preview on robots throttling, denial, server error or timeout", async () => {
    for (const status of [401, 403, 429, 500, 503]) {
      const { transport, requests } = defaultTransport({
        robots: () =>
          hop("denied", {
            status,
            contentType: "text/plain",
            headers: { "content-type": "text/plain" },
          }),
      });
      const { service } = makeService({ transport });
      const result = await service.preview({
        ownerId: OWNER,
        url: "https://example.test/article",
        mode: "automatic",
      });
      expect(result.status).toBe("unavailable");
      expect(requests.map((entry) => entry.url.pathname)).toStrictEqual([
        "/robots.txt",
      ]);
    }

    const { service } = makeService({ transport: timeoutTransport });
    await expect(
      service.preview({
        ownerId: OWNER,
        url: "https://example.test/article",
        mode: "automatic",
      }),
    ).resolves.toMatchObject({ status: "unavailable" });
  });

  it("revalidates stale robots with its validator and renews permission on 304", async () => {
    let robotsCalls = 0;
    let robotsMode: "initial" | "not-modified" | "error" = "initial";
    const seenConditional: (string | undefined)[] = [];
    const { transport, requests } = defaultTransport({
      robots: (_url, headers) => {
        robotsCalls += 1;
        seenConditional.push(headers["if-none-match"]);
        if (robotsMode === "not-modified") {
          return hop("", {
            status: 304,
            contentType: null,
            headers: { "cache-control": "max-age=120" },
          });
        }
        if (robotsMode === "error") {
          return hop("error", { status: 500, contentType: "text/plain" });
        }
        return hop("User-agent: Splashh\nAllow: /", {
          contentType: "text/plain",
          headers: {
            "content-type": "text/plain",
            etag: '"robots-v1"',
            "cache-control": "max-age=60",
          },
        });
      },
      page: (url) =>
        hop(`<html><head><title>${url.pathname}</title></head></html>`),
    });
    const { service, store } = makeService({ transport });
    const originDigest = linkPreviewOriginDigest("https://example.test");

    await service.preview({
      ownerId: OWNER,
      url: "https://example.test/one",
      mode: "automatic",
    });
    expect(store.robots.get(originDigest)?.value.freshUntilMs).toBe(
      NOW_START + 60_000,
    );
    expect(store.robots.get(originDigest)?.ttlSeconds).toBe(
      limits.linkPreview.robotsPermissionSeconds,
    );

    nowMs += 61_000;
    robotsMode = "not-modified";
    const renewed = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/two",
      mode: "automatic",
    });
    expect(renewed.title).toBe("/two");
    expect(seenConditional[1]).toBe('"robots-v1"');
    expect(store.robots.get(originDigest)?.value.freshUntilMs).toBe(
      nowMs + 120_000,
    );

    nowMs += 121_000;
    robotsMode = "error";
    const denied = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/three",
      mode: "automatic",
    });
    expect(denied.status).toBe("unavailable");
    // Old permission cannot renew after a failed revalidation.
    expect(store.robots.get(originDigest)?.value.freshUntilMs).toBeLessThan(
      nowMs,
    );
    expect(requests.some((entry) => entry.url.pathname === "/three")).toBe(
      false,
    );
  });

  it("rejects a 304 when no validator was stored", async () => {
    const { transport, requests } = defaultTransport({
      robots: () =>
        hop("", {
          status: 304,
          contentType: null,
          headers: { "cache-control": "max-age=60" },
        }),
    });
    const { service } = makeService({ transport });

    const result = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/article",
      mode: "automatic",
    });
    expect(result.status).toBe("unavailable");
    expect(requests.map((entry) => entry.url.pathname)).toStrictEqual([
      "/robots.txt",
    ]);
  });

  it("checks robots on every redirect hop and across origins", async () => {
    const { transport, requests } = defaultTransport({
      robots: (url) =>
        hop(
          url.hostname === "other.test"
            ? "User-agent: *\nDisallow: /final"
            : "User-agent: *\nAllow: /",
          {
            contentType: "text/plain",
            headers: { "content-type": "text/plain" },
          },
        ),
      page: (url) => {
        if (url.hostname === "example.test" && url.pathname === "/start") {
          return hop("", {
            status: 302,
            location: "https://other.test/final",
            contentType: null,
          });
        }
        return hop("<html><head><title>Should not load</title></head></html>");
      },
    });
    const { service } = makeService({ transport });

    const result = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/start",
      mode: "automatic",
    });

    expect(result.status).toBe("unavailable");
    expect(
      requests.map((entry) => `${entry.url.hostname}${entry.url.pathname}`),
    ).toStrictEqual([
      "example.test/robots.txt",
      "example.test/start",
      "other.test/robots.txt",
    ]);
  });

  it("shares the hop limit across robots and page redirects", async () => {
    const { transport, requests } = defaultTransport({
      robots: () =>
        hop("User-agent: *\nAllow: /", {
          contentType: "text/plain",
          headers: { "content-type": "text/plain" },
        }),
      page: () =>
        hop("", {
          status: 302,
          location: "/again",
          contentType: null,
        }),
    });
    const { service } = makeService({ transport });

    const result = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/start",
      mode: "automatic",
    });

    expect(result.status).toBe("unavailable");
    expect(requests).toHaveLength(4);
    expect(requests[0]?.url.pathname).toBe("/robots.txt");
  });

  it("returns unavailable for non-HTML, non-2xx, empty metadata and oversized responses", async () => {
    const cases: GuardedHopBody[] = [
      hop("plain", { contentType: "text/plain" }),
      hop("missing", { status: 404 }),
      hop("<html><head></head></html>"),
    ];
    for (const pageBody of cases) {
      const { transport } = defaultTransport({ page: () => pageBody });
      const { service, store } = makeService({ transport });
      const result = await service.preview({
        ownerId: OWNER,
        url: "https://example.test/article",
        mode: "automatic",
      });
      expect(result.status).toBe("unavailable");
      expect(store.metadata.size).toBe(0);
    }

    const { transport } = defaultTransport({
      page: () => ({
        status: 200,
        location: null,
        contentType: "text/html",
        headers: {},
        body: new Uint8Array(limits.linkPreview.maxBytesMib * 1024 * 1024 + 1),
      }),
    });
    const oversized = makeService({ transport });
    await expect(
      oversized.service.preview({
        ownerId: OWNER,
        url: "https://example.test/article",
        mode: "automatic",
      }),
    ).resolves.toMatchObject({ status: "unavailable" });
  });
});
