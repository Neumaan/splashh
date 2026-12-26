import type { RateLimitResult } from "@saas/security";
import { describe, expect, it, vi } from "vitest";

import type { ShortLinkRouteDeps } from "../../src/short-links/route";
import { CODE, NOW_MS, redirectRecord, resolver, appWith } from "./support";

function deps(
  overrides: Partial<{
    resolver: ShortLinkRouteDeps["resolver"];
    limit: ShortLinkRouteDeps["limit"];
  }> = {},
): ShortLinkRouteDeps {
  return {
    resolver: resolver(),
    limit: vi.fn((): Promise<RateLimitResult> =>
      Promise.resolve({ allowed: true }),
    ),
    nowMs: () => NOW_MS,
    ...overrides,
  };
}

describe("GET /l/:code route (T07.03)", () => {
  it("issues a 302 with Location and no-store for an eligible GET", async () => {
    const p = resolver();
    const record = redirectRecord();
    p.findByCode.mockResolvedValue(record);
    const res = await appWith(deps({ resolver: p })).inject({
      method: "GET",
      url: `/l/${CODE}?src=qr`,
    });

    expect(res.statusCode, res.body).toBe(302);
    expect(res.headers["location"]).toBe("https://example.com/live");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body).toBe("");
    expect(p.recordClick).toHaveBeenCalledWith({
      linkId: record.id,
      source: "qr",
      atMs: NOW_MS,
    });
  });

  it("returns the same generic no-store 404 for unknown, disabled, suspended, non-public, blocked and banned codes", async () => {
    const bodies: string[] = [];
    for (const record of [
      undefined,
      redirectRecord({ status: "disabled" }),
      redirectRecord({ pageStatus: "unpublished" }),
      redirectRecord({ pagePublishedAt: null }),
      redirectRecord({ ownerBanned: true }),
      redirectRecord({ pageSuspended: true }),
      redirectRecord({ safetyStatus: "blocked", safetyExpiresAt: null }),
    ]) {
      const p = resolver();
      p.findByCode.mockResolvedValue(record);
      const res = await appWith(deps({ resolver: p })).inject({
        method: "GET",
        url: `/l/${CODE}`,
      });
      expect(res.statusCode).toBe(404);
      expect(res.headers["cache-control"]).toBe("no-store");
      expect(res.headers["location"]).toBeUndefined();
      const body = res.json<{
        error: { code: string; message: string; requestId: string };
      }>();
      expect(body.error.code).toBe("NOT_FOUND");
      expect(body.error.message).toBe("Not found");
      expect(p.recordClick).not.toHaveBeenCalled();
      bodies.push(body.error.message);
    }
    expect(new Set(bodies).size).toBe(1);
  });

  it("returns a generic no-store 503 without Location or click for missing eligibility evidence", async () => {
    const p = resolver();
    p.findByCode.mockResolvedValue(
      redirectRecord({
        safetyStatus: "unknown",
        safetyCheckedUrl: null,
        safetyCheckedAt: null,
        safetyExpiresAt: null,
      }),
    );
    const res = await appWith(deps({ resolver: p })).inject({
      method: "GET",
      url: `/l/${CODE}`,
    });
    expect(res.statusCode).toBe(503);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["location"]).toBeUndefined();
    const body = res.json<{ error: { code: string; message: string } }>();
    expect(body.error.code).toBe("UPSTREAM_UNAVAILABLE");
    expect(body.error.message).toBe("Service unavailable");
    expect(p.recordClick).not.toHaveBeenCalled();
  });

  it("returns generic no-store 503 when the resolver throws", async () => {
    const p = resolver();
    p.findByCode.mockRejectedValue(new Error("database offline"));
    const res = await appWith(deps({ resolver: p })).inject({
      method: "GET",
      url: `/l/${CODE}`,
    });
    expect(res.statusCode).toBe(503);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["location"]).toBeUndefined();
    expect(res.json()).toMatchObject({
      error: { code: "UPSTREAM_UNAVAILABLE", message: "Service unavailable" },
    });
    expect(p.recordClick).not.toHaveBeenCalled();
  });

  it("limits per client IP and returns 429 with only Retry-After", async () => {
    const p = resolver();
    p.findByCode.mockResolvedValue(redirectRecord());
    const limit = vi.fn((): Promise<RateLimitResult> =>
      Promise.resolve({
        allowed: false,
        status: 429,
        code: "RATE_LIMITED",
        message: "Too many requests",
        retryAfter: 17,
        headers: { "Retry-After": "17" },
      }),
    );
    const res = await appWith(deps({ resolver: p, limit })).inject({
      method: "GET",
      url: `/l/${CODE}`,
      remoteAddress: "203.0.113.5",
    });
    expect(res.statusCode).toBe(429);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["retry-after"]).toBe("17");
    expect(res.headers["location"]).toBeUndefined();
    expect(res.headers["x-ratelimit-limit"]).toBeUndefined();
    expect(res.json()).toMatchObject({
      error: { code: "RATE_LIMITED", message: "Too many requests" },
    });
    expect(limit).toHaveBeenCalledWith("203.0.113.5", NOW_MS);
    expect(p.findByCode).not.toHaveBeenCalled();
    expect(p.recordClick).not.toHaveBeenCalled();
  });

  it("fails open when the limiter throws", async () => {
    const p = resolver();
    p.findByCode.mockResolvedValue(redirectRecord());
    const limit = vi.fn((): Promise<RateLimitResult> =>
      Promise.reject(new Error("limiter down")),
    );
    const res = await appWith(deps({ resolver: p, limit })).inject({
      method: "GET",
      url: `/l/${CODE}`,
    });
    expect(res.statusCode).toBe(302);
    expect(res.headers["location"]).toBe("https://example.com/live");
    expect(p.recordClick).toHaveBeenCalledTimes(1);
  });

  it("ignores a spoofed forwarded header from a direct public peer", async () => {
    const limit = vi.fn((): Promise<RateLimitResult> =>
      Promise.resolve({ allowed: true }),
    );
    const p = resolver();
    p.findByCode.mockResolvedValue(redirectRecord());
    const res = await appWith(deps({ resolver: p, limit })).inject({
      method: "GET",
      url: `/l/${CODE}`,
      remoteAddress: "8.8.8.8",
      headers: { "x-forwarded-for": "198.51.100.7" },
    });
    expect(res.statusCode).toBe(302);
    expect(limit).toHaveBeenCalledWith("8.8.8.8", NOW_MS);
  });

  it("uses the rightmost forwarded address as the single trusted Render hop", async () => {
    const limit = vi.fn((): Promise<RateLimitResult> =>
      Promise.resolve({ allowed: true }),
    );
    const p = resolver();
    p.findByCode.mockResolvedValue(redirectRecord());
    const res = await appWith(deps({ resolver: p, limit })).inject({
      method: "GET",
      url: `/l/${CODE}`,
      remoteAddress: "10.0.0.1",
      headers: { "x-forwarded-for": "203.0.113.9, 198.51.100.7" },
    });
    expect(res.statusCode).toBe(302);
    expect(limit).toHaveBeenCalledWith("198.51.100.7", NOW_MS);
  });

  it("rate-limits before boundary validation, bounds probe signals and never looks up malformed codes", async () => {
    const limit = vi.fn((): Promise<RateLimitResult> =>
      Promise.resolve({ allowed: true }),
    );
    const p = resolver();
    const oversized = await appWith(deps({ resolver: p, limit })).inject({
      method: "GET",
      url: "/l/123456789",
    });
    expect(oversized.statusCode).toBe(404);
    expect(oversized.headers["cache-control"]).toBe("no-store");
    expect(limit).toHaveBeenCalledTimes(1);
    expect(p.findByCode).not.toHaveBeenCalled();

    const short = await appWith(deps({ resolver: p, limit })).inject({
      method: "GET",
      url: "/l/abc",
    });
    expect(short.statusCode).toBe(404);
    expect(short.headers["cache-control"]).toBe("no-store");
    expect(limit).toHaveBeenCalledTimes(2);
    expect(p.findByCode).not.toHaveBeenCalled();

    const upper = await appWith(deps({ resolver: p })).inject({
      method: "GET",
      url: "/l/AB12CD34",
    });
    expect(upper.statusCode).toBe(404);
    expect(upper.headers["cache-control"]).toBe("no-store");
    expect(p.findByCode).not.toHaveBeenCalled();

    const oversizedQuery = "q".repeat(10_000);
    const bounded = await appWith(deps({ resolver: p, limit })).inject({
      method: "GET",
      url: `/l/${CODE}?src=${oversizedQuery}`,
    });
    expect(bounded.statusCode).toBe(404);
    expect(p.findByCode).toHaveBeenCalledTimes(1);
  });

  it("does not expose HEAD, so a probe never counts as a click", async () => {
    const p = resolver();
    p.findByCode.mockResolvedValue(redirectRecord());
    const res = await appWith(deps({ resolver: p })).inject({
      method: "HEAD",
      url: `/l/${CODE}`,
    });
    expect(res.statusCode).toBe(404);
    expect(res.headers["location"]).toBeUndefined();
    expect(p.findByCode).not.toHaveBeenCalled();
    expect(p.recordClick).not.toHaveBeenCalled();
  });

  it("passes query, referrer and user agent signals through and skips bot clicks", async () => {
    const p = resolver();
    p.findByCode.mockResolvedValue(redirectRecord());
    const res = await appWith(deps({ resolver: p })).inject({
      method: "GET",
      url: `/l/${CODE}?utm_source=youtube`,
      headers: {
        referer: "https://instagram.com/p/1",
        "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)",
      },
    });
    expect(res.statusCode).toBe(302);
    expect(p.recordClick).not.toHaveBeenCalled();

    const human = await appWith(deps({ resolver: p })).inject({
      method: "GET",
      url: `/l/${CODE}?utm_source=youtube`,
      headers: {
        referer: "https://instagram.com/p/1",
        "user-agent": "Mozilla/5.0 Safari/605.1.15",
      },
    });
    expect(human.statusCode).toBe(302);
    expect(p.recordClick).toHaveBeenCalledWith({
      linkId: redirectRecord().id,
      source: "youtube",
      atMs: NOW_MS,
    });
  });
});
