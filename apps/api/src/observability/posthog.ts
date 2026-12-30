import { site } from "@saas/config/site";
import { PostHog } from "posthog-node";

export interface PosthogEnv {
  readonly POSTHOG_API_KEY?: string | undefined;
  readonly POSTHOG_HOST?: string | undefined;
}

export interface PosthogClientPort {
  capture(event: {
    readonly distinctId: string;
    readonly event: string;
    readonly properties: Record<string, string | boolean>;
  }): void;
  shutdown(): Promise<void>;
}

export interface AnalyticsTracker {
  trackAccountCreated(userId: string, method: "credential" | "google"): void;
  trackOnboardingStepCompleted(
    userId: string,
    step: string,
    skipped: boolean,
  ): void;
  /** D240: page lifecycle events, ID-only properties, after success only. */
  trackPageCreated(userId: string, pageId: string): void;
  trackPageDuplicated(
    userId: string,
    pageId: string,
    sourcePageId: string,
  ): void;
  trackPageRenamed(userId: string, pageId: string): void;
  trackPageDeleted(userId: string, pageId: string): void;
  trackPageDraftSaved(userId: string, pageId: string): void;
  trackPagePublished(userId: string, pageId: string): void;
  /** D240: media events carry asset/category IDs only, after success. */
  trackAssetUploaded(
    userId: string,
    assetId: string,
    category: "image" | "avatar" | "font",
  ): void;
  trackAssetDeleted(userId: string, assetId: string): void;
  /** T07.05: ID-only event emitted per blocked destination without URLs/PII. */
  trackLinkSafetyBlocked(
    userId: string,
    pageId: string,
    reasonCode: string,
  ): void;
  shutdown(): Promise<void>;
}

function noOpTracker(): AnalyticsTracker {
  return {
    trackAccountCreated: () => undefined,
    trackOnboardingStepCompleted: () => undefined,
    trackPageCreated: () => undefined,
    trackPageDuplicated: () => undefined,
    trackPageRenamed: () => undefined,
    trackPageDeleted: () => undefined,
    trackPageDraftSaved: () => undefined,
    trackPagePublished: () => undefined,
    trackAssetUploaded: () => undefined,
    trackAssetDeleted: () => undefined,
    trackLinkSafetyBlocked: () => undefined,
    shutdown: () => Promise.resolve(),
  };
}

function emit(
  client: PosthogClientPort,
  userId: string,
  event: string,
  properties: Record<string, string | boolean>,
): void {
  client.capture({ distinctId: userId, event, properties });
}

function activeTracker(client: PosthogClientPort): AnalyticsTracker {
  return {
    trackAccountCreated(userId, method) {
      emit(client, userId, "account_created", { method });
    },
    trackOnboardingStepCompleted(userId, step, skipped) {
      emit(client, userId, "onboarding_step_completed", { step, skipped });
    },
    trackPageCreated(userId, pageId) {
      emit(client, userId, "page_created", { pageId });
    },
    trackPageDuplicated(userId, pageId, sourcePageId) {
      emit(client, userId, "page_duplicated", { pageId, sourcePageId });
    },
    trackPageRenamed(userId, pageId) {
      emit(client, userId, "page_renamed", { pageId });
    },
    trackPageDeleted(userId, pageId) {
      emit(client, userId, "page_deleted", { pageId });
    },
    trackAssetUploaded(userId, assetId) {
      emit(client, userId, "asset_uploaded", { assetId, category: "image" });
    },
    trackAssetDeleted(userId, assetId) {
      emit(client, userId, "asset_deleted", { assetId, category: "image" });
    },
    trackPageDraftSaved(userId, pageId) {
      emit(client, userId, "page_draft_saved", { pageId });
    },
    trackPagePublished(userId, pageId) {
      emit(client, userId, "page_published", { pageId });
    },
    trackLinkSafetyBlocked(userId, pageId, reasonCode) {
      emit(client, userId, "link_safety_blocked", { pageId, reasonCode });
    },
    shutdown: () => client.shutdown(),
  };
}

/**
 * Server-side, ID-only PostHog analytics (D135, D194). Never receives email,
 * name, or IP, and becomes a strict no-op when `POSTHOG_API_KEY` is absent.
 */
export function createPosthogTracker(
  env: PosthogEnv,
  injectedClient?: PosthogClientPort,
): AnalyticsTracker {
  const apiKey = env.POSTHOG_API_KEY;
  if (apiKey === undefined || apiKey.length === 0) {
    return noOpTracker();
  }

  const client: PosthogClientPort =
    injectedClient ??
    new PostHog(apiKey, { host: env.POSTHOG_HOST ?? site.endpoints.posthog });

  return activeTracker(client);
}
