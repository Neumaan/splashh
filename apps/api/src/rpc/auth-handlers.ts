import { contract } from "@saas/api-contract";
import { assertValidTimezone } from "@saas/auth";
import { defaults } from "@saas/config/defaults";
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import {
  completeUserConsent,
  createReauthChallenge,
  deleteIncompleteConsentUser,
  disableUserTwoFactor,
  listUserSessions,
  revokeOtherUserSessions,
  revokeUserSession,
  touchSessionVerifiedAt,
  verifyAndConsumeReauthChallenge,
} from "@saas/db";
import { AppError } from "@saas/errors";
import { hashOtpCode, newNumericOtp } from "@saas/security";
import { implement } from "@orpc/server";

import { sendSecurityNotice } from "../auth/hooks";
import { sendPlainEmail } from "../email/resend-rest";
import {
  requireActiveSession,
  resolveOptionalSession,
  toSessionView,
  type RpcContext,
  type RpcDeps,
} from "./context";

const MS_PER_MINUTE = 60_000;

const base = implement(contract).$context<RpcContext>();

async function verifyEnrolledFactor(
  ctx: Awaited<ReturnType<typeof requireActiveSession>>,
  code: string,
): Promise<boolean> {
  try {
    await ctx.auth.api.verifyTOTP({
      headers: ctx.headers,
      body: { code, trustDevice: false },
    });
    return true;
  } catch {
    try {
      await ctx.auth.api.verifyBackupCode({
        headers: ctx.headers,
        body: { code, disableSession: true },
      });
      return true;
    } catch {
      return false;
    }
  }
}

function buildConsentHandlers(deps: RpcDeps) {
  return {
    session: base.auth.session.handler(async ({ context }) => {
      const resolved = await resolveOptionalSession(deps, context);
      return resolved === undefined
        ? null
        : toSessionView(resolved.state, resolved.live, resolved.now);
    }),
    completeConsent: base.auth.completeConsent.handler(
      async ({ input, context }) => {
        const ctx = await requireActiveSession(deps, context);
        if (input.termsVersion !== defaults.legal.termsVersion) {
          throw new AppError("VALIDATION_FAILED", "Outdated terms version");
        }
        assertValidTimezone(input.timezone);
        const updated = await completeUserConsent(ctx.db, {
          userId: ctx.state.id,
          termsVersion: input.termsVersion,
          timezone: input.timezone,
          now: ctx.now,
        });
        if (updated === undefined) {
          throw new AppError("NOT_FOUND", "User not found");
        }
        deps.analytics?.trackOnboardingStepCompleted(
          ctx.state.id,
          "account",
          false,
        );
        return toSessionView(updated, ctx.live, ctx.now);
      },
    ),
    declineConsent: base.auth.declineConsent.handler(async ({ context }) => {
      const ctx = await requireActiveSession(deps, context);
      const out = await ctx.auth.api.signOut({
        headers: ctx.headers,
        asResponse: true,
      });
      context.onResponseHeaders?.(out.headers);
      const declined = await deleteIncompleteConsentUser(ctx.db, ctx.state.id);
      if (!declined) {
        throw new AppError("CONFLICT", "Consent already completed");
      }
      return { declined: true };
    }),
  };
}

function buildDeviceSessionHandlers(deps: RpcDeps) {
  return {
    listSessions: base.auth.listSessions.handler(async ({ context }) => {
      const ctx = await requireActiveSession(deps, context);
      const rows = await listUserSessions(ctx.db, ctx.state.id);
      return {
        sessions: rows.map((row) => ({
          id: row.id,
          userAgent: row.userAgent,
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString(),
          expiresAt: row.expiresAt.toISOString(),
          current: row.id === ctx.live.id,
        })),
      };
    }),
    revokeSession: base.auth.revokeSession.handler(
      async ({ input, context }) => {
        const ctx = await requireActiveSession(deps, context);
        const revoked = await revokeUserSession(
          ctx.db,
          input.sessionId,
          ctx.state.id,
        );
        return { revoked };
      },
    ),
    revokeOtherSessions: base.auth.revokeOtherSessions.handler(
      async ({ context }) => {
        const ctx = await requireActiveSession(deps, context);
        const revokedCount = await revokeOtherUserSessions(
          ctx.db,
          ctx.live.id,
          ctx.state.id,
        );
        return { revokedCount };
      },
    ),
  };
}

function buildFreshnessHandlers(deps: RpcDeps) {
  return {
    requestFreshnessChallenge: base.auth.requestFreshnessChallenge.handler(
      async ({ context }) => {
        const ctx = await requireActiveSession(deps, context);
        const salt = deps.env?.RATE_LIMIT_SALT ?? "";
        const code = newNumericOtp(limits.auth.reauthOtpDigits);
        const expiresAt = new Date(
          ctx.now.getTime() + limits.auth.reauthOtpTtlMinutes * MS_PER_MINUTE,
        );
        await createReauthChallenge(ctx.db, {
          userId: ctx.state.id,
          codeHash: hashOtpCode(code, salt),
          expiresAt,
          now: ctx.now,
        });
        const sent = await sendPlainEmail(
          {
            to: ctx.state.email,
            subject: `${site.name} verification code`,
            text: `Your ${site.name} verification code is ${code}. It expires in ${String(limits.auth.reauthOtpTtlMinutes)} minutes.`,
          },
          deps.env ?? {},
          deps.logger,
        );
        return { sent, expiresAt: expiresAt.toISOString() };
      },
    ),
    verifyFreshnessChallenge: base.auth.verifyFreshnessChallenge.handler(
      async ({ input, context }) => {
        const ctx = await requireActiveSession(deps, context);
        const salt = deps.env?.RATE_LIMIT_SALT ?? "";
        const status = await verifyAndConsumeReauthChallenge(ctx.db, {
          userId: ctx.state.id,
          codeHash: hashOtpCode(input.code, salt),
          maxAttempts: limits.auth.reauthOtpMaxAttempts,
          now: ctx.now,
        });
        const verified =
          status === "verified" ||
          (ctx.state.twoFactorEnabled &&
            (await verifyEnrolledFactor(ctx, input.code)));
        if (!verified) {
          throw new AppError("UNAUTHENTICATED", "Invalid verification code");
        }
        await touchSessionVerifiedAt(
          ctx.db,
          ctx.live.id,
          ctx.state.id,
          ctx.now,
        );
        const freshUntil = new Date(
          ctx.now.getTime() + limits.auth.recentAuthMinutes * MS_PER_MINUTE,
        );
        return { freshUntil: freshUntil.toISOString() };
      },
    ),
  };
}

function buildTwoFactorHandlers(deps: RpcDeps) {
  return {
    disableTwoFactor: base.auth.disableTwoFactor.handler(
      async ({ input, context }) => {
        const ctx = await requireActiveSession(deps, context, {
          requireFresh: true,
        });
        if (ctx.state.role === "admin") {
          throw new AppError(
            "FORBIDDEN",
            "Two-factor authentication is mandatory for admins",
          );
        }
        if (!ctx.state.twoFactorEnabled) {
          throw new AppError("CONFLICT", "Two-factor is not enabled");
        }
        if (!(await verifyEnrolledFactor(ctx, input.code))) {
          throw new AppError("FORBIDDEN", "Invalid two-factor code");
        }
        await disableUserTwoFactor(ctx.db, ctx.state.id, ctx.now);
        await sendSecurityNotice(
          deps.env ?? {},
          ctx.state.email,
          "two-factor-changed",
          deps.logger,
        );
        return { disabled: true };
      },
    ),
    regenerateBackupCodes: base.auth.regenerateBackupCodes.handler(
      async ({ input, context }) => {
        const ctx = await requireActiveSession(deps, context, {
          requireFresh: true,
        });
        if (ctx.state.hasPassword) {
          if (input.password === undefined || input.password.length === 0) {
            throw new AppError(
              "VALIDATION_FAILED",
              "Current password required",
            );
          }
          const result = await ctx.auth.api.generateBackupCodes({
            headers: ctx.headers,
            body: { password: input.password },
          });
          return { backupCodes: result.backupCodes };
        }
        if (
          input.code === undefined ||
          !(await verifyEnrolledFactor(ctx, input.code))
        ) {
          throw new AppError("FORBIDDEN", "Invalid two-factor code");
        }
        const result = await ctx.auth.api.generateBackupCodes({
          headers: ctx.headers,
          body: {},
        });
        return { backupCodes: result.backupCodes };
      },
    ),
  };
}

export function buildAuthHandlers(deps: RpcDeps) {
  return {
    ...buildConsentHandlers(deps),
    ...buildDeviceSessionHandlers(deps),
    ...buildFreshnessHandlers(deps),
    ...buildTwoFactorHandlers(deps),
  };
}
