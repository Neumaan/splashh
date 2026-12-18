import { defaults } from "@saas/config/defaults";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import {
  completeUserConsent,
  findUserByEmail,
  type PlatformDb,
} from "@saas/db";
import { AppError, RateLimitedError } from "@saas/errors";
import {
  buildRateLimitKey,
  failOpen,
  slidingWindow,
  verifyTurnstile,
  type LimiterCheck,
  type TurnstileFetcher,
} from "@saas/security";
import type { FastifyReply, FastifyRequest } from "fastify";

import { assertValidPassword, assertValidTimezone } from "@saas/auth";
import { sendPlainEmail, type ResendEnv } from "../email/resend-rest";

export interface AuthHookEnv extends ResendEnv {
  readonly RATE_LIMIT_SALT?: string | undefined;
  readonly TURNSTILE_SECRET_KEY?: string | undefined;
}

export interface AuthHookDeps {
  readonly db: PlatformDb;
  readonly env: AuthHookEnv;
  readonly nowMs: () => number;
  readonly turnstileFetcher?: TurnstileFetcher | undefined;
  readonly emailLimiters?:
    | {
        readonly signUp: LimiterCheck;
        readonly signIn: LimiterCheck;
        readonly reset: LimiterCheck;
      }
    | undefined;
}

const AUTH_PREFIX = routes.api.auth();
const TURNSTILE_PATHS = new Set([
  `${AUTH_PREFIX}/sign-up/email`,
  `${AUTH_PREFIX}/sign-in/email`,
  `${AUTH_PREFIX}/request-password-reset`,
]);
const PASSWORD_CHANGE_PATHS = new Set([
  `${AUTH_PREFIX}/sign-up/email`,
  `${AUTH_PREFIX}/reset-password`,
  `${AUTH_PREFIX}/change-password`,
  `${AUTH_PREFIX}/set-password`,
]);

function stringProp(body: unknown, key: string): string | undefined {
  if (body === null || typeof body !== "object") {
    return undefined;
  }
  const value: unknown = Reflect.get(body, key);
  return typeof value === "string" ? value : undefined;
}

function booleanProp(body: unknown, key: string): boolean | undefined {
  if (body === null || typeof body !== "object") {
    return undefined;
  }
  const value: unknown = Reflect.get(body, key);
  return typeof value === "boolean" ? value : undefined;
}

export function authPathOnly(url: string): string {
  const index = url.indexOf("?");
  return index === -1 ? url : url.slice(0, index);
}

async function checkTurnstileHeader(
  request: FastifyRequest,
  deps: AuthHookDeps,
): Promise<void> {
  const secret = deps.env.TURNSTILE_SECRET_KEY;
  if (secret === undefined || secret.length === 0) {
    return;
  }
  const headerToken = request.headers["cf-turnstile-response"];
  const bodyToken = stringProp(request.body, "turnstileToken");
  const token =
    typeof headerToken === "string" ? headerToken : (bodyToken ?? "");
  const outcome = await verifyTurnstile(
    { token, secret, remoteIp: request.ip },
    deps.turnstileFetcher,
  );
  if (outcome === "reject") {
    throw new AppError("FORBIDDEN", "Turnstile verification failed");
  }
  if (outcome === "network-fail") {
    request.log.warn({ event: "turnstile.fail_open", requestId: request.id });
  }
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

async function checkEmailRateLimit(
  path: string,
  body: unknown,
  deps: AuthHookDeps,
  request: FastifyRequest,
): Promise<void> {
  const email = stringProp(body, "email")?.trim().toLowerCase();
  const salt = deps.env.RATE_LIMIT_SALT;
  if (
    email === undefined ||
    salt === undefined ||
    deps.emailLimiters === undefined
  ) {
    return;
  }
  const routeMap = new Map<
    string,
    { readonly route: string; readonly checker: LimiterCheck }
  >([
    [
      `${AUTH_PREFIX}/sign-up/email`,
      { route: "auth.signUp", checker: deps.emailLimiters.signUp },
    ],
    [
      `${AUTH_PREFIX}/sign-in/email`,
      { route: "auth.signIn", checker: deps.emailLimiters.signIn },
    ],
    [
      `${AUTH_PREFIX}/request-password-reset`,
      { route: "auth.reset", checker: deps.emailLimiters.reset },
    ],
  ]);
  const target = routeMap.get(path);
  if (target === undefined) {
    return;
  }
  await enforceRateLimit({
    checker: target.checker,
    route: target.route,
    identity: email,
    salt,
    nowMs: deps.nowMs,
    onWarn: () =>
      request.log.warn({ event: "ratelimit.fail_open", route: target.route }),
    message: "Too many requests",
  });
}

function signUpTimezone(body: unknown): string {
  return assertValidTimezone(stringProp(body, "timezone") ?? "UTC");
}

function validateSignUpConsent(body: unknown): void {
  const ageConfirmed = booleanProp(body, "ageConfirmed");
  const termsAccepted = booleanProp(body, "termsAccepted");
  const termsVersion = stringProp(body, "termsVersion");
  if (
    ageConfirmed !== true ||
    termsAccepted !== true ||
    termsVersion !== defaults.legal.termsVersion
  ) {
    throw new AppError("VALIDATION_FAILED", "Legal consent required");
  }
  signUpTimezone(body);
}

/**
 * Fastify `preHandler` for `/api/auth/*` enforcing Turnstile (D102), per-email
 * HMAC'd Upstash limits (D86), password policy (D188), 18+/Terms consent
 * (D184), and Google pre-hijack protection (D197).
 */
export async function runAuthPreHandler(
  request: FastifyRequest,
  _reply: FastifyReply,
  deps: AuthHookDeps,
): Promise<void> {
  if (request.method !== "POST") {
    return;
  }
  const path = authPathOnly(request.url);
  if (TURNSTILE_PATHS.has(path)) {
    await checkTurnstileHeader(request, deps);
    await checkEmailRateLimit(path, request.body, deps, request);
  }
  if (PASSWORD_CHANGE_PATHS.has(path)) {
    const pw =
      stringProp(request.body, "password") ??
      stringProp(request.body, "newPassword");
    if (pw !== undefined) {
      assertValidPassword(pw);
    }
  }
  if (path === `${AUTH_PREFIX}/sign-up/email`) {
    validateSignUpConsent(request.body);
    const email = stringProp(request.body, "email");
    if (email !== undefined) {
      const existing = await findUserByEmail(deps.db, email);
      if (existing !== undefined) {
        throw new AppError("CONFLICT", "Account already exists for this email");
      }
    }
  }
}

export async function recordEmailSignUpConsent(
  db: PlatformDb,
  body: unknown,
  now: Date,
): Promise<void> {
  const email = stringProp(body, "email")?.trim().toLowerCase();
  if (email === undefined) {
    return;
  }
  const user = await findUserByEmail(db, email);
  if (user === undefined) {
    return;
  }
  await completeUserConsent(db, {
    userId: user.id,
    termsVersion:
      stringProp(body, "termsVersion") ?? defaults.legal.termsVersion,
    timezone: signUpTimezone(body),
    now,
  });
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

const SECURITY_NOTICE_KIND_BY_PATH = new Map<
  string,
  "password-changed" | "two-factor-changed"
>([
  [`${AUTH_PREFIX}/change-password`, "password-changed"],
  [`${AUTH_PREFIX}/two-factor/verify-totp`, "two-factor-changed"],
  [`${AUTH_PREFIX}/two-factor/disable`, "two-factor-changed"],
]);

/** Emits D198 security-notice emails after password or 2FA mutations succeed. */
export async function emitPostAuthSecurityNotices(input: {
  readonly path: string;
  readonly env: ResendEnv;
  readonly resolveUser: () => Promise<
    | { readonly email: string; readonly twoFactorEnabled?: boolean | null }
    | undefined
  >;
  readonly logger?: { warn(v: unknown): void };
}): Promise<void> {
  const kind = SECURITY_NOTICE_KIND_BY_PATH.get(input.path);
  if (kind === undefined) {
    return;
  }
  const user = await input.resolveUser();
  if (user === undefined) {
    return;
  }
  if (
    input.path === `${AUTH_PREFIX}/two-factor/verify-totp` &&
    user.twoFactorEnabled !== true
  ) {
    return;
  }
  await sendSecurityNotice(input.env, user.email, kind, input.logger);
}
