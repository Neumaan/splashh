/**
 * Behaviours under test — Better Auth Upstash secondary storage (D86, D87):
 *
 * - `get`, `set` (with and without TTL), and `delete` delegate to the injected
 *   Redis-compatible store under a deterministic prefix.
 * - On an Upstash outage/error, reads return `null`, writes/deletes fail open
 *   without throwing, and invoke the warning telemetry callback.
 */
import { describe, expect, it, vi } from "vitest";

import {
  createSecondaryStorage,
  type SecondaryStorageClient,
} from "../rate-limit-storage";

describe("createSecondaryStorage", () => {
  it("reads, increments, pops, writes with optional TTL, and deletes keys cleanly", async () => {
    const store = new Map<string, { value: string; ttl?: number }>();
    const client: SecondaryStorageClient = {
      get: (key) => Promise.resolve(store.get(key)?.value ?? null),
      getAndDelete: (key) => {
        const entry = store.get(key)?.value ?? null;
        store.delete(key);
        return Promise.resolve(entry);
      },
      incr: (key, ttlSeconds) => {
        const next = Number(store.get(key)?.value ?? "0") + 1;
        store.set(key, { value: String(next), ttl: ttlSeconds });
        return Promise.resolve(next);
      },
      set: (key, value, ttlSeconds) => {
        store.set(
          key,
          ttlSeconds === undefined ? { value } : { value, ttl: ttlSeconds },
        );
        return Promise.resolve();
      },
      del: (key) => {
        store.delete(key);
        return Promise.resolve();
      },
    };
    const onError = vi.fn();
    const storage = createSecondaryStorage(client, { onError });

    await storage.set("rate:1", "count-1", 60);
    expect(await storage.get("rate:1")).toBe("count-1");
    expect(store.get("ba:rate:1")).toStrictEqual({ value: "count-1", ttl: 60 });
    expect(await storage.getAndDelete("rate:1")).toBe("count-1");
    expect(await storage.get("rate:1")).toBeNull();

    expect(await storage.increment("rl:1", 30)).toBe(1);
    expect(store.get("ba:rl:1")).toStrictEqual({ value: "1", ttl: 30 });

    await storage.set("rate:2", "count-2");
    expect(store.get("ba:rate:2")).toStrictEqual({ value: "count-2" });

    await storage.delete("rate:2");
    expect(await storage.get("rate:2")).toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });

  it("fails open and notifies telemetry when Redis throws", async () => {
    const boom = new Error("upstash down");
    const client: SecondaryStorageClient = {
      get: () => Promise.reject(boom),
      getAndDelete: () => Promise.reject(boom),
      incr: () => Promise.reject(boom),
      set: () => Promise.reject(boom),
      del: () => Promise.reject(boom),
    };
    const onError = vi.fn();
    const storage = createSecondaryStorage(client, { onError });

    await expect(storage.get("k")).resolves.toBeNull();
    await expect(storage.getAndDelete("k")).resolves.toBeNull();
    await expect(storage.increment("k", 10)).resolves.toBe(0);
    await expect(storage.set("k", "v", 10)).resolves.toBeUndefined();
    await expect(storage.delete("k")).resolves.toBeUndefined();
    expect(onError).toHaveBeenCalledTimes(5);

    const silentStorage = createSecondaryStorage(client);
    await expect(silentStorage.get("k")).resolves.toBeNull();
    const emptyOptsStorage = createSecondaryStorage(client, {});
    await expect(emptyOptsStorage.get("k")).resolves.toBeNull();
    await expect(silentStorage.getAndDelete("k")).resolves.toBeNull();
    await expect(silentStorage.increment("k", 10)).resolves.toBe(0);
    await expect(silentStorage.set("k", "v", 10)).resolves.toBeUndefined();
    await expect(silentStorage.delete("k")).resolves.toBeUndefined();
  });
});
