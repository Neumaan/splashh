// @vitest-environment jsdom
/**
 * Behaviours under test — UI gate routing and form validation (D184, D200, D202a):
 *
 * - `nextGateRoute` routes pending-deletion users to `/reactivate`,
 *   unconsented users to `/consent`, and un-slugged users to `/onboarding`.
 * - `SignUpPage` refuses submission when the 18+ & Terms checkbox is unchecked.
 */
import "@testing-library/jest-dom/vitest";
import type { SessionView } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import { nextGateRoute } from "../src/components/auth-guard";
import { messages } from "../src/messages/en";
import { SignUpPage } from "../src/pages/sign-up";

function buildSession(overrides: Partial<SessionView> = {}): SessionView {
  return {
    id: "01950000-0000-7000-8000-000000000001",
    email: "asha@example.com",
    name: "Asha",
    role: "creator",
    timezone: "UTC",
    twoFactorEnabled: false,
    hasPassword: true,
    linkedProviders: ["credential"],
    onboardingStep: "completed",
    onboardingCompletedAt: "2026-12-14T00:00:00.000Z",
    consentRequired: false,
    deletionScheduledFor: null,
    banned: false,
    banReason: null,
    freshUntil: null,
    ...overrides,
  };
}

describe("nextGateRoute", () => {
  it("prioritizes reactivation over consent and onboarding", () => {
    expect(nextGateRoute(null)).toBe(routes.app.signIn());
    expect(
      nextGateRoute(
        buildSession({
          deletionScheduledFor: "2026-12-28T00:00:00.000Z",
          consentRequired: true,
        }),
      ),
    ).toBe(routes.app.reactivate());
    expect(
      nextGateRoute(buildSession({ consentRequired: true, onboardingStep: "slug" })),
    ).toBe(routes.app.consent());
    expect(nextGateRoute(buildSession({ onboardingStep: "slug" }))).toBe(
      routes.app.onboarding(),
    );
    expect(nextGateRoute(buildSession({ onboardingStep: "theme" }))).toBeUndefined();
  });
});

describe("SignUpPage legal consent validation", () => {
  it("blocks Google sign-up until the 18+ and Terms checkbox is checked", async () => {
    const user = userEvent.setup();
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SignUpPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await user.click(
      screen.getByRole("button", { name: messages.auth.googleSignUp }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      messages.auth.termsRequiredError,
    );
  });
});
