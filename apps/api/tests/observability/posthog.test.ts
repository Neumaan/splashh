/**
 * Behaviours under test — server-side ID-only PostHog analytics (D135, D194, D240):
 *
 * - Is a strict no-op when `POSTHOG_API_KEY` is absent.
 * - Captures `account_created` and `onboarding_step_completed` using `userId`
 *   as `distinctId` and strips any unexpected PII properties.
 * - Captures the D240 page lifecycle events (`page_created`, `page_duplicated`,
 *   `page_renamed`, `page_deleted`, `page_draft_saved`) with ID-only
 *   properties.
 */
import { describe, expect, it, vi } from "vitest";

import { createPosthogTracker } from "../../src/observability/posthog";

const USER_ID = "user-1";
const PAGE_ID = "page-1";
const SOURCE_PAGE_ID = "page-2";
const ASSET_ID = "asset-1";

describe("createPosthogTracker", () => {
  it("no-ops cleanly when POSTHOG_API_KEY is absent", async () => {
    const capture = vi.fn();
    const tracker = createPosthogTracker({}, { capture, shutdown: vi.fn() });
    tracker.trackAccountCreated(USER_ID, "credential");
    tracker.trackOnboardingStepCompleted(USER_ID, "slug", false);
    tracker.trackPageCreated(USER_ID, PAGE_ID);
    tracker.trackPageDuplicated(USER_ID, PAGE_ID, SOURCE_PAGE_ID);
    tracker.trackPageRenamed(USER_ID, PAGE_ID);
    tracker.trackPageDeleted(USER_ID, PAGE_ID);
    tracker.trackPageDraftSaved(USER_ID, PAGE_ID);
    tracker.trackPagePublished(USER_ID, PAGE_ID);
    tracker.trackAssetUploaded(USER_ID, ASSET_ID, "image");
    tracker.trackAssetDeleted(USER_ID, ASSET_ID);
    tracker.trackLinkSafetyBlocked(USER_ID, PAGE_ID, "malware");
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
    tracker.trackAccountCreated(USER_ID, "google");
    tracker.trackOnboardingStepCompleted(USER_ID, "theme", true);
    tracker.trackPageCreated(USER_ID, PAGE_ID);
    tracker.trackPageDuplicated(USER_ID, PAGE_ID, SOURCE_PAGE_ID);
    tracker.trackPageRenamed(USER_ID, PAGE_ID);
    tracker.trackPageDeleted(USER_ID, PAGE_ID);
    tracker.trackPageDraftSaved(USER_ID, PAGE_ID);
    tracker.trackPagePublished(USER_ID, PAGE_ID);
    tracker.trackAssetUploaded(USER_ID, ASSET_ID, "image");
    tracker.trackAssetDeleted(USER_ID, ASSET_ID);
    tracker.trackLinkSafetyBlocked(USER_ID, PAGE_ID, "malware");
    await tracker.shutdown();

    expect(capture).toHaveBeenNthCalledWith(1, {
      distinctId: USER_ID,
      event: "account_created",
      properties: { method: "google" },
    });
    expect(capture).toHaveBeenNthCalledWith(2, {
      distinctId: USER_ID,
      event: "onboarding_step_completed",
      properties: { step: "theme", skipped: true },
    });
    expect(capture).toHaveBeenNthCalledWith(3, {
      distinctId: USER_ID,
      event: "page_created",
      properties: { pageId: PAGE_ID },
    });
    expect(capture).toHaveBeenNthCalledWith(4, {
      distinctId: USER_ID,
      event: "page_duplicated",
      properties: { pageId: PAGE_ID, sourcePageId: SOURCE_PAGE_ID },
    });
    expect(capture).toHaveBeenNthCalledWith(5, {
      distinctId: USER_ID,
      event: "page_renamed",
      properties: { pageId: PAGE_ID },
    });
    expect(capture).toHaveBeenNthCalledWith(6, {
      distinctId: USER_ID,
      event: "page_deleted",
      properties: { pageId: PAGE_ID },
    });
    expect(capture).toHaveBeenNthCalledWith(7, {
      distinctId: USER_ID,
      event: "page_draft_saved",
      properties: { pageId: PAGE_ID },
    });
    expect(capture).toHaveBeenNthCalledWith(8, {
      distinctId: USER_ID,
      event: "page_published",
      properties: { pageId: PAGE_ID },
    });
    expect(capture).toHaveBeenNthCalledWith(9, {
      distinctId: USER_ID,
      event: "asset_uploaded",
      properties: { assetId: ASSET_ID, category: "image" },
    });
    expect(capture).toHaveBeenNthCalledWith(10, {
      distinctId: USER_ID,
      event: "asset_deleted",
      properties: { assetId: ASSET_ID, category: "image" },
    });
    expect(capture).toHaveBeenNthCalledWith(11, {
      distinctId: USER_ID,
      event: "link_safety_blocked",
      properties: { pageId: PAGE_ID, reasonCode: "malware" },
    });
    expect(shutdown).toHaveBeenCalledTimes(1);
  });
});
