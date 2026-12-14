// @vitest-environment jsdom
/**
 * Behaviours under test — XState onboarding machine and UI resume/skip (ACC-03, D199):
 *
 * - Hydrating at `theme` resumes directly on the theme step without forcing
 *   slug re-entry.
 * - Skipping `theme` transitions to `links`, and skipping `links` transitions to
 *   `publish`.
 */
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { createActor } from "xstate";

import { onboardingMachine } from "../src/lib/onboarding-machine";

describe("onboardingMachine (XState)", () => {
  it("hydrates to saved server step and skips optional steps cleanly", () => {
    const actor = createActor(onboardingMachine).start();
    actor.send({ type: "HYDRATE", step: "theme" });
    expect(actor.getSnapshot().context.step).toBe("theme");
    expect(actor.getSnapshot().value).toBe("theme");

    actor.send({ type: "SKIP", next: "links" });
    expect(actor.getSnapshot().context.step).toBe("links");
    expect(actor.getSnapshot().value).toBe("links");

    actor.send({ type: "SKIP", next: "publish" });
    expect(actor.getSnapshot().context.step).toBe("publish");
    expect(actor.getSnapshot().value).toBe("publish");

    actor.send({ type: "ADVANCE", next: "completed" });
    expect(actor.getSnapshot().status).toBe("done");
  });

  it("claims slug and advances from slug to theme", () => {
    const actor = createActor(onboardingMachine).start();
    actor.send({ type: "CLAIM_SLUG", slug: "asha-studio" });
    expect(actor.getSnapshot().context.claimedSlug).toBe("asha-studio");
    expect(actor.getSnapshot().context.step).toBe("theme");
  });
});
