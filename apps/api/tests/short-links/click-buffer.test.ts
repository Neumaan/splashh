import { limits } from "@saas/config/limits";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  clickPeriodStart,
  createClickBuffer,
  type ClickBufferStore,
} from "../../src/short-links/click-buffer";

const NOW = Date.UTC(2026, 11, 14, 10, 37, 12, 345);
const HOUR = Date.UTC(2026, 11, 14, 10, 0, 0, 0);
const NEXT_HOUR = Date.UTC(2026, 11, 14, 11, 0, 0, 0);
const LINK = "01980000-0000-7000-8000-0000000000a1";
const OTHER_LINK = "01980000-0000-7000-8000-0000000000b1";

function storeOf(overrides: Partial<ClickBufferStore> = {}): {
  readonly store: ClickBufferStore;
  readonly incrementMany: ReturnType<
    typeof vi.fn<ClickBufferStore["incrementMany"]>
  >;
  readonly drain: ReturnType<typeof vi.fn<ClickBufferStore["drain"]>>;
} {
  const incrementMany = vi.fn<ClickBufferStore["incrementMany"]>(() =>
    Promise.resolve(),
  );
  const drain = vi.fn<ClickBufferStore["drain"]>(() => Promise.resolve([]));
  return {
    store: { incrementMany, drain, ...overrides },
    incrementMany,
    drain,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("click period", () => {
  it("floors to the UTC hour start", () => {
    expect(clickPeriodStart(NOW).toISOString()).toBe(
      new Date(HOUR).toISOString(),
    );
    expect(clickPeriodStart(HOUR).toISOString()).toBe(
      new Date(HOUR).toISOString(),
    );
    expect(clickPeriodStart(HOUR - 1).toISOString()).toBe(
      new Date(HOUR - 3_600_000).toISOString(),
    );
    expect(clickPeriodStart(NEXT_HOUR).toISOString()).toBe(
      new Date(NEXT_HOUR).toISOString(),
    );
  });
});

describe("instance-memory click buffer (D112-D113)", () => {
  it("aggregates eligible clicks by link, UTC hour and normalized source", () => {
    const s = storeOf();
    const buffer = createClickBuffer({ store: s.store, nowMs: () => NOW });
    buffer.record(LINK, "qr", NOW);
    buffer.record(LINK, "qr", NOW + 10);
    buffer.record(LINK, "direct", NOW);
    buffer.record(LINK, "qr", NOW + 3_600_000);
    buffer.record(OTHER_LINK, "qr", NOW);

    expect(buffer.pendingClicks()).toBe(5);
  });

  it("ignores invalid sources and empty link ids", () => {
    const s = storeOf();
    const buffer = createClickBuffer({ store: s.store, nowMs: () => NOW });
    buffer.record("", "qr", NOW);
    buffer.record(LINK, "not-a-source", NOW);
    buffer.record(LINK, "", NOW);
    expect(buffer.pendingClicks()).toBe(0);
    return expect(buffer.flush()).resolves.toBe(0);
  });

  it("flushes one aggregated snapshot per link/hour/source and clears pending", async () => {
    const s = storeOf();
    const buffer = createClickBuffer({ store: s.store, nowMs: () => NOW });
    buffer.record(LINK, "qr", NOW);
    buffer.record(LINK, "qr", NOW + 500);
    buffer.record(LINK, "instagram", NOW);
    buffer.record(LINK, "qr", NOW + 3_600_000);

    await expect(buffer.flush()).resolves.toBe(4);
    expect(buffer.pendingClicks()).toBe(0);
    expect(s.incrementMany).toHaveBeenCalledTimes(1);
    const entries = s.incrementMany.mock.calls[0]?.[0] ?? [];
    expect(
      [...entries].toSorted(
        (a, b) =>
          a.period.localeCompare(b.period) || a.source.localeCompare(b.source),
      ),
    ).toStrictEqual([
      {
        linkId: LINK,
        period: new Date(HOUR).toISOString(),
        source: "instagram",
        count: 1,
      },
      {
        linkId: LINK,
        period: new Date(HOUR).toISOString(),
        source: "qr",
        count: 2,
      },
      {
        linkId: LINK,
        period: new Date(NEXT_HOUR).toISOString(),
        source: "qr",
        count: 1,
      },
    ]);

    await expect(buffer.flush()).resolves.toBe(0);
    expect(s.incrementMany).toHaveBeenCalledTimes(1);
  });

  it("coalesces concurrent flushes into one in-flight write", async () => {
    let resolveWrite: (() => void) | undefined;
    let writes = 0;
    const incrementMany = vi.fn(() => {
      writes += 1;
      if (writes > 1) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        resolveWrite = resolve;
      });
    });
    const buffer = createClickBuffer({
      store: { incrementMany, drain: () => Promise.resolve([]) },
      nowMs: () => NOW,
    });
    buffer.record(LINK, "qr", NOW);

    const first = buffer.flush();
    buffer.record(LINK, "qr", NOW);
    const second = buffer.flush();
    expect(incrementMany).toHaveBeenCalledTimes(1);
    // A click recorded while a flush is in flight stays for the next flush.
    expect(buffer.pendingClicks()).toBe(1);
    resolveWrite?.();
    await expect(Promise.all([first, second])).resolves.toStrictEqual([1, 1]);
    expect(incrementMany).toHaveBeenCalledTimes(1);
    expect(buffer.pendingClicks()).toBe(1);

    await expect(buffer.flush()).resolves.toBe(1);
    expect(incrementMany).toHaveBeenCalledTimes(2);
  });

  it("retains the snapshot when the store fails and merges later clicks on retry", async () => {
    const incrementMany = vi
      .fn()
      .mockRejectedValueOnce(new Error("upstash down"))
      .mockResolvedValueOnce(undefined);
    const buffer = createClickBuffer({
      store: { incrementMany, drain: () => Promise.resolve([]) },
      nowMs: () => NOW,
    });
    buffer.record(LINK, "qr", NOW);
    buffer.record(LINK, "qr", NOW);

    await expect(buffer.flush()).rejects.toThrow("upstash down");
    expect(buffer.pendingClicks()).toBe(2);

    buffer.record(LINK, "qr", NOW);
    await expect(buffer.flush()).resolves.toBe(3);
    expect(buffer.pendingClicks()).toBe(0);
    const retryEntries = incrementMany.mock.calls[1]?.[0] ?? [];
    expect(retryEntries).toStrictEqual([
      {
        linkId: LINK,
        period: new Date(HOUR).toISOString(),
        source: "qr",
        count: 3,
      },
    ]);
  });

  it("runs the configured 60-second flush interval and stops cleanly", async () => {
    vi.useFakeTimers();
    const s = storeOf();
    const warnings = vi.fn();
    const buffer = createClickBuffer({
      store: s.store,
      nowMs: () => NOW,
      logger: { warn: warnings },
    });
    buffer.record(LINK, "direct", NOW);

    buffer.start();
    buffer.start();
    await vi.advanceTimersByTimeAsync(
      limits.analytics.clickBuffer.flushToUpstashSeconds * 1000,
    );
    expect(s.incrementMany).toHaveBeenCalledTimes(1);
    expect(buffer.pendingClicks()).toBe(0);
    expect(warnings).not.toHaveBeenCalled();

    buffer.stop();
    buffer.record(LINK, "direct", NOW);
    await vi.advanceTimersByTimeAsync(
      limits.analytics.clickBuffer.flushToUpstashSeconds * 1000 * 2,
    );
    expect(s.incrementMany).toHaveBeenCalledTimes(1);
    expect(buffer.pendingClicks()).toBe(1);
  });

  it("logs scheduled flush failures and retries them on the next tick", async () => {
    vi.useFakeTimers();
    const incrementMany = vi
      .fn()
      .mockRejectedValueOnce(new Error("scheduled failure"))
      .mockResolvedValueOnce(undefined);
    const warnings = vi.fn();
    const buffer = createClickBuffer({
      store: { incrementMany, drain: () => Promise.resolve([]) },
      nowMs: () => NOW,
      logger: { warn: warnings },
      flushIntervalMs: 1_000,
    });
    buffer.record(LINK, "email", NOW);
    buffer.start();

    await vi.advanceTimersByTimeAsync(1_000);
    expect(warnings).toHaveBeenCalledWith({
      event: "short_links.click_buffer_flush_failed",
      error: "scheduled failure",
    });
    expect(buffer.pendingClicks()).toBe(1);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(incrementMany).toHaveBeenCalledTimes(2);
    expect(buffer.pendingClicks()).toBe(0);
    buffer.stop();
  });
});
