import { contract } from "@saas/api-contract";
import { validateSlug } from "@saas/config/routes";
import {
  checkSlugStatus,
  claimInitialPageSlug,
  findUserSessionState,
  updateUserOnboardingStep,
} from "@saas/db";
import { AppError } from "@saas/errors";
import { implement } from "@orpc/server";

import { enforceRateLimit } from "../auth/hooks";
import {
  requireActiveSession,
  toSessionView,
  type RpcContext,
  type RpcDeps,
} from "./context";

const base = implement(contract).$context<RpcContext>();

function buildSlugHandlers(deps: RpcDeps) {
  return {
    checkAvailability: base.slug.checkAvailability.handler(
      async ({ input, context }) => {
        const ctx = await requireActiveSession(deps, context);
        if (
          deps.slugLimiter !== undefined &&
          deps.env?.RATE_LIMIT_SALT !== undefined
        ) {
          await enforceRateLimit({
            checker: deps.slugLimiter,
            route: "slug.check",
            identity: ctx.state.id,
            salt: deps.env.RATE_LIMIT_SALT,
            nowMs: deps.nowMs,
            onWarn: () =>
              deps.logger?.warn({
                event: "ratelimit.fail_open",
                route: "slug.check",
              }),
            message: "Too many slug checks",
          });
        }
        const slug = input.slug.trim().toLowerCase();
        const local = validateSlug(slug);
        if (!local.valid) {
          return { available: false, reason: local.reason };
        }
        const status = await checkSlugStatus(ctx.db, slug, ctx.now);
        return status === "available"
          ? { available: true }
          : { available: false, reason: status };
      },
    ),
  };
}

function buildClaimSlugHandler(deps: RpcDeps) {
  return base.onboarding.claimSlug.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    if (
      ctx.state.termsAcceptedAt === null ||
      ctx.state.ageConfirmedAt === null
    ) {
      throw new AppError("FORBIDDEN", "Legal consent required");
    }
    const slug = input.slug.trim().toLowerCase();
    const local = validateSlug(slug);
    if (!local.valid) {
      throw new AppError("VALIDATION_FAILED", `Invalid slug: ${local.reason}`);
    }
    const title = input.title.trim();
    if (title.length === 0) {
      throw new AppError("VALIDATION_FAILED", "Invalid page title");
    }
    const claimed = await claimInitialPageSlug(ctx.db, {
      userId: ctx.state.id,
      slug,
      title,
      now: ctx.now,
    });
    if (!claimed.ok) {
      throw new AppError("CONFLICT", `Slug unavailable: ${claimed.reason}`);
    }
    deps.analytics?.trackPageCreated(ctx.state.id, claimed.pageId);
    deps.analytics?.trackOnboardingStepCompleted(ctx.state.id, "slug", false);
    const refreshedState = await findUserSessionState(ctx.db, ctx.state.id);
    if (refreshedState === undefined) {
      throw new AppError("NOT_FOUND", "User not found");
    }
    return {
      pageId: claimed.pageId,
      slug: claimed.slug,
      session: toSessionView(refreshedState, ctx.live, ctx.now),
    };
  });
}

function buildStepHandlers(deps: RpcDeps) {
  return {
    advanceStep: base.onboarding.advanceStep.handler(
      async ({ input, context }) => {
        const ctx = await requireActiveSession(deps, context);
        const updated = await updateUserOnboardingStep(ctx.db, {
          userId: ctx.state.id,
          step: input.step,
          now: ctx.now,
        });
        if (updated === undefined) {
          throw new AppError("NOT_FOUND", "User not found");
        }
        deps.analytics?.trackOnboardingStepCompleted(
          ctx.state.id,
          input.step,
          false,
        );
        return toSessionView(updated, ctx.live, ctx.now);
      },
    ),
    skipStep: base.onboarding.skipStep.handler(async ({ input, context }) => {
      const ctx = await requireActiveSession(deps, context);
      const nextStep = input.step === "theme" ? "links" : "publish";
      const updated = await updateUserOnboardingStep(ctx.db, {
        userId: ctx.state.id,
        step: nextStep,
        now: ctx.now,
      });
      if (updated === undefined) {
        throw new AppError("NOT_FOUND", "User not found");
      }
      deps.analytics?.trackOnboardingStepCompleted(
        ctx.state.id,
        input.step,
        true,
      );
      return toSessionView(updated, ctx.live, ctx.now);
    }),
  };
}

export function buildSlugAndOnboardingHandlers(deps: RpcDeps) {
  return {
    slug: buildSlugHandlers(deps),
    onboarding: {
      claimSlug: buildClaimSlugHandler(deps),
      ...buildStepHandlers(deps),
    },
  };
}
