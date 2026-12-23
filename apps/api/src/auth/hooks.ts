import { RateLimitedError } from "@saas/errors";
import {
  buildRateLimitKey,
  failOpen,
  slidingWindow,
  type LimiterCheck,
} from "@saas/security";

import type { ResendEnv } from "../email/resend-rest";

export interface AuthHookEnv extends ResendEnv {
  readonly RATE_LIMIT_SALT?: string | undefined;
  readonly TURNSTILE_SECRET_KEY?: string | undefined;
}

const DEFAULT_RETRY_AFTER_SECONDS = 60;

export async function enforceRateLimit(input: {
  readonly checker: LimiterCheck;
  readonly route: string;
  readonly identity: string;
  readonly salt: string;
  readonly nowMs: () => number;
  readonly onWarn: () => void;
  readonly message: string;
}): Promise<void> {
  const key = buildRateLimitKey({
    route: input.route,
    identity: input.identity,
    salt: input.salt,
  });
  const limit = failOpen(slidingWindow(input.checker), {
    captureException: () => undefined,
    warnThrottled: () => input.onWarn(),
  });
  const result = await limit(key, input.nowMs());
  if (!result.allowed) {
    throw new RateLimitedError(
      { retryAfter: result.retryAfter ?? DEFAULT_RETRY_AFTER_SECONDS },
      input.message,
    );
  }
}
