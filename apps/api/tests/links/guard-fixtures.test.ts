import { limits } from "@saas/config/limits";
import type * as DbModule from "@saas/db";
import { SsrfError } from "@saas/security";
import type {
  GuardedTransport,
  ResolvedAddress,
  SsrfBlockEvent,
} from "@saas/security";
import {
  createServer,
  request as httpRequest,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { createLinkPreviewService } from "../../src/links/service";
import type {
  CachedLinkPreviewMetadata,
  CachedRobotsPermission,
  LinkPreviewJobRequest,
  LinkPreviewStore,
} from "../../src/links/store";

/**
 * Real-server fixtures for the guarded link-preview fetch path (T07.04).
 * A local HTTP server stands in for the remote origin; the injected transport
 * performs real socket requests to it, while DNS is the documented resolver
 * seam so tests can exercise private/mixed answers without public networks.
 */

const PUBLIC: ResolvedAddress = { address: "93.184.216.34", family: 4 };
const PRIVATE: ResolvedAddress = { address: "127.0.0.1", family: 4 };
const OWNER = "01950000-0000-7000-8000-000000000001";
const MAX_BYTES = limits.linkPreview.maxBytesMib * 1024 * 1024;

type RouteHandler = (
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
) => void;

function fakeStore() {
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
    consumeJob: (input) => {
      jobs.push(input);
      return Promise.resolve({ allowed: true });
    },
  };
  return { store, jobs, metadata, robots };
}

function responseHeadersOf(res: IncomingMessage): {
  readonly headers: Record<string, string>;
  readonly contentType: string | null;
} {
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(res.headers)) {
    const lower = name.toLowerCase();
    if (Array.isArray(value)) {
      headers[lower] = value.join(", ");
    } else if (value !== undefined) {
      headers[lower] = value;
    }
  }
  return {
    headers,
    contentType: headers["content-type"] ?? null,
  };
}

function standardRobots(
  _req: IncomingMessage,
  res: ServerResponse,
  path: string,
): boolean {
  if (path !== "/robots.txt") {
    return false;
  }
  res.statusCode = 200;
  res.setHeader("content-type", "text/plain");
  res.setHeader("cache-control", "max-age=3600");
  res.end("User-agent: *\nAllow: /");
  return true;
}

describe("guarded link preview real-server fixtures", () => {
  let server: Server;
  let port: number;
  let handler: RouteHandler;
  let hits: string[];
  let transportCalls: number;

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url?.startsWith("/hang")) {
        // Covered by deadline tests below.
      }
      const path = req.url ?? "/";
      hits.push(path);
      handler(req, res, path);
    });
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Node's address() union narrows to AddressInfo after listening on a TCP port
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  beforeEach(() => {
    hits = [];
    transportCalls = 0;
    handler = (_req, res) => {
      res.statusCode = 200;
      res.setHeader("content-type", "text/plain");
      res.end("ok");
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function realTransport(): GuardedTransport {
    return (url, _address, timeoutMs, request) => {
      transportCalls += 1;
      return new Promise((resolve, reject) => {
        const req = httpRequest(
          {
            host: "127.0.0.1",
            port,
            method: "GET",
            path: `${url.pathname}${url.search}`,
            headers: request.headers,
            timeout: timeoutMs,
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (chunk: Buffer) => chunks.push(chunk));
            res.on("end", () => {
              const { headers, contentType } = responseHeadersOf(res);
              const status = res.statusCode ?? 0;
              resolve({
                status,
                location: headers["location"] ?? null,
                contentType,
                headers,
                body: new Uint8Array(Buffer.concat(chunks)),
              });
            });
            res.on("error", () => {
              reject(new SsrfError("request-failed", "Response failed"));
            });
          },
        );
        req.on("timeout", () => {
          req.destroy();
          reject(new SsrfError("timeout", "Request exceeded its time budget"));
        });
        req.on("error", () => {
          reject(new SsrfError("request-failed", "Fetch failed"));
        });
        req.end();
      });
    };
  }

  function makeService(
    options: {
      readonly resolve?: (
        hostname: string,
      ) => Promise<readonly ResolvedAddress[]>;
      readonly onBlock?: (event: SsrfBlockEvent) => void;
    } = {},
  ) {
    const state = fakeStore();
    const service = createLinkPreviewService({
      store: state.store,
      // Only used if an image is cached; these fixtures return title metadata.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unsafe-class-instance-assignment -- the fixtures return title metadata and never call db helpers
      db: {} as DbModule.PlatformDb,
      nowMs: () => 1_700_000_000_000,
      logger: { warn: vi.fn() },
      guard: {
        resolve: options.resolve ?? (() => Promise.resolve([PUBLIC])),
        transport: realTransport(),
        ...(options.onBlock === undefined ? {} : { onBlock: options.onBlock }),
      },
    });
    return { service, state };
  }

  it("rejects private and mixed DNS answers before any real socket request", async () => {
    const blocks: SsrfBlockEvent[] = [];
    const { service, state } = makeService({
      resolve: (hostname) =>
        Promise.resolve(
          hostname === "mixed.test" ? [PUBLIC, PRIVATE] : [PRIVATE],
        ),
      onBlock: (event) => blocks.push(event),
    });

    for (const url of [
      "https://private.test/article",
      "https://mixed.test/article",
    ]) {
      const result = await service.preview({
        ownerId: OWNER,
        url,
        mode: "automatic",
      });
      expect(result.status).toBe("unavailable");
    }

    expect(transportCalls).toBe(0);
    expect(hits).toStrictEqual([]);
    expect(state.jobs).toHaveLength(2);
    expect(blocks.map((event) => event.reason)).toStrictEqual([
      "blocked-address",
      "blocked-address",
    ]);
    expect(blocks.every((event) => event.host.length > 0)).toBe(true);
    expect(JSON.stringify(blocks)).not.toContain("article");
  });

  it("blocks a real redirect hop to a private/mixed target", async () => {
    const blocks: SsrfBlockEvent[] = [];
    handler = (req, res, path) => {
      if (standardRobots(req, res, path)) return;
      res.statusCode = 302;
      res.setHeader("location", "https://private-hop.test/final");
      res.end();
    };
    const { service } = makeService({
      resolve: (hostname) =>
        Promise.resolve(hostname === "private-hop.test" ? [PRIVATE] : [PUBLIC]),
      onBlock: (event) => blocks.push(event),
    });

    const result = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/start",
      mode: "automatic",
    });

    expect(result.status).toBe("unavailable");
    expect(hits).toStrictEqual(["/robots.txt", "/start"]);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({
      reason: "blocked-address",
      host: "private-hop.test",
      resolvedIp: "127.0.0.1",
    });
  });

  it("rejects non-HTTPS, non-443, credential URLs and literal private addresses before the server", async () => {
    const { service, state } = makeService();
    for (const url of [
      "http://example.test/article",
      "https://example.test:8443/article",
      "https://user:pass@example.test/article",
      "https://127.0.0.1/article",
    ]) {
      const result = await service.preview({
        ownerId: OWNER,
        url,
        mode: "automatic",
      });
      expect(result.status).toBe("unavailable");
    }
    expect(state.jobs).toHaveLength(0);
    expect(transportCalls).toBe(0);
    expect(hits).toStrictEqual([]);
  });

  it("shares one deadline across two real requests through a guarded session", async () => {
    handler = (_req, res) => {
      setTimeout(() => {
        res.statusCode = 200;
        res.setHeader("content-type", "text/plain");
        res.end("delayed");
      }, 80);
    };
    const { createGuardedSession } = await import("@saas/security");
    const session = createGuardedSession({
      resolve: () => Promise.resolve([PUBLIC]),
      transport: realTransport(),
      timeoutMs: 120,
    });

    await session.fetch("https://example.test/first");
    await expect(
      session.fetch("https://example.test/second"),
    ).rejects.toMatchObject({ reason: "timeout" });
    expect(hits).toStrictEqual(["/first", "/second"]);
  });

  it("shares the two-MiB budget across robots and a real oversized page", async () => {
    handler = (req, res, path) => {
      if (standardRobots(req, res, path)) return;
      res.statusCode = 200;
      res.setHeader("content-type", "text/html");
      res.end(Buffer.alloc(MAX_BYTES, "a"));
    };
    const { service, state } = makeService();

    const result = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/article",
      mode: "automatic",
    });

    expect(result.status).toBe("unavailable");
    expect(state.metadata.size).toBe(0);
    expect(hits).toStrictEqual(["/robots.txt", "/article"]);
  });

  it("shares the hop limit across robots work and real redirect hops", async () => {
    handler = (req, res, path) => {
      if (standardRobots(req, res, path)) return;
      res.statusCode = 302;
      res.setHeader("location", "/again");
      res.end();
    };
    const { service } = makeService();

    const result = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/start",
      mode: "automatic",
    });

    expect(result.status).toBe("unavailable");
    expect(hits).toStrictEqual(["/robots.txt", "/start", "/again", "/again"]);
  });

  it("degrades gracefully on real connection resets and 5xx pages", async () => {
    let mode: "reset" | "500" = "reset";
    handler = (req, res, path) => {
      if (standardRobots(req, res, path)) return;
      if (mode === "reset") {
        req.socket.destroy();
        return;
      }
      res.statusCode = 500;
      res.setHeader("content-type", "text/html");
      res.end("<title>Error</title>");
    };
    const { service, state } = makeService();

    const reset = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/one",
      mode: "automatic",
    });
    expect(reset.status).toBe("unavailable");

    mode = "500";
    const serverError = await service.preview({
      ownerId: OWNER,
      url: "https://example.test/two",
      mode: "automatic",
    });
    expect(serverError.status).toBe("unavailable");
    expect(state.jobs).toHaveLength(2);
    expect(state.metadata.size).toBe(0);
  });
});
