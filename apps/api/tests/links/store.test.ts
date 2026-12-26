import { describe, expect, it, vi } from "vitest";

import {
  createRedisLinkPreviewStore,
  linkPreviewDestinationDigest,
  linkPreviewOriginDigest,
  type LinkPreviewRedisPort,
} from "../../src/links/store";

function createFakeRedis() {
  const values = new Map<string, unknown>();
  const sets: {
    key: string;
    value: string;
    options: { readonly ex?: number } | undefined;
  }[] = [];
  const evals: {
    script: string;
    keys: readonly string[];
    args: readonly string[];
  }[] = [];
  let evalResult: unknown = [1, 0];
  const port: LinkPreviewRedisPort = {
    get: vi.fn((key: string) =>
      Promise.resolve(values.has(key) ? values.get(key) : null),
    ),
    set: vi.fn((key, value, options) => {
      values.set(key, value);
      sets.push({ key, value, options });
      return Promise.resolve("OK");
    }),
    eval: vi.fn((script, keys, args) => {
      evals.push({ script, keys, args });
      return Promise.resolve(evalResult);
    }),
  };
  return {
    port,
    values,
    sets,
    evals,
    setEvalResult(value: unknown) {
      evalResult = value;
    },
  };
}

describe("link preview digests", () => {
  it("digests destination URLs and origins deterministically", () => {
    const url = new URL("https://example.com/page?x=1");
    expect(linkPreviewDestinationDigest(url)).toBe(
      linkPreviewDestinationDigest(new URL(url.href)),
    );
    expect(linkPreviewDestinationDigest(url)).not.toBe(
      linkPreviewDestinationDigest(new URL("https://example.com/page?x=2")),
    );
    expect(linkPreviewDestinationDigest(url)).toMatch(/^[0-9a-f]{64}$/u);
    expect(linkPreviewOriginDigest("https://example.com")).toMatch(
      /^[0-9a-f]{64}$/u,
    );
  });
});

describe("createRedisLinkPreviewStore metadata cache", () => {
  it("round-trips metadata with the configured TTL", async () => {
    const fake = createFakeRedis();
    const store = createRedisLinkPreviewStore(fake.port);
    const digest = linkPreviewDestinationDigest(new URL("https://example.com"));

    await store.setMetadata(
      "owner-1",
      digest,
      { title: "Example", imageAssetId: "asset-1" },
      3600,
    );
    expect(await store.getMetadata("owner-1", digest)).toStrictEqual({
      title: "Example",
      imageAssetId: "asset-1",
    });
    expect(fake.sets[0]?.options).toStrictEqual({ ex: 3600 });
    expect(fake.sets[0]?.key).toContain("owner-1");
    expect(fake.sets[0]?.key).toContain(digest);
  });

  it("scopes metadata reads per owner", async () => {
    const fake = createFakeRedis();
    const store = createRedisLinkPreviewStore(fake.port);
    const digest = linkPreviewDestinationDigest(new URL("https://example.com"));
    await store.setMetadata(
      "owner-1",
      digest,
      { title: "Example", imageAssetId: null },
      60,
    );
    expect(await store.getMetadata("owner-2", digest)).toBeNull();
  });

  it("skips non-positive TTL writes and ignores malformed stored values", async () => {
    const fake = createFakeRedis();
    const store = createRedisLinkPreviewStore(fake.port);
    await store.setMetadata(
      "owner",
      "digest",
      { title: null, imageAssetId: null },
      0,
    );
    expect(fake.sets).toHaveLength(0);

    fake.values.set("link-preview:v1:metadata:owner:digest", "{bad");
    expect(await store.getMetadata("owner", "digest")).toBeNull();

    fake.values.set(
      "link-preview:v1:metadata:owner:digest",
      JSON.stringify({ title: 42, imageAssetId: null }),
    );
    expect(await store.getMetadata("owner", "digest")).toBeNull();
  });

  it("accepts values returned as parsed objects by the Redis client", async () => {
    const fake = createFakeRedis();
    fake.values.set("link-preview:v1:metadata:owner:digest", {
      title: "Parsed",
      imageAssetId: null,
    });
    const store = createRedisLinkPreviewStore(fake.port);
    expect(await store.getMetadata("owner", "digest")).toStrictEqual({
      title: "Parsed",
      imageAssetId: null,
    });
  });
});

describe("createRedisLinkPreviewStore robots cache", () => {
  it("round-trips permission records and validators", async () => {
    const fake = createFakeRedis();
    const store = createRedisLinkPreviewStore(fake.port);
    const permission = {
      absent: false,
      groups: [
        {
          userAgents: ["Splashh"],
          rules: [{ allow: false, pattern: "/private" }],
        },
      ],
      etag: '"v1"',
      lastModified: "Wed, 21 Oct 2015 07:28:00 GMT",
      freshUntilMs: 1_700_000_000_000,
      headers: { "cache-control": "max-age=600" },
    } as const;

    await store.setRobots("origin-digest", permission, 600);
    expect(await store.getRobots("origin-digest")).toStrictEqual(permission);
    expect(fake.sets[0]?.options).toStrictEqual({ ex: 600 });
    expect(fake.sets[0]?.key).toContain("origin-digest");
  });

  it("drops malformed robots records", async () => {
    const fake = createFakeRedis();
    const store = createRedisLinkPreviewStore(fake.port);
    fake.values.set(
      "link-preview:v1:robots:origin-digest",
      JSON.stringify({ absent: "no", groups: [], headers: {} }),
    );
    expect(await store.getRobots("origin-digest")).toBeNull();
  });
});

describe("createRedisLinkPreviewStore job quotas", () => {
  const input = {
    ownerId: "owner-1",
    destinationDigest: "dest-digest",
    kind: "manual" as const,
    nowMs: 1_700_000_000_000,
    jobId: "job-1",
  };

  it("passes configured limits and job data to the atomic script", async () => {
    const fake = createFakeRedis();
    const store = createRedisLinkPreviewStore(fake.port, {
      manualPerMinutePerDestination: 1,
      manualPerHourPerCreator: 30,
      automaticPerHourPerCreator: 60,
    });
    await store.consumeJob(input);
    expect(fake.evals).toHaveLength(1);
    const call = fake.evals[0];
    expect(call?.keys[0]).toContain("manual-hour");
    expect(call?.keys[0]).toContain("owner-1");
    expect(call?.keys[1]).toContain("minute");
    expect(call?.keys[1]).toContain("dest-digest");
    expect(call?.args).toStrictEqual([
      "1700000000000",
      "60000",
      "3600000",
      "1",
      "30",
      "job-1",
      "manual",
    ]);
  });

  it("uses the automatic hour budget and skips the manual minute window", async () => {
    const fake = createFakeRedis();
    const store = createRedisLinkPreviewStore(fake.port);
    await store.consumeJob({ ...input, kind: "automatic", jobId: "job-2" });
    const call = fake.evals[0];
    expect(call?.keys[0]).toContain("automatic-hour");
    expect(call?.args[3]).toBe("1");
    expect(call?.args[4]).toBe("60");
    expect(call?.args[6]).toBe("automatic");
  });

  it("parses allow and deny decisions with rounded retry after", async () => {
    const fake = createFakeRedis();
    const store = createRedisLinkPreviewStore(fake.port);
    fake.setEvalResult([1, 0]);
    await expect(store.consumeJob(input)).resolves.toStrictEqual({
      allowed: true,
    });
    fake.setEvalResult([0, 61_001]);
    await expect(store.consumeJob(input)).resolves.toStrictEqual({
      allowed: false,
      retryAfterSeconds: 62,
    });
    fake.setEvalResult([0, 0]);
    await expect(store.consumeJob(input)).resolves.toStrictEqual({
      allowed: false,
      retryAfterSeconds: 1,
    });
  });

  it("denies with a retry window when Redis returns an unexpected response", async () => {
    const fake = createFakeRedis();
    const store = createRedisLinkPreviewStore(fake.port);
    fake.setEvalResult("unexpected");
    await expect(store.consumeJob(input)).resolves.toStrictEqual({
      allowed: false,
      retryAfterSeconds: 1,
    });
  });
});
