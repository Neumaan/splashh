import { clickBufferField, parseClickBufferHash } from "./click-aggregate";
import type { ClickBufferStore } from "./click-buffer";

/**
 * Upstash tier of the D112-D113 click buffer. Flushes use one MULTI with one
 * HINCRBY per aggregate field; the six-hour drain reads and deletes the hash in
 * one MULTI so concurrent increments land either before the read or after the
 * delete, never in the gap. Only normalized categories and UTC hour periods are
 * stored; no visitor identifier exists in the hash.
 */
export const CLICK_BUFFER_KEY = "click-buffer:v1";

export interface UpstashTransactionPort {
  hincrby(key: string, field: string, increment: number): unknown;
  hgetall(key: string): unknown;
  del(key: string): unknown;
  exec(): Promise<unknown[]>;
}

export interface UpstashMultiPort {
  multi(): UpstashTransactionPort;
}

export function createUpstashClickStore(
  redis: UpstashMultiPort,
  key: string = CLICK_BUFFER_KEY,
): ClickBufferStore {
  return {
    async incrementMany(entries) {
      if (entries.length === 0) {
        return;
      }
      const tx = redis.multi();
      for (const entry of entries) {
        tx.hincrby(key, clickBufferField(entry), entry.count);
      }
      await tx.exec();
    },
    async drain() {
      const tx = redis.multi();
      tx.hgetall(key);
      tx.del(key);
      const result = await tx.exec();
      return parseClickBufferHash(result[0]);
    },
  };
}
