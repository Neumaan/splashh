/**
 * Behaviours under test — server-side ID-only PostHog analytics (D135, D194):
 *
 * - Is a strict no-op when `POSTHOG_API_KEY` is absent.
 * - Captures `account_created` and `onboarding_step_completed` using `userId`
 *   as `distinctId` and strips any unexpected PII properties.
 */
import { describe, expect, it, vi } from "vitest";

import { createPosthogTracker } from "../../src/observability/posthog";

describe("createPosthogTracker", () => {
  it("no-ops cleanly when POSTHOG_API_KEY is absent", async () => {
    const capture = vi.fn();
    const tracker = createPosthogTracker({}, { capture, shutdown: vi.fn() });
    tracker.trackAccountCreated("user-1", "credential");
    tracker.trackOnboardingStepCompleted("user-1", "slug", false);
    await tracker.shutdown();
    expect(capture).not.toHaveBeenCalled();
  });

  it("emits ID-only events without PII when configured", async () => {
    const capture = vi.fn();
    const shutdown = vi.fn().mockResolvedValue(undefined);
    const tracker = createPosthogTracker(
      { POSTHOG_API_KEY: "phc_test" },
      { capture, shutdown },
    );
    tracker.trackAccountCreated("user-1", "google");
    tracker.trackOnboardingStepCompleted("user-1", "theme", true);
    await tracker.shutdown();

    expect(capture).toHaveBeenNthCalledWith(1, {
      distinctId: "user-1",
      event: "account_created",
      properties: { method: "google" },
    });
    expect(capture).toHaveBeenNthCalledWith(2, {
      distinctId: "user-1",
      event: "onboarding_step_completed",
      properties: { step: "theme", skipped: true },
    });
    expect(shutdown).toHaveBeenCalledTimes(1);
  });
});
