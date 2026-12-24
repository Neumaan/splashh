import { describe, expect, it, vi } from "vitest";

import type { ShortLinkLookupCache } from "../../src/short-links/lookup-cache";
import {
  resolveShortLink,
  type ShortLinkResolverPorts,
} from "../../src/short-links/service";
import { CODE, NOW_MS, redirectRecord, resolver } from "./support";

function ports(
  overrides: Partial<
    Pick<ShortLinkResolverPorts, "cache" | "accessGate" | "clicks" | "logger">
  > = {},
  nowMs = NOW_MS,
) {
  return { ...resolver(), ...overrides, nowMs: () => nowMs };
}

function cacheOf(
  overrides: Partial<ShortLinkLookupCache> = {},
): ShortLinkLookupCache {
  return {
    get: () => Promise.resolve(undefined),
    set: () => Promise.resolve(),
    ...overrides,
  };
}

describe("redirect resolution service (T07.03)", () => {
  it.each(["", "abc", "ab12cd345", "AB12CD34", "ab12-cd3", "ab12cd3!"])(
    "returns not_found for malformed code %j before any lookup",
    async (code) => {
      const p = ports({ cache: cacheOf() });
      await expect(resolveShortLink(code, {}, p)).resolves.toStrictEqual({
        kind: "not_found",
      });
      expect(p.findByCode).not.toHaveBeenCalled();
      expect(p.findById).not.toHaveBeenCalled();
      expect(p.recordClick).not.toHaveBeenCalled();
    },
  );

  it("uses a cached identity but re-reads the current row by id", async () => {
    const record = redirectRecord();
    const cache = cacheOf({
      get: () => Promise.resolve(record.id),
      set: () => Promise.reject(new Error("set should not be called")),
    });
    const p = ports({ cache });
    p.findById.mockResolvedValue(record);

    await expect(resolveShortLink(CODE, {}, p)).resolves.toStrictEqual({
      kind: "redirect",
      targetUrl: record.targetUrl,
    });
    expect(p.findById).toHaveBeenCalledWith(record.id, CODE);
    expect(p.findByCode).not.toHaveBeenCalled();
  });

  it("loads by code on a cache miss and stores only the link identity", async () => {
    const record = redirectRecord();
    const set = vi.fn(() => Promise.resolve());
    const p = ports({ cache: cacheOf({ set }) });
    p.findByCode.mockResolvedValue(record);

    await expect(resolveShortLink(CODE, {}, p)).resolves.toMatchObject({
      kind: "redirect",
    });
    expect(p.findByCode).toHaveBeenCalledWith(CODE);
    expect(set).toHaveBeenCalledWith(CODE, record.id);
  });

  it("switches the same warmed code to the newly published target on the next click", async () => {
    const published = redirectRecord({
      id: "01980000-0000-7000-8000-0000000000a1",
      targetUrl: "https://example.com/b",
      safetyCheckedUrl: "https://example.com/b",
    });
    const cache = cacheOf({ get: () => Promise.resolve(published.id) });
    const p = ports({ cache });
    p.findById.mockResolvedValue(published);

    await expect(resolveShortLink(CODE, {}, p)).resolves.toStrictEqual({
      kind: "redirect",
      targetUrl: "https://example.com/b",
    });
    expect(p.findById).toHaveBeenCalledWith(published.id, CODE);
    expect(p.findByCode).not.toHaveBeenCalled();
  });

  it("falls back to code lookup when a stale cached id no longer matches", async () => {
    const fresh = redirectRecord({
      id: "01980000-0000-7000-8000-0000000000f1",
    });
    const set = vi.fn(() => Promise.resolve());
    const p = ports({
      cache: cacheOf({ get: () => Promise.resolve("stale-id"), set }),
    });
    p.findById.mockResolvedValue(undefined);
    p.findByCode.mockResolvedValue(fresh);

    await expect(resolveShortLink(CODE, {}, p)).resolves.toMatchObject({
      kind: "redirect",
    });
    expect(p.findById).toHaveBeenCalledWith("stale-id", CODE);
    expect(p.findByCode).toHaveBeenCalledWith(CODE);
    expect(set).toHaveBeenCalledWith(CODE, fresh.id);
  });

  it("returns not_found when neither cache id nor code resolves", async () => {
    const p = ports({
      cache: cacheOf({ get: () => Promise.resolve("stale-id") }),
    });
    p.findById.mockResolvedValue(undefined);
    p.findByCode.mockResolvedValue(undefined);

    await expect(resolveShortLink(CODE, {}, p)).resolves.toStrictEqual({
      kind: "not_found",
    });
  });

  it("falls back to the database when cache reads fail and tolerates cache write failures", async () => {
    const record = redirectRecord();
    const warn = vi.fn();
    const p = ports({
      cache: cacheOf({
        get: () => Promise.reject(new Error("redis down")),
        set: () => Promise.reject(new Error("redis read only")),
      }),
      logger: { warn },
    });
    p.findByCode.mockResolvedValue(record);

    await expect(resolveShortLink(CODE, {}, p)).resolves.toMatchObject({
      kind: "redirect",
    });
    expect(p.findByCode).toHaveBeenCalledWith(CODE);
    expect(warn).toHaveBeenCalledWith({
      event: "short_links.lookup_cache_read_failed",
      error: "redis down",
    });
    expect(warn).toHaveBeenCalledWith({
      event: "short_links.lookup_cache_write_failed",
      error: "redis read only",
    });
  });

  it("maps every non-public state to not_found without clicks or access checks", async () => {
    const check = vi.fn(() => Promise.resolve("allow" as const));
    for (const record of [
      redirectRecord({ status: "disabled" }),
      redirectRecord({ pageStatus: "unpublished" }),
      redirectRecord({ pagePublishedAt: null }),
      redirectRecord({ ownerBanned: true }),
      redirectRecord({
        safetyStatus: "blocked",
        safetyExpiresAt: null,
      }),
    ]) {
      const p = ports({ accessGate: { check } });
      p.findByCode.mockResolvedValue(record);
      await expect(resolveShortLink(CODE, {}, p)).resolves.toStrictEqual({
        kind: "not_found",
      });
      expect(check).not.toHaveBeenCalled();
      expect(p.recordClick).not.toHaveBeenCalled();
    }
  });

  it("maps unknown, mismatched or expired safety evidence to evidence_missing with no click or Location", async () => {
    const check = vi.fn(() => Promise.resolve("allow" as const));
    for (const record of [
      redirectRecord({
        safetyStatus: "unknown",
        safetyCheckedUrl: null,
        safetyCheckedAt: null,
        safetyExpiresAt: null,
      }),
      redirectRecord({ safetyCheckedUrl: "https://example.com/old" }),
      redirectRecord({ safetyExpiresAt: new Date(NOW_MS) }),
    ]) {
      const p = ports({ accessGate: { check } });
      p.findByCode.mockResolvedValue(record);
      await expect(resolveShortLink(CODE, {}, p)).resolves.toStrictEqual({
        kind: "evidence_missing",
      });
      expect(check).not.toHaveBeenCalled();
      expect(p.recordClick).not.toHaveBeenCalled();
    }
  });

  it("applies the access gate allow, deny and unknown states", async () => {
    const allow = ports({
      accessGate: { check: () => Promise.resolve("allow") },
    });
    allow.findByCode.mockResolvedValue(redirectRecord());
    await expect(resolveShortLink(CODE, {}, allow)).resolves.toMatchObject({
      kind: "redirect",
    });
    expect(allow.recordClick).toHaveBeenCalledTimes(1);

    const deny = ports({
      accessGate: { check: () => Promise.resolve("deny") },
    });
    deny.findByCode.mockResolvedValue(redirectRecord());
    await expect(resolveShortLink(CODE, {}, deny)).resolves.toStrictEqual({
      kind: "not_found",
    });
    expect(deny.recordClick).not.toHaveBeenCalled();

    const unknown = ports({
      accessGate: { check: () => Promise.resolve("unknown") },
    });
    unknown.findByCode.mockResolvedValue(redirectRecord());
    await expect(resolveShortLink(CODE, {}, unknown)).resolves.toStrictEqual({
      kind: "evidence_missing",
    });
    expect(unknown.recordClick).not.toHaveBeenCalled();
  });

  it("fails closed as evidence_missing when the access gate throws", async () => {
    const warn = vi.fn();
    const p = ports({
      accessGate: {
        check: () => Promise.reject(new Error("policy unavailable")),
      },
      logger: { warn },
    });
    p.findByCode.mockResolvedValue(redirectRecord());

    await expect(resolveShortLink(CODE, {}, p)).resolves.toStrictEqual({
      kind: "evidence_missing",
    });
    expect(warn).toHaveBeenCalledWith({
      event: "short_links.access_gate_unavailable",
      error: "policy unavailable",
    });
    expect(p.recordClick).not.toHaveBeenCalled();
  });

  it("records normalized source categories for eligible non-bot redirects only", async () => {
    const p = ports();
    const record = redirectRecord();
    p.findByCode.mockResolvedValue(record);

    await expect(
      resolveShortLink(
        CODE,
        { src: "qr", utmSource: "partner", referrer: "https://x.com/a" },
        p,
      ),
    ).resolves.toMatchObject({ kind: "redirect" });
    expect(p.recordClick).toHaveBeenCalledWith({
      linkId: record.id,
      source: "qr",
      atMs: NOW_MS,
    });

    p.recordClick.mockClear();
    await expect(
      resolveShortLink(
        CODE,
        { userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1)" },
        p,
      ),
    ).resolves.toMatchObject({ kind: "redirect" });
    expect(p.recordClick).not.toHaveBeenCalled();
  });

  it("preserves the redirect when click buffering throws", async () => {
    const warn = vi.fn();
    const p = ports({
      clicks: {
        record: () => {
          throw new Error("buffer exploded");
        },
      },
      logger: { warn },
    });
    p.findByCode.mockResolvedValue(redirectRecord());

    await expect(resolveShortLink(CODE, {}, p)).resolves.toStrictEqual({
      kind: "redirect",
      targetUrl: "https://example.com/live",
    });
    expect(warn).toHaveBeenCalledWith({
      event: "short_links.click_record_failed",
      error: "buffer exploded",
    });
  });

  it("propagates database lookup errors to the route failure boundary", async () => {
    const p = ports();
    p.findByCode.mockRejectedValue(new Error("postgres down"));
    await expect(resolveShortLink(CODE, {}, p)).rejects.toThrow(
      "postgres down",
    );
    expect(p.recordClick).not.toHaveBeenCalled();
  });

  it("works without cache, access gate, click sink or logger ports", async () => {
    const p = ports({
      cache: undefined,
      accessGate: undefined,
      clicks: undefined,
      logger: undefined,
    });
    p.findByCode.mockResolvedValue(redirectRecord());
    await expect(resolveShortLink(CODE, {}, p)).resolves.toStrictEqual({
      kind: "redirect",
      targetUrl: "https://example.com/live",
    });
  });
});
