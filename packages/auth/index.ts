import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import {
  findLatestGoogleIdToken,
  findUserByEmail,
  findUserSessionState,
  touchSessionVerifiedAt,
  type PlatformDb,
} from "@saas/db";
import { authSchema } from "@saas/db/auth-schema";
import { AppError } from "@saas/errors";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, twoFactor } from "better-auth/plugins";

import {
  assertAutoLinkAllowed,
  assertPasswordSignUpEmailAvailable,
  extractGoogleAuthTime,
} from "./lib/guards";
import { assertValidPassword } from "./lib/password-policy";
import type { SecondaryStorage } from "./lib/rate-limit-storage";

export {
  assertAutoLinkAllowed,
  assertPasswordSignUpEmailAvailable,
  assertValidTimezone,
  extractGoogleAuthTime,
  isSessionFresh,
  requireFreshAuth,
  requireOwner,
  requireRole,
} from "./lib/guards";
export {
  assertValidPassword,
  validatePasswordPolicy,
  type PasswordPolicyResult,
  type PasswordRejectionReason,
} from "./lib/password-policy";
export {
  createSecondaryStorage,
  type SecondaryStorage,
  type SecondaryStorageClient,
} from "./lib/rate-limit-storage";

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 86_400;
const STALE_EPOCH = new Date(0);
const PLAINTEXT_PASSWORD_PATHS = new Set([
  "/sign-up/email",
  "/reset-password",
  "/change-password",
  "/set-password",
]);

export interface CreateAuthDeps {
  readonly db: PlatformDb;
  readonly secret: string;
  readonly baseURL: string;
  readonly trustedOrigins: readonly string[];
  readonly production: boolean;
  readonly secondaryStorage?: SecondaryStorage | undefined;
  readonly google?:
    { readonly clientId: string; readonly clientSecret: string } | undefined;
  readonly sendResetPassword?: (input: {
    readonly email: string;
    readonly url: string;
    readonly token: string;
  }) => Promise<void>;
  readonly onPasswordReset?: (email: string) => Promise<void>;
  readonly onAccountCreated?: (
    userId: string,
    method: "credential" | "google",
  ) => void;
}

function buildRateLimitOptions(deps: CreateAuthDeps) {
  return {
    enabled: true,
    storage:
      deps.secondaryStorage === undefined
        ? ("memory" as const)
        : ("secondary-storage" as const),
    window: SECONDS_PER_HOUR,
    max: limits.rate.auth.signUp.ip,
    customRules: {
      "/sign-up/email": {
        window: SECONDS_PER_HOUR,
        max: limits.rate.auth.signUp.ip,
      },
      "/sign-in/email": {
        window: limits.auth.signInWindowMinutes * SECONDS_PER_MINUTE,
        max: limits.rate.auth.signIn.ip,
      },
      "/request-password-reset": {
        window: SECONDS_PER_HOUR,
        max: limits.rate.auth.reset.ip,
      },
    },
  };
}

function buildDatabaseHooks(deps: CreateAuthDeps) {
  return {
    user: {
      create: {
        before: async (userData: { readonly email: string }) => {
          const existing = await findUserByEmail(deps.db, userData.email);
          assertPasswordSignUpEmailAvailable(existing);
          return { data: userData };
        },
        after: (created: {
          readonly id: string;
          readonly emailVerified: boolean;
        }) => {
          deps.onAccountCreated?.(
            created.id,
            created.emailVerified ? "google" : "credential",
          );
          return Promise.resolve();
        },
      },
    },
    account: {
      create: {
        before: async (acct: {
          readonly userId: string;
          readonly providerId: string;
        }) => {
          if (acct.providerId === "google") {
            const target = await findUserSessionState(deps.db, acct.userId);
            if (target !== undefined) {
              assertAutoLinkAllowed({ emailVerified: target.emailVerified });
            }
          }
          return { data: acct };
        },
      },
    },
    session: {
      create: {
        before: <T extends Record<string, unknown>>(sess: T) =>
          Promise.resolve({
            data: { ...sess, ipAddress: null },
          }),
      },
    },
  };
}

function buildPlugins() {
  return [
    admin({
      defaultRole: "creator",
      adminRoles: ["admin"],
      allowImpersonatingAdmins: false,
    }),
    twoFactor({
      issuer: site.name,
      allowPasswordless: true,
      totpOptions: {
        digits: limits.auth.totpDigits,
        period: limits.auth.totpPeriodSeconds,
      },
      backupCodeOptions: {
        amount: limits.auth.backupCodesCount,
        length: limits.auth.backupCodeLength,
      },
    }),
  ];
}

function buildEmailAndPasswordOptions(deps: CreateAuthDeps) {
  return {
    enabled: true,
    requireEmailVerification: false,
    minPasswordLength: limits.auth.passwordMinLength,
    maxPasswordLength: limits.auth.passwordMaxLength,
    resetPasswordTokenExpiresIn:
      limits.auth.resetTokenTtlMinutes * SECONDS_PER_MINUTE,
    revokeSessionsOnPasswordReset: true,
    async sendResetPassword(data: {
      readonly user: { readonly email: string };
      readonly url: string;
      readonly token: string;
    }) {
      await deps.sendResetPassword?.({
        email: data.user.email,
        url: data.url,
        token: data.token,
      });
    },
    async onPasswordReset(data: { readonly user: { readonly email: string } }) {
      await deps.onPasswordReset?.(data.user.email);
    },
  };
}

function buildSessionAndCookieOptions(deps: CreateAuthDeps) {
  return {
    session: {
      expiresIn: limits.auth.sessionDays * SECONDS_PER_DAY,
      updateAge: limits.auth.sessionRefreshHours * SECONDS_PER_HOUR,
      cookieCache: {
        enabled: true,
        maxAge: limits.auth.cookieCacheMinutes * SECONDS_PER_MINUTE,
      },
    },
    advanced: {
      database: { generateId: false as const },
      useSecureCookies: deps.production,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax" as const,
        secure: deps.production,
      },
    },
  };
}

function extractPasswordCandidate(body: unknown): string | undefined {
  if (body === null || typeof body !== "object") {
    return undefined;
  }
  const pw: unknown = Reflect.get(body, "password");
  if (typeof pw === "string") {
    return pw;
  }
  const next: unknown = Reflect.get(body, "newPassword");
  return typeof next === "string" ? next : undefined;
}

function buildHooks(deps: CreateAuthDeps) {
  return {
    before: createAuthMiddleware((ctx) => {
      if (!PLAINTEXT_PASSWORD_PATHS.has(ctx.path)) {
        return Promise.resolve();
      }
      const password = extractPasswordCandidate(ctx.body);
      if (password === undefined) {
        return Promise.resolve();
      }
      try {
        assertValidPassword(password);
      } catch (error) {
        const message =
          error instanceof AppError ? error.message : "Invalid password";
        throw new APIError("BAD_REQUEST", { message });
      }
      return Promise.resolve();
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (
        ctx.path !== "/callback/:id" &&
        !ctx.path.startsWith("/callback/google")
      ) {
        return;
      }
      const created = ctx.context.newSession;
      if (created === null || created === undefined) {
        return;
      }
      const idToken = await findLatestGoogleIdToken(deps.db, created.user.id);
      const authTime =
        idToken === null ? undefined : extractGoogleAuthTime(idToken);
      await touchSessionVerifiedAt(
        deps.db,
        created.session.id,
        created.user.id,
        authTime ?? STALE_EPOCH,
      );
    }),
  };
}

/**
 * Configures cookie-only Better Auth with Drizzle (`generateId: false`),
 * email+password (15-128 chars, local blocklist), optional Google OAuth with
 * pre-hijack protection, admin plugin (impersonation off) and TOTP 2FA.
 */
export function createAuth(deps: CreateAuthDeps) {
  const { session, advanced } = buildSessionAndCookieOptions(deps);
  return betterAuth({
    appName: site.name,
    secret: deps.secret,
    baseURL: deps.baseURL,
    basePath: "/api/auth",
    trustedOrigins: [...deps.trustedOrigins],
    database: drizzleAdapter(deps.db, { provider: "pg", schema: authSchema }),
    ...(deps.secondaryStorage === undefined
      ? {}
      : { secondaryStorage: deps.secondaryStorage }),
    emailAndPassword: buildEmailAndPasswordOptions(deps),
    socialProviders:
      deps.google === undefined
        ? {}
        : {
            google: {
              clientId: deps.google.clientId,
              clientSecret: deps.google.clientSecret,
            },
          },
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ["google"],
        requireLocalEmailVerified: true,
      },
    },
    session,
    rateLimit: buildRateLimitOptions(deps),
    advanced,
    databaseHooks: buildDatabaseHooks(deps),
    hooks: buildHooks(deps),
    plugins: buildPlugins(),
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;
