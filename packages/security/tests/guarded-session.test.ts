/**
 * Behaviors under test — guarded per-hop sessions (T07.04):
 *
 * 1. A session keeps the SSRF rules on every hop (HTTPS/443, credentials,
 *    private and mixed DNS, redirect revalidation, named headers).
 * 2. The deadline, cumulative response-byte budget and hop limit are shared by
 *    every request through the session, including a policy hook's scoped
 *    robots request.
 * 3. Response headers are exposed lower-cased so callers can honour HTTP
 *    freshness; a policy hook runs before every network hop and can refuse a
 *    hop by throwing, and its scoped policy session is the only way to make a
 *    fetched policy request without re-entering the hook.
 * 4. Refusals emit one block event and never expose a URL.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SSRF_MAX_BYTES,
  SSRF_TIMEOUT_MS,
  SSRF_USER_AGENT,
  SsrfError,
  createGuardedSession,
  type GuardedHopBody,
  type GuardedTransport,
  type ResolvedAddress,
  type SsrfBlockEvent,
} from "../index";

const PUBLIC: ResolvedAddress = { address: "93.184.216.34", family: 4 };
const PRIVATE: ResolvedAddress = { address: "127.0.0.1", family: 4 };
const MIXED: readonly ResolvedAddress[] = [
  PUBLIC,
  { address: "10.0.0.4", family: 4 },
];

function hop(
  body: string,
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
    body: new TextEncoder().encode(body),
  };
}

function resolved(
  addresses: readonly ResolvedAddress[] = [PUBLIC],
): (hostname: string) => Promise<readonly ResolvedAddress[]> {
  return () => Promise.resolve(addresses);
}

async function rejection(promise: Promise<unknown>): Promise<SsrfError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof SsrfError) {
      return error;
    }
    throw new Error("expected SsrfError rejection", { cause: error });
  }
  throw new Error("expected rejection");
}

const redirectingTransport: GuardedTransport = (url) => {
  if (url.pathname === "/start") {
    return Promise.resolve(
      hop("", { status: 302, location: "/final", contentType: null }),
    );
  }
  return Promise.resolve(
    hop("<title>Hello</title>", {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        Age: "30",
        ETag: '"abc"',
      },
    }),
  );
};

const oversizedTransport: GuardedTransport = (
  _url,
  _target,
  _timeout,
  request,
) =>
  Promise.resolve({
    status: 200,
    location: null,
    contentType: "text/html",
    headers: {},
    body: new Uint8Array(request.maxResponseBytes + 1),
  });

describe("createGuardedSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T10:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("returns the final URL, status, headers and body of the checked hop", async () => {
    const session = createGuardedSession({
      resolve: resolved(),
      transport: redirectingTransport,
    });

    const result = await session.fetch("https://example.com/start");

    expect(result.url.href).toBe("https://example.com/final");
    expect(result.status).toBe(200);
    expect(result.contentType).toBe("text/html");
    expect(result.headers).toStrictEqual({
      "content-type": "text/html; charset=utf-8",
      age: "30",
      etag: '"abc"',
    });
    expect(new TextDecoder().decode(result.body)).toBe("<title>Hello</title>");
  });

  it("sends the named fetcher headers and per-request headers", async () => {
    const seen: Array<Readonly<Record<string, string>>> = [];
    const transport: GuardedTransport = (_url, _target, _timeout, request) => {
      seen.push(request.headers);
      return Promise.resolve(hop("ok"));
    };
    const session = createGuardedSession({
      resolve: resolved(),
      transport,
      userAgent: "Splashh/1.0 (link-preview)",
      accept: "text/html",
      headers: { "x-purpose": "preview" },
    });

    await session.fetch("https://example.com/", {
      headers: { "if-none-match": '"etag-1"' },
    });

    expect(seen).toStrictEqual([
      {
        accept: "text/html",
        "user-agent": "Splashh/1.0 (link-preview)",
        "x-purpose": "preview",
        "if-none-match": '"etag-1"',
      },
    ]);
  });

  it.each([
    { url: "http://example.com/", reason: "protocol-not-allowed" },
    {
      url: "https://user:pass@example.com/",
      reason: "credentials-not-allowed",
    },
    { url: "https://example.com:8443/", reason: "port-not-allowed" },
    { url: "not a url", reason: "invalid-url" },
    { url: "https://127.0.0.1/", reason: "blocked-address" },
  ] as const)("rejects $url before any connection", async ({ url, reason }) => {
    const transport = vi.fn<GuardedTransport>();
    const session = createGuardedSession({ resolve: resolved(), transport });

    const error = await rejection(session.fetch(url));

    expect(error.reason).toBe(reason);
    expect(transport).not.toHaveBeenCalled();
  });

  it("rejects a mixed DNS answer before connecting", async () => {
    const transport = vi.fn<GuardedTransport>();
    const session = createGuardedSession({
      resolve: resolved(MIXED),
      transport,
    });

    const error = await rejection(session.fetch("https://mixed.example/"));

    expect(error.reason).toBe("blocked-address");
    expect(error.resolvedIp).toBe("10.0.0.4");
    expect(transport).not.toHaveBeenCalled();
  });

  it("revalidates every redirect hop and rejects a private redirect target", async () => {
    const transport = vi.fn<GuardedTransport>(() =>
      Promise.resolve(
        hop("", { status: 301, location: "https://private.example/next" }),
      ),
    );
    const resolve = vi
      .fn<(hostname: string) => Promise<readonly ResolvedAddress[]>>()
      .mockResolvedValueOnce([PUBLIC])
      .mockResolvedValueOnce([PRIVATE]);
    const session = createGuardedSession({ resolve, transport });

    const error = await rejection(session.fetch("https://example.com/"));

    expect(error.reason).toBe("blocked-address");
    expect(transport).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledTimes(2);
  });

  it("returns a 304 cache validation result without treating it as a redirect", async () => {
    const session = createGuardedSession({
      resolve: resolved(),
      transport: () =>
        Promise.resolve(
          hop("", {
            status: 304,
            contentType: null,
            headers: { ETag: '"v1"' },
          }),
        ),
    });

    const result = await session.fetch("https://example.com/robots.txt");

    expect(result.status).toBe(304);
    expect(result.headers["etag"]).toBe('"v1"');
  });

  it("rejects a redirect without a location header", async () => {
    const session = createGuardedSession({
      resolve: resolved(),
      transport: () => Promise.resolve(hop("", { status: 302 })),
    });

    const error = await rejection(session.fetch("https://example.com/"));

    expect(error.reason).toBe("redirect-without-location");
  });

  it("shares the three-redirect hop limit across requests, counting robots work", async () => {
    let calls = 0;
    const session = createGuardedSession({
      resolve: resolved(),
      transport: (url) => {
        calls += 1;
        if (url.pathname === "/robots.txt") {
          return Promise.resolve(hop("User-agent: *\nAllow: /"));
        }
        return Promise.resolve(
          hop("", { status: 302, location: "/again", contentType: null }),
        );
      },
    });

    // Initial + 3 redirects would be four requests, but robots used one hop.
    await session.fetch("https://example.com/robots.txt");
    const error = await rejection(session.fetch("https://example.com/page"));

    expect(error.reason).toBe("too-many-redirects");
    expect(error.message).toBe("More than 3 redirects");
    expect(calls).toBe(4);
  });

  it("stops at three redirects within one request when no other work ran", async () => {
    let calls = 0;
    const session = createGuardedSession({
      resolve: resolved(),
      transport: () => {
        calls += 1;
        return Promise.resolve(
          hop("", { status: 302, location: "/again", contentType: null }),
        );
      },
    });

    const error = await rejection(session.fetch("https://example.com/"));

    expect(error.reason).toBe("too-many-redirects");
    expect(error.message).toBe("More than 3 redirects");
    expect(calls).toBe(4);
  });

  it("shares one eight-second deadline across a scoped policy fetch and the page", async () => {
    let now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const session = createGuardedSession({
      resolve: resolved(),
      timeoutMs: 8_000,
      transport: (url) => {
        // Each request consumes three seconds.
        now += 3_000;
        if (url.pathname === "/robots.txt") {
          return Promise.resolve(hop("User-agent: *\nAllow: /"));
        }
        return Promise.resolve(hop("<title>Page</title>"));
      },
    });

    const result = await session.fetch("https://example.com/page", {
      beforeHop: async (_url, _hop, policySession) => {
        await policySession.fetch("https://example.com/robots.txt");
      },
    });

    expect(result.status).toBe(200);
    now += 5_000;
    // The remaining 2 seconds are still shared with the next request.
    const error = await rejection(session.fetch("https://example.com/next"));
    expect(error.reason).toBe("timeout");
  });

  it("times out when the shared deadline is exhausted before a hop", async () => {
    let now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const transport = vi.fn<GuardedTransport>(() => {
      now += 8_000;
      return Promise.resolve(hop("ok"));
    });
    const session = createGuardedSession({
      resolve: resolved(),
      transport,
      timeoutMs: 8_000,
    });

    await session.fetch("https://example.com/first");
    const error = await rejection(session.fetch("https://example.com/second"));

    expect(error.reason).toBe("timeout");
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it("shares the two-MiB response-byte budget across requests", async () => {
    const half = new Uint8Array(SSRF_MAX_BYTES / 2);
    const transport = vi.fn<GuardedTransport>(() =>
      Promise.resolve({
        status: 200,
        location: null,
        contentType: "text/html",
        headers: {},
        body: half,
      }),
    );
    const session = createGuardedSession({
      resolve: resolved(),
      transport,
      maxRedirects: 10,
    });

    await session.fetch("https://example.com/half");
    await session.fetch("https://example.com/other-half");
    const error = await rejection(
      session.fetch("https://example.com/one-more"),
    );

    expect(error.reason).toBe("response-too-large");
    expect(error.message).toBe("Response exceeded its cap");
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it("rejects a response that crosses the remaining byte budget and exposes no partial body", async () => {
    const session = createGuardedSession({
      resolve: resolved(),
      transport: oversizedTransport,
    });

    const error = await rejection(session.fetch("https://example.com/"));

    expect(error.reason).toBe("response-too-large");
    expect(error.message).toBe("Response exceeded its cap");
  });

  it("runs the policy hook before every network hop and allows a scoped policy fetch", async () => {
    const seen: string[] = [];
    let robotsFetches = 0;
    const session = createGuardedSession({
      resolve: resolved(),
      transport: (url) => {
        if (url.pathname === "/robots.txt") {
          return Promise.resolve(hop("User-agent: *\nAllow: /"));
        }
        if (url.pathname === "/start") {
          return Promise.resolve(
            hop("", { status: 302, location: "/next", contentType: null }),
          );
        }
        return Promise.resolve(hop("done"));
      },
    });

    const result = await session.fetch("https://example.com/start", {
      beforeHop: async (url, hopNumber, policySession) => {
        seen.push(`${String(hopNumber)}:${url.pathname}`);
        robotsFetches += 1;
        await policySession.fetch("https://example.com/robots.txt");
      },
    });

    expect(result.status).toBe(200);
    expect(seen).toStrictEqual(["0:/start", "2:/next"]);
    expect(robotsFetches).toBe(2);
  });

  it("propagates a policy refusal without contacting the target", async () => {
    const transport = vi.fn<GuardedTransport>();
    const session = createGuardedSession({ resolve: resolved(), transport });

    await expect(
      session.fetch("https://example.com/private", {
        beforeHop: () => {
          throw new Error("robots excluded");
        },
      }),
    ).rejects.toThrow("robots excluded");
    expect(transport).not.toHaveBeenCalled();
  });

  it("emits one block event for an SSRF refusal and never logs the URL", async () => {
    const events: SsrfBlockEvent[] = [];
    const session = createGuardedSession({
      resolve: resolved(),
      transport: () => Promise.resolve(hop("ok")),
      actorId: "creator-1",
      requestId: "req-1",
    });

    const error = await rejection(
      session.fetch("https://127.0.0.1/admin?token=secret", {
        onBlock: (event) => events.push(event),
      }),
    );

    expect(error.reason).toBe("blocked-address");
    expect(events).toStrictEqual([
      {
        reason: "blocked-address",
        host: "127.0.0.1",
        resolvedIp: "127.0.0.1",
        requestId: "req-1",
        actorId: "creator-1",
      },
    ]);
  });

  it("defaults to the named fetcher headers and allows per-request overrides", async () => {
    const seen: Array<Readonly<Record<string, string>>> = [];
    const transport: GuardedTransport = (_url, _target, _timeout, request) => {
      seen.push(request.headers);
      return Promise.resolve(hop("ok"));
    };
    const session = createGuardedSession({ resolve: resolved(), transport });

    await session.fetch("https://example.com/");
    await session.fetch("https://example.com/next", {
      accept: "text/plain",
      headers: { "If-None-Match": '"v1"' },
    });

    expect(seen).toStrictEqual([
      { accept: "text/html", "user-agent": SSRF_USER_AGENT },
      {
        accept: "text/plain",
        "user-agent": SSRF_USER_AGENT,
        "if-none-match": '"v1"',
      },
    ]);
  });

  it("uses the configured default timeout unless overridden", async () => {
    const timeouts: number[] = [];
    const transport: GuardedTransport = (_url, _target, timeoutMs) => {
      timeouts.push(timeoutMs);
      return Promise.resolve(hop("ok"));
    };
    const defaultSession = createGuardedSession({
      resolve: resolved(),
      transport,
    });
    await defaultSession.fetch("https://example.com/");
    const customSession = createGuardedSession({
      resolve: resolved(),
      transport,
      timeoutMs: 2_500,
    });
    await customSession.fetch("https://example.com/");

    expect(timeouts).toStrictEqual([SSRF_TIMEOUT_MS, 2_500]);
  });

  it("scopes policy fetches to the hook capability without letting ordinary callers bypass the hook", async () => {
    const seen: string[] = [];
    const session = createGuardedSession({
      resolve: resolved(),
      transport: () => Promise.resolve(hop("ok")),
      beforeHop: async (url, _hop, policySession) => {
        seen.push(url.pathname);
        if (url.pathname === "/page") {
          const allowed = await policySession.fetch(
            "https://example.com/robots.txt",
          );
          expect(allowed.status).toBe(200);
        }
        throw new Error(`blocked ${url.pathname}`);
      },
    });

    await expect(session.fetch("https://example.com/page")).rejects.toThrow(
      "blocked /page",
    );
    await expect(
      session.fetch("https://example.com/robots.txt"),
    ).rejects.toThrow("blocked /robots.txt");
    expect(seen).toStrictEqual(["/page", "/robots.txt"]);
  });

  it("rejects an exhausted hop budget before resolving or connecting", async () => {
    const resolve = vi.fn<() => Promise<readonly ResolvedAddress[]>>(() =>
      Promise.resolve([PUBLIC]),
    );
    const transport = vi.fn<GuardedTransport>(() => Promise.resolve(hop("ok")));
    const session = createGuardedSession({
      resolve,
      transport,
      maxRedirects: 0,
    });

    await session.fetch("https://example.com/one");
    resolve.mockClear();
    const error = await rejection(session.fetch("https://example.com/two"));

    expect(error.reason).toBe("too-many-redirects");
    expect(resolve).not.toHaveBeenCalled();
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it("rejects an exhausted deadline before resolving", async () => {
    let now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const resolve = vi.fn<() => Promise<readonly ResolvedAddress[]>>(() =>
      Promise.resolve([PUBLIC]),
    );
    const session = createGuardedSession({
      resolve,
      timeoutMs: 1_000,
      transport: () => {
        now += 1_000;
        return Promise.resolve(hop("ok"));
      },
    });

    await session.fetch("https://example.com/one");
    resolve.mockClear();
    const error = await rejection(session.fetch("https://example.com/two"));

    expect(error.reason).toBe("timeout");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("rechecks the hop budget after a policy hook consumes a hop", async () => {
    const targets: string[] = [];
    const session = createGuardedSession({
      resolve: resolved(),
      maxRedirects: 0,
      transport: (url) => {
        targets.push(url.pathname);
        return Promise.resolve(hop("ok"));
      },
    });

    const error = await rejection(
      session.fetch("https://example.com/page", {
        beforeHop: async (_url, _hop, policySession) => {
          await policySession.fetch("https://example.com/robots.txt");
        },
      }),
    );

    expect(error.reason).toBe("too-many-redirects");
    expect(targets).toStrictEqual(["/robots.txt"]);
  });

  it("does not emit a block event for a non-SSFR policy refusal", async () => {
    const onBlock = vi.fn<(event: SsrfBlockEvent) => void>();
    const session = createGuardedSession({
      resolve: resolved(),
      transport: () => Promise.resolve(hop("ok")),
      onBlock,
    });

    await expect(
      session.fetch("https://example.com/", {
        beforeHop: () => {
          throw new Error("policy refused");
        },
      }),
    ).rejects.toThrow("policy refused");
    expect(onBlock).not.toHaveBeenCalled();
  });

  it("reports the blocked redirect host and session link id without logging the URL", async () => {
    const events: SsrfBlockEvent[] = [];
    const session = createGuardedSession({
      resolve: (hostname) =>
        Promise.resolve(hostname === "private.example" ? [PRIVATE] : [PUBLIC]),
      transport: () =>
        Promise.resolve(
          hop("", {
            status: 302,
            location: "https://private.example/secret?token=abc",
            contentType: null,
          }),
        ),
      linkId: "link-42",
      requestId: "req-2",
    });

    const error = await rejection(
      session.fetch("https://example.com/start", {
        onBlock: (event) => events.push(event),
      }),
    );

    expect(error.reason).toBe("blocked-address");
    expect(events).toStrictEqual([
      {
        reason: "blocked-address",
        host: "private.example",
        resolvedIp: "127.0.0.1",
        requestId: "req-2",
        linkId: "link-42",
      },
    ]);
  });
});
