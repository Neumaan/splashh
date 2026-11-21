import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

import type { LimiterCheck } from "./rate-limit";

/**
 * The dev/CI adapter for the sliding-window wrapper (D85, D106). The Redis
 * endpoint comes from the validated environment; dev and CI point it at the
 * digest-pinned `serverless-redis-http` shim in docker-compose.yml. This is the
 * only place a concrete limiter is constructed — the wrapper stays pure.
 */
export interface UpstashLimiterConfig {
  readonly url: string;
  readonly token: string;
  readonly limit: number;
  readonly window: `${number} ${"s" | "m" | "h" | "d"}`;
  readonly prefix: string;
}

export function createUpstashCheck(config: UpstashLimiterConfig): LimiterCheck {
  const redis = new Redis({ url: config.url, token: config.token });
  const ratelimit = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(config.limit, config.window),
    prefix: config.prefix,
  });
  return async function check(key) {
    const decision = await ratelimit.limit(key);
    return { success: decision.success, reset: decision.reset };
  };
}
