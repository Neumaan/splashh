import { site } from "@saas/config/site";
import { RateLimitedError } from "@saas/errors";
import {
  buildRateLimitKey,
  failOpen,
  slidingWindow,
  type LimiterCheck,
} from "@saas/security";

import { sendPlainEmail, type ResendEnv } from "../email/resend-rest";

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

export async function sendSecurityNotice(
  env: ResendEnv,
  to: string,
  kind: "email-changed" | "password-changed" | "two-factor-changed",
  logger?: { warn(v: unknown): void },
): Promise<void> {
  const subjects = {
    "email-changed": `${site.name} email address changed`,
    "password-changed": `${site.name} password updated`,
    "two-factor-changed": `${site.name} two-factor settings updated`,
  } as const;
  const texts = {
    "email-changed": `The email address on your ${site.name} account was changed. Contact ${site.supportEmail} if this was not you.`,
    "password-changed": `Your ${site.name} password was updated. Contact ${site.supportEmail} if this was not you.`,
    "two-factor-changed": `Two-factor authentication settings on your ${site.name} account were updated. Contact ${site.supportEmail} if this was not you.`,
  } as const;
  await sendPlainEmail(
    { to, subject: subjects[kind], text: texts[kind] },
    env,
    logger,
  );
}
