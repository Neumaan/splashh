import type { QrGeneratedImage } from "./generator";

/**
 * Bounded in-memory QR generation cache (T07.07). Entries expire after the
 * configured TTL and the least-recently-used entry is evicted at the
 * configured entry ceiling, so repeated dashboard downloads reuse rendered
 * bytes without unbounded process memory.
 */

export interface QrCache {
  get(key: string): QrGeneratedImage | undefined;
  set(key: string, value: QrGeneratedImage): void;
}

export interface QrCacheOptions {
  readonly maxEntries: number;
  readonly ttlSeconds: number;
  readonly nowMs: () => number;
}

interface CacheEntry {
  readonly value: QrGeneratedImage;
  readonly expiresAtMs: number;
}

const MILLISECONDS_PER_SECOND = 1000;

export function createQrCache(options: QrCacheOptions): QrCache {
  const entries = new Map<string, CacheEntry>();
  const ttlMs = options.ttlSeconds * MILLISECONDS_PER_SECOND;

  return {
    get(key) {
      const entry = entries.get(key);
      if (entry === undefined) {
        return undefined;
      }
      if (options.nowMs() >= entry.expiresAtMs) {
        entries.delete(key);
        return undefined;
      }
      // Refresh recency so the least-recently-used entry is evicted first.
      entries.delete(key);
      entries.set(key, entry);
      return entry.value;
    },
    set(key, value) {
      if (options.maxEntries <= 0) {
        return;
      }
      entries.delete(key);
      entries.set(key, {
        value,
        expiresAtMs: options.nowMs() + ttlMs,
      });
      while (entries.size > options.maxEntries) {
        const oldest = entries.keys().next();
        if (oldest.done === true) {
          break;
        }
        entries.delete(oldest.value);
      }
    },
  };
}
