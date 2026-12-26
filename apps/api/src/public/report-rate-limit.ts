import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import {
  buildRateLimitKey,
  failOpen,
  slidingWindow,
  type LimiterCheck,
  type RateLimitResult,
  type RateLimitTelemetry,
} from "@saas/security";

/**
 * Rolling-hour visitor report attempt limiter (T07.06): five attempts per
 * trusted IP. Keys are HMAC-salted with the shared salt; raw IPs never leave
 * the request boundary. The route boundary also fails open if the limiter
 * itself throws, matching the shared contract.
 */
export function createReportLimiter(options: {
  readonly check: LimiterCheck;
  readonly salt: string;
  readonly telemetry: RateLimitTelemetry;
}): (ip: string, nowMs: number) => Promise<RateLimitResult> {
  const limit = slidingWindow(options.check);
  const guarded = failOpen(limit, options.telemetry);
  return (ip, nowMs) => {
    const key = buildRateLimitKey({
      route: routes.api.publicReports(),
      identity: ip,
      salt: options.salt,
    });
    return guarded(key, nowMs);
  };
}

export const reportRateLimit = {
  perIp: limits.abuseReports.rate.perIp,
  windowSeconds: limits.abuseReports.rate.windowSeconds,
} as const;
