import { contract } from "@saas/api-contract";
import { assertValidPassword, assertValidTimezone } from "@saas/auth";
import { limits } from "@saas/config/limits";
import {
  createDataExportWithThrottle,
  getLatestDataExport,
  reactivateAccount,
  requestAccountDeletion,
  unlinkUserProvider,
  updateUserEmail,
  updateUserProfile,
} from "@saas/db";
import { AppError } from "@saas/errors";
import { implement } from "@orpc/server";

import { sendSecurityNotice } from "../auth/hooks";
import {
  requireActiveSession,
  toSessionView,
  type RpcContext,
  type RpcDeps,
} from "./context";

const base = implement(contract).$context<RpcContext>();

function buildProfileHandlers(deps: RpcDeps) {
  return {
    updateProfile: base.account.updateProfile.handler(
      async ({ input, context }) => {
        const ctx = await requireActiveSession(deps, context);
        const timezone = assertValidTimezone(input.timezone);
        const updated = await updateUserProfile(ctx.db, {
          userId: ctx.state.id,
          name: input.name,
          timezone,
          now: ctx.now,
        });
        if (updated === undefined) {
          throw new AppError("NOT_FOUND", "User not found");
        }
        return toSessionView(updated, ctx.live, ctx.now);
      },
    ),

    changeEmail: base.account.changeEmail.handler(
      async ({ input, context }) => {
        const ctx = await requireActiveSession(deps, context, {
          requireFresh: true,
        });
        const result = await updateUserEmail(ctx.db, {
          userId: ctx.state.id,
          newEmail: input.newEmail,
          now: ctx.now,
        });
        if (!result.ok) {
          throw new AppError(
            result.reason === "conflict" ? "CONFLICT" : "NOT_FOUND",
            "Unable to update email",
          );
        }
        if (result.previousEmail !== result.session.email) {
          await sendSecurityNotice(
            deps.env ?? {},
            result.previousEmail,
            "email-changed",
            deps.logger,
          );
        }
        return toSessionView(result.session, ctx.live, ctx.now);
      },
    ),
  };
}

function buildCredentialHandlers(deps: RpcDeps) {
  return {
    unlinkGoogle: base.account.unlinkGoogle.handler(async ({ context }) => {
      const ctx = await requireActiveSession(deps, context, {
        requireFresh: true,
      });
      const result = await unlinkUserProvider(ctx.db, {
        userId: ctx.state.id,
        providerId: "google",
      });
      if (!result.ok) {
        throw new AppError(
          result.reason === "no-password" ? "FORBIDDEN" : "NOT_FOUND",
          "Set a password before unlinking Google",
        );
      }
      return { unlinked: true };
    }),

    setPassword: base.account.setPassword.handler(
      async ({ input, context }) => {
        const ctx = await requireActiveSession(deps, context, {
          requireFresh: true,
        });
        if (ctx.state.hasPassword) {
          throw new AppError("CONFLICT", "Password already set");
        }
        assertValidPassword(input.newPassword);
        await ctx.auth.api.setPassword({
          headers: ctx.headers,
          body: { newPassword: input.newPassword },
        });
        await sendSecurityNotice(
          deps.env ?? {},
          ctx.state.email,
          "password-changed",
          deps.logger,
        );
        return { set: true };
      },
    ),
  };
}

function buildExportHandlers(deps: RpcDeps) {
  return {
    requestExport: base.account.requestExport.handler(async ({ context }) => {
      const ctx = await requireActiveSession(deps, context, {
        requireFresh: true,
      });
      if (
        deps.exportStorage === undefined ||
        !deps.exportStorage.isConfigured()
      ) {
        throw new AppError(
          "UPSTREAM_UNAVAILABLE",
          "Export storage unconfigured",
        );
      }
      const result = await createDataExportWithThrottle(ctx.db, {
        userId: ctx.state.id,
        throttleHours: limits.auth.exportThrottleHours,
        now: ctx.now,
      });
      if (!result.ok) {
        throw new AppError(
          "RATE_LIMITED",
          `One data export allowed per ${String(limits.auth.exportThrottleHours)} hours`,
        );
      }
      await deps.exportQueue?.enqueue(result.exportRow.id, ctx.state.id);
      return {
        id: result.exportRow.id,
        status: result.exportRow.status,
        requestedAt: result.exportRow.requestedAt.toISOString(),
        completedAt: result.exportRow.completedAt?.toISOString() ?? null,
        expiresAt: result.exportRow.expiresAt?.toISOString() ?? null,
      };
    }),

    getExportStatus: base.account.getExportStatus.handler(
      async ({ context }) => {
        const ctx = await requireActiveSession(deps, context);
        const row = await getLatestDataExport(ctx.db, ctx.state.id);
        if (row === undefined) {
          return null;
        }
        return {
          id: row.id,
          status: row.status,
          requestedAt: row.requestedAt.toISOString(),
          completedAt: row.completedAt?.toISOString() ?? null,
          expiresAt: row.expiresAt?.toISOString() ?? null,
        };
      },
    ),
  };
}

function buildDeletionHandlers(deps: RpcDeps) {
  return {
    requestDeletion: base.account.requestDeletion.handler(
      async ({ context }) => {
        const ctx = await requireActiveSession(deps, context, {
          requireFresh: true,
        });
        const result = await requestAccountDeletion(ctx.db, {
          userId: ctx.state.id,
          graceDays: limits.deletionGraceDays,
          now: ctx.now,
        });
        for (const slug of result.unpublishedSlugs) {
          await deps.cachePurger?.purgeSlug(slug);
        }
        await deps.cancelBilling?.(ctx.state.id);
        return {
          deletionScheduledFor: result.deletionScheduledFor.toISOString(),
        };
      },
    ),

    reactivate: base.account.reactivate.handler(async ({ context }) => {
      const ctx = await requireActiveSession(deps, context, {
        allowPendingDeletion: true,
      });
      const updated = await reactivateAccount(ctx.db, {
        userId: ctx.state.id,
        now: ctx.now,
      });
      if (updated === undefined) {
        throw new AppError("CONFLICT", "Account cannot be reactivated");
      }
      return toSessionView(updated, ctx.live, ctx.now);
    }),
  };
}

export function buildAccountHandlers(deps: RpcDeps) {
  return {
    ...buildProfileHandlers(deps),
    ...buildCredentialHandlers(deps),
    ...buildExportHandlers(deps),
    ...buildDeletionHandlers(deps),
  };
}
