import type { SessionView } from "@saas/api-contract";
import {
  isSessionFresh,
  requireFreshAuth,
  type AuthInstance,
} from "@saas/auth";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import {
  findClerkSessionVerifiedAt,
  findUserByClerkId,
  findUserSessionState,
  upsertClerkUser,
  type LiveSessionInfo,
  type PlatformDb,
  type UserSessionState,
} from "@saas/db";
import { AppError } from "@saas/errors";
import type { LimiterCheck } from "@saas/security";

import type { CachePurgerPort } from "../cache/purge";
import type { DraftCache } from "../cache/drafts";
import type { AuthHookEnv } from "../auth/hooks";
import type { LinkPreviewGuardOptions } from "../links/service";
import type { LinkPreviewStore } from "../links/store";
import type { AnalyticsTracker } from "../observability/posthog";
import type { AssetReadinessResolver } from "../pages/asset-readiness";
import type {
  PublicationAlertPort,
  PublicationDestinationChecker,
  PublicationEntitlementPort,
  PublicationQueuePort,
  PublicationSchedulerPort,
  ShortLinkProvisioner,
} from "../publish/ports";
import type { LinkSafetyService } from "../safety/service";
import type { QrService } from "../qr/service";
import type { DraftBackupStorage } from "../storage/r2-drafts";
import type { ExportStorage } from "../storage/r2-exports";
import type { MediaStorage } from "../storage/r2-media";

const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const FRESH_WINDOW_MS =
  limits.auth.recentAuthMinutes * SECONDS_PER_MINUTE * MS_PER_SECOND;

export interface RpcContext {
  readonly headers: Record<string, string | string[] | undefined>;
  readonly url?: string | undefined;
  readonly method?: string | undefined;
  readonly requestId?: string | undefined;
  readonly onResponseHeaders?: ((headers: Headers) => void) | undefined;
}

export interface RpcDeps {
  readonly version: string;
  readonly commit: string;
  readonly db?: PlatformDb | undefined;
  readonly auth?: AuthInstance | undefined;
  readonly env?: AuthHookEnv | undefined;
  readonly nowMs: () => number;
  readonly exportStorage?: ExportStorage | undefined;
  readonly analytics?: AnalyticsTracker | undefined;
  readonly exportQueue?:
    | {
        enqueue(exportId: string, userId: string): Promise<void>;
      }
    | undefined;
  readonly cachePurger?: CachePurgerPort | undefined;
  readonly cancelBilling?: ((userId: string) => Promise<void>) | undefined;
  readonly slugLimiter?: LimiterCheck | undefined;
  readonly freshnessRequestLimiter?: LimiterCheck | undefined;
  readonly freshnessVerifyLimiter?: LimiterCheck | undefined;
  readonly draftBackupStorage?: DraftBackupStorage | undefined;
  readonly draftCache?: DraftCache | undefined;
  /** T06.11/T06.12 seam: referenced-asset readiness, absent until media ships. */
  readonly assetReadiness?: AssetReadinessResolver | undefined;
  readonly mediaStorage?: MediaStorage | undefined;
  /** T07.04 link preview cache/quota adapter and test transport seam. */
  readonly linkPreviewStore?: LinkPreviewStore | undefined;
  readonly linkPreviewGuard?: LinkPreviewGuardOptions | undefined;
  /** T07.02/T13.01 seam: active-subscription entitlement, absent until T13.01. */
  readonly publicationEntitlement?: PublicationEntitlementPort | undefined;
  /** T07.05 seam: exact-destination safety evidence, absent until T07.05. */
  readonly destinationSafety?: PublicationDestinationChecker | undefined;
  /** T07.05 link safety verification, draft checks, and appeal moderation. */
  readonly linkSafety?: LinkSafetyService | undefined;
  /** T07.03 seam: idempotent short-link provisioning, absent until T07.03. */
  readonly shortLinks?: ShortLinkProvisioner | undefined;
  /** T07.07 QR export service; defaults to the config-owned renderer/cache. */
  readonly qr?: QrService | undefined;
  /** Async share-image/sitemap queue wiring. */
  readonly publicationQueue?: PublicationQueuePort | undefined;
  /** Delayed Inngest follow-up that retries/advances publication work. */
  readonly publicationScheduler?: PublicationSchedulerPort | undefined;
  /** Final-failure alert path for side effects that never enqueued. */
  readonly publicationAlert?: PublicationAlertPort | undefined;
  readonly logger?:
    { info(v: unknown): void; warn(v: unknown): void } | undefined;
}

export function toWebHeaders(
  raw: Record<string, string | string[] | undefined>,
): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") {
      headers.set(key, value);
    } else if (Array.isArray(value)) {
      headers.set(key, value.join(", "));
    }
  }
  return headers;
}

export function toSessionView(
  state: UserSessionState,
  live: LiveSessionInfo,
  now: Date,
): SessionView {
  const fresh = isSessionFresh(live.lastVerifiedAt, now);
  return {
    id: state.id,
    email: state.email,
    name: state.name,
    role: state.role,
    timezone: state.timezone,
    twoFactorEnabled: state.twoFactorEnabled,
    hasPassword: state.hasPassword,
    linkedProviders: [...state.linkedProviders],
    onboardingStep: state.onboardingStep,
    onboardingCompletedAt: state.onboardingCompletedAt?.toISOString() ?? null,
    consentRequired:
      state.termsAcceptedAt === null || state.ageConfirmedAt === null,
    deletionScheduledFor: state.deletionScheduledFor?.toISOString() ?? null,
    banned: state.banned,
    banReason: state.banReason,
    freshUntil: fresh
      ? new Date(live.lastVerifiedAt.getTime() + FRESH_WINDOW_MS).toISOString()
      : null,
  };
}

export interface AuthenticatedSession {
  readonly db: PlatformDb;
  readonly auth: AuthInstance;
  readonly clerkUserId: string;
  readonly headers: Headers;
  readonly state: UserSessionState;
  readonly live: LiveSessionInfo;
  readonly now: Date;
}

const HOURS_PER_DAY = 24;
const MINUTES_PER_HOUR = 60;
const DEFAULT_SESSION_TTL_MS =
  limits.auth.sessionDays *
  HOURS_PER_DAY *
  MINUTES_PER_HOUR *
  SECONDS_PER_MINUTE *
  MS_PER_SECOND;

function toAuthRequest(headers: Headers, context: RpcContext): Request {
  const url = context.url ?? `${site.urls.api}${routes.api.rpc()}`;
  return new Request(url, {
    method: context.method ?? "POST",
    headers,
  });
}

async function resolveOrProvisionUserId(
  db: PlatformDb,
  auth: AuthInstance,
  clerkUserId: string,
  now: Date,
): Promise<string | undefined> {
  const existing = await findUserByClerkId(db, clerkUserId);
  if (existing !== undefined) {
    return existing.id;
  }
  const profile = await auth.getUserProfile(clerkUserId);
  if (profile === null) {
    return undefined;
  }
  return upsertClerkUser(db, {
    clerkUserId: profile.clerkUserId,
    email: profile.email,
    emailVerified: profile.emailVerified,
    name: profile.name,
    image: profile.image,
    twoFactorEnabled: profile.twoFactorEnabled,
    now,
  });
}

export async function resolveOptionalSession(
  deps: RpcDeps,
  context: RpcContext,
): Promise<AuthenticatedSession | undefined> {
  if (deps.db === undefined || deps.auth === undefined) {
    return undefined;
  }
  const headers = toWebHeaders(context.headers);
  const verified = await deps.auth.verifySession(
    toAuthRequest(headers, context),
  );
  if (verified === null) {
    return undefined;
  }
  const now = new Date(deps.nowMs());
  const userId = await resolveOrProvisionUserId(
    deps.db,
    deps.auth,
    verified.clerkUserId,
    now,
  );
  if (userId === undefined) {
    return undefined;
  }
  const state = await findUserSessionState(deps.db, userId);
  if (state === undefined) {
    return undefined;
  }
  if (state.banned) {
    throw new AppError("FORBIDDEN", state.banReason ?? "Account banned");
  }
  const dbVerifiedAt = await findClerkSessionVerifiedAt(
    deps.db,
    verified.sessionId,
    state.id,
  );
  const lastVerifiedAt =
    dbVerifiedAt !== undefined &&
    dbVerifiedAt.getTime() > verified.authTime.getTime()
      ? dbVerifiedAt
      : verified.authTime;
  const live: LiveSessionInfo = {
    id: verified.sessionId,
    userId: state.id,
    expiresAt:
      verified.expiresAt ?? new Date(now.getTime() + DEFAULT_SESSION_TTL_MS),
    lastVerifiedAt,
  };
  return {
    db: deps.db,
    auth: deps.auth,
    clerkUserId: verified.clerkUserId,
    headers,
    state,
    live,
    now,
  };
}

export async function requireActiveSession(
  deps: RpcDeps,
  context: RpcContext,
  options?: {
    readonly allowPendingDeletion?: boolean;
    readonly requireFresh?: boolean;
  },
): Promise<AuthenticatedSession> {
  const resolved = await resolveOptionalSession(deps, context);
  if (resolved === undefined) {
    throw new AppError("UNAUTHENTICATED", "Sign in required");
  }
  if (
    options?.allowPendingDeletion !== true &&
    resolved.state.deletionRequestedAt !== null
  ) {
    throw new AppError("FORBIDDEN", "Account scheduled for deletion");
  }
  if (options?.requireFresh === true) {
    requireFreshAuth(resolved.live.lastVerifiedAt, resolved.now);
  }
  return resolved;
}
