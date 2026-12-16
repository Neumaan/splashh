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
  shutdown(): Promise<void>;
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
    return {
      trackAccountCreated: () => undefined,
      trackOnboardingStepCompleted: () => undefined,
      shutdown: () => Promise.resolve(),
    };
  }

  const client: PosthogClientPort =
    injectedClient ??
    new PostHog(apiKey, { host: env.POSTHOG_HOST ?? site.endpoints.posthog });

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
    shutdown: () => client.shutdown(),
  };
}
