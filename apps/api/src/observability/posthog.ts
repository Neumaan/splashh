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
    shutdown: () => Promise.resolve(),
  };
}

function activeTracker(client: PosthogClientPort): AnalyticsTracker {
  return {
    trackAccountCreated(userId, method) {
      client.capture({
        distinctId: userId,
        event: "account_created",
        properties: { method },
      });
    },
    trackOnboardingStepCompleted(userId, step, skipped) {
      client.capture({
        distinctId: userId,
        event: "onboarding_step_completed",
        properties: { step, skipped },
      });
    },
    trackPageCreated(userId, pageId) {
      client.capture({
        distinctId: userId,
        event: "page_created",
        properties: { pageId },
      });
    },
    trackPageDuplicated(userId, pageId, sourcePageId) {
      client.capture({
        distinctId: userId,
        event: "page_duplicated",
        properties: { pageId, sourcePageId },
      });
    },
    trackPageRenamed(userId, pageId) {
      client.capture({
        distinctId: userId,
        event: "page_renamed",
        properties: { pageId },
      });
    },
    trackPageDeleted(userId, pageId) {
      client.capture({
        distinctId: userId,
        event: "page_deleted",
        properties: { pageId },
      });
    },
    trackPageDraftSaved(userId, pageId) {
      client.capture({
        distinctId: userId,
        event: "page_draft_saved",
        properties: { pageId },
      });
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
