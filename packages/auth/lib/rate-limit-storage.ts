export interface SecondaryStorageClient {
  get(key: string): Promise<string | null>;
  getAndDelete(key: string): Promise<string | null>;
  incr(key: string, ttlSeconds: number): Promise<number>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
}

export interface SecondaryStorage {
  get(key: string): Promise<string | null>;
  getAndDelete(key: string): Promise<string | null>;
  increment(key: string, ttl: number): Promise<number>;
  set(key: string, value: string, ttl?: number): Promise<void>;
  delete(key: string): Promise<void>;
}

const KEY_PREFIX = "ba:";

/**
 * Adapts Upstash Redis to Better Auth's `secondaryStorage` interface while
 * failing open and emitting a throttled warning on Redis errors (D86, D87).
 */
export function createSecondaryStorage(
  client: SecondaryStorageClient,
  options?: { readonly onError?: (error: unknown) => void },
): SecondaryStorage {
  const report = (error: unknown): void => {
    options?.onError?.(error);
  };

  return {
    async get(key) {
      try {
        return await client.get(`${KEY_PREFIX}${key}`);
      } catch (error) {
        report(error);
        return null;
      }
    },
    async getAndDelete(key) {
      try {
        return await client.getAndDelete(`${KEY_PREFIX}${key}`);
      } catch (error) {
        report(error);
        return null;
      }
    },
    async increment(key, ttl) {
      try {
        return await client.incr(`${KEY_PREFIX}${key}`, ttl);
      } catch (error) {
        report(error);
        return 0;
      }
    },
    async set(key, value, ttl) {
      try {
        await client.set(`${KEY_PREFIX}${key}`, value, ttl);
      } catch (error) {
        report(error);
      }
    },
    async delete(key) {
      try {
        await client.del(`${KEY_PREFIX}${key}`);
      } catch (error) {
        report(error);
      }
    },
  };
}
