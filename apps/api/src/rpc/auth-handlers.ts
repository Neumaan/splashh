import { contract } from "@saas/api-contract";
import { assertValidTimezone } from "@saas/auth";
import { defaults } from "@saas/config/defaults";
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import {
  completeUserConsent,
  createReauthChallenge,
  deleteIncompleteConsentUser,
  touchSessionVerifiedAt,
  verifyAndConsumeReauthChallenge,
} from "@saas/db";
import { AppError } from "@saas/errors";
import { hashOtpCode, newNumericOtp } from "@saas/security";
import { implement } from "@orpc/server";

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

function verifyEnrolledFactor(
  _ctx: Awaited<ReturnType<typeof requireActiveSession>>,
  _code: string,
): Promise<boolean> {
  // Clerk manages TOTP and backup codes inside its hosted UserProfile UI.
  return Promise.resolve(false);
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
        const timezone = assertValidTimezone(input.timezone);
        const updated = await completeUserConsent(ctx.db, {
          userId: ctx.state.id,
          termsVersion: input.termsVersion,
          timezone,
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
      if (
        ctx.state.termsAcceptedAt !== null ||
        ctx.state.ageConfirmedAt !== null
      ) {
        throw new AppError("CONFLICT", "Consent already completed");
      }
      // Delete in Clerk before deleting the DB row so a Clerk API failure
      // cannot leave an orphaned Clerk identity that re-provisions on retry.
      await ctx.auth.deleteUser(ctx.clerkUserId);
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
      const rows = await ctx.auth.listSessions(ctx.clerkUserId);
      return {
        sessions: rows.map((row) => ({
          id: row.id,
          userAgent: null,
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
        const revoked = await ctx.auth.revokeSession(
          ctx.clerkUserId,
          input.sessionId,
        );
        return { revoked };
      },
    ),
    revokeOtherSessions: base.auth.revokeOtherSessions.handler(
      async ({ context }) => {
        const ctx = await requireActiveSession(deps, context);
        const rows = await ctx.auth.listSessions(ctx.clerkUserId);
        const others = rows.filter((row) => row.id !== ctx.live.id);
        for (const row of others) {
          await ctx.auth.revokeSession(ctx.clerkUserId, row.id);
        }
        return { revokedCount: others.length };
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

function buildDisableTwoFactorHandler(deps: RpcDeps) {
  return base.auth.disableTwoFactor.handler(async ({ context }) => {
    await requireActiveSession(deps, context, {
      requireFresh: true,
    });
    throw new AppError(
      "VALIDATION_FAILED",
      "Manage two-factor authentication in your Clerk profile",
    );
  });
}

function buildRegenerateBackupCodesHandler(deps: RpcDeps) {
  return base.auth.regenerateBackupCodes.handler(async ({ context }) => {
    await requireActiveSession(deps, context, {
      requireFresh: true,
    });
    throw new AppError(
      "VALIDATION_FAILED",
      "Manage backup codes in your Clerk profile",
    );
  });
}

function buildTwoFactorHandlers(deps: RpcDeps) {
  return {
    disableTwoFactor: buildDisableTwoFactorHandler(deps),
    regenerateBackupCodes: buildRegenerateBackupCodesHandler(deps),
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
