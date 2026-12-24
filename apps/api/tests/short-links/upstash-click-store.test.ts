import { describe, expect, it, vi } from "vitest";

import {
  CLICK_BUFFER_KEY,
  createUpstashClickStore,
  type UpstashMultiPort,
  type UpstashTransactionPort,
} from "../../src/short-links/upstash-click-store";
import {
  clickBufferField,
  parseClickBufferField,
} from "../../src/short-links/click-aggregate";

const LINK = "01980000-0000-7000-8000-0000000000a1";
const PERIOD = "2026-12-14T10:00:00.000Z";

function fakeRedis(execResult: unknown[] = []) {
  const calls: string[] = [];
  const exec = vi.fn(() => Promise.resolve(execResult));
  const tx: UpstashTransactionPort = {
    hincrby: vi.fn((key: string, field: string, increment: number) => {
      calls.push(`hincrby:${key}:${field}:${String(increment)}`);
      return tx;
    }),
    hgetall: vi.fn((key: string) => {
      calls.push(`hgetall:${key}`);
      return tx;
    }),
    del: vi.fn((key: string) => {
      calls.push(`del:${key}`);
      return tx;
    }),
    exec,
  };
  const multi = vi.fn(() => tx);
  return {
    redis: { multi } satisfies UpstashMultiPort,
    calls,
    exec,
    multi,
    tx,
  };
}

describe("click buffer field encoding", () => {
  it("round-trips identity, UTC hour and source with no visitor identifier", () => {
    const field = clickBufferField({
      linkId: LINK,
      period: PERIOD,
      source: "instagram",
    });
    expect(field).toBe(`${LINK}|${PERIOD}|instagram`);
    expect(parseClickBufferField(field, "4")).toStrictEqual({
      linkId: LINK,
      period: PERIOD,
      source: "instagram",
      count: 4,
    });
    expect(parseClickBufferField(field, 4)).toStrictEqual({
      linkId: LINK,
      period: PERIOD,
      source: "instagram",
      count: 4,
    });
    expect(parseClickBufferField(field, "04")).toMatchObject({ count: 4 });
  });

  it("rejects malformed fields, unknown sources and non-positive counts", () => {
    const field = `${LINK}|${PERIOD}|qr`;
    for (const [badField, raw] of [
      ["only|two", "1"],
      [`${LINK}|${PERIOD}|qr|extra`, "1"],
      [`${LINK}|${PERIOD}|unknown`, "1"],
      [`${LINK}|not-a-date|qr`, "1"],
      [`|${PERIOD}|qr`, "1"],
      [field, "0"],
      [field, "-1"],
      [field, "1.5"],
      [field, "abc"],
      [field, null],
      [field, undefined],
      [field, {}],
    ] as const) {
      expect(parseClickBufferField(badField, raw)).toBeUndefined();
    }
  });
});

describe("Upstash click store (D112-D113)", () => {
  it("writes all aggregate increments in one MULTI with one HINCRBY per field", async () => {
    const fake = fakeRedis();
    const store = createUpstashClickStore(fake.redis);
    await store.incrementMany([
      { linkId: LINK, period: PERIOD, source: "qr", count: 2 },
      { linkId: LINK, period: PERIOD, source: "direct", count: 1 },
    ]);

    expect(fake.multi).toHaveBeenCalledTimes(1);
    expect(fake.calls).toStrictEqual([
      `hincrby:${CLICK_BUFFER_KEY}:${LINK}|${PERIOD}|qr:2`,
      `hincrby:${CLICK_BUFFER_KEY}:${LINK}|${PERIOD}|direct:1`,
    ]);
    expect(fake.exec).toHaveBeenCalledTimes(1);
  });

  it("does no Redis work for an empty flush", async () => {
    const fake = fakeRedis();
    const store = createUpstashClickStore(fake.redis);
    await store.incrementMany([]);
    expect(fake.multi).not.toHaveBeenCalled();
  });

  it("drains reads and deletes the hash in one MULTI and returns normalized entries", async () => {
    const fake = fakeRedis([
      {
        [`${LINK}|${PERIOD}|qr`]: "3",
        [`${LINK}|2026-12-14T11:00:00.000Z|instagram`]: 2,
        malformed: "9",
        [`${LINK}|${PERIOD}|unknown`]: "4",
        [`${LINK}|${PERIOD}|direct`]: "0",
      },
      1,
    ]);
    const store = createUpstashClickStore(fake.redis);
    await expect(store.drain()).resolves.toStrictEqual([
      { linkId: LINK, period: PERIOD, source: "qr", count: 3 },
      {
        linkId: LINK,
        period: "2026-12-14T11:00:00.000Z",
        source: "instagram",
        count: 2,
      },
    ]);
    expect(fake.calls).toStrictEqual([
      `hgetall:${CLICK_BUFFER_KEY}`,
      `del:${CLICK_BUFFER_KEY}`,
    ]);
    expect(fake.exec).toHaveBeenCalledTimes(1);
  });

  it("treats an empty or non-object hash as no clicks", async () => {
    for (const result of [
      [null, 0],
      [{}, 0],
      [undefined, 0],
      ["oops", 0],
      [[], 0],
    ]) {
      const store = createUpstashClickStore(fakeRedis(result).redis);
      await expect(store.drain()).resolves.toStrictEqual([]);
    }
  });

  it("propagates Redis failures so the caller can retry", async () => {
    const fake = fakeRedis();
    fake.exec.mockRejectedValueOnce(new Error("upstash unreachable"));
    const store = createUpstashClickStore(fake.redis);
    await expect(
      store.incrementMany([
        { linkId: LINK, period: PERIOD, source: "qr", count: 1 },
      ]),
    ).rejects.toThrow("upstash unreachable");

    fake.exec.mockRejectedValueOnce(new Error("upstash unreachable"));
    await expect(store.drain()).rejects.toThrow("upstash unreachable");
  });
});
