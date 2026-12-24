import { contract } from "@saas/api-contract";
import { assertValidPassword, assertValidTimezone } from "@saas/auth";
import { limits } from "@saas/config/limits";
import {
  createDataExportWithThrottle,
  getLatestDataExport,
  reactivateAccount,
  requestAccountDeletion,
  updateUserProfile,
} from "@saas/db";
import { AppError } from "@saas/errors";
import { implement } from "@orpc/server";

import {
  purgeLostLiveMediaReferences,
  warnIncompletePurge,
} from "../media/access";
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

    changeEmail: base.account.changeEmail.handler(async ({ context }) => {
      await requireActiveSession(deps, context, {
        requireFresh: true,
      });
      throw new AppError(
        "VALIDATION_FAILED",
        "Manage your email address in your Clerk profile",
      );
    }),
  };
}

function buildCredentialHandlers(deps: RpcDeps) {
  return {
    unlinkGoogle: base.account.unlinkGoogle.handler(async ({ context }) => {
      await requireActiveSession(deps, context, {
        requireFresh: true,
      });
      throw new AppError(
        "VALIDATION_FAILED",
        "Manage connected accounts in your Clerk profile",
      );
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
        throw new AppError(
          "VALIDATION_FAILED",
          "Manage your password in your Clerk profile",
        );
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
        const releasedPurge = await purgeLostLiveMediaReferences(ctx.db, {
          userId: ctx.state.id,
          assetIds: result.unpublishedMediaAssetIds,
          pageSlugs: result.unpublishedSlugs,
          cachePurger: deps.cachePurger,
        });
        const releasedLiveState =
          result.unpublishedSlugs.length > 0 ||
          result.unpublishedMediaAssetIds.length > 0;
        if (releasedLiveState) {
          warnIncompletePurge(deps.logger, {
            event: "account.deletion_purge_incomplete",
            purge: releasedPurge.purge,
          });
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
