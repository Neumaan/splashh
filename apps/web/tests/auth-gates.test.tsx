// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviours under test — UI gate routing and form validation (D184, D200, D202a):
 *
 * - `nextGateRoute` routes pending-deletion users to `/reactivate`,
 *   unconsented users to `/consent`, and un-slugged users to `/onboarding`.
 * - `SignUpPage` refuses submission when the 18+ & Terms checkbox is unchecked.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import type { SessionView } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

expect.extend(jestDomMatchers);

import { nextGateRoute } from "../src/components/auth-guard";
import { WebI18nProvider } from "../src/lib/i18n";
import { ThemeProvider } from "../src/lib/theme";
import enCatalog from "../src/messages/en.json";
import { SignUpPage } from "../src/pages/sign-up";

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe(): void {
        return undefined;
      }
      unobserve(): void {
        return undefined;
      }
      disconnect(): void {
        return undefined;
      }
    };
  }
});

afterEach(() => {
  cleanup();
});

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
      nextGateRoute(
        buildSession({ consentRequired: true, onboardingStep: "slug" }),
      ),
    ).toBe(routes.app.consent());
    expect(nextGateRoute(buildSession({ onboardingStep: "slug" }))).toBe(
      routes.app.onboarding(),
    );
    expect(
      nextGateRoute(buildSession({ onboardingStep: "theme" })),
    ).toBeUndefined();
  });
});

describe("SignUpPage legal consent validation", () => {
  it("blocks Google sign-up until the 18+ and Terms checkbox is checked", async () => {
    const user = userEvent.setup();
    const client = new QueryClient();
    render(
      <WebI18nProvider>
        <QueryClientProvider client={client}>
          <ThemeProvider>
            <MemoryRouter>
              <SignUpPage />
            </MemoryRouter>
          </ThemeProvider>
        </QueryClientProvider>
      </WebI18nProvider>,
    );

    await user.click(
      screen.getByRole("button", { name: enCatalog.auth.googleSignUp }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Confirm you are 18+ and accept the Terms and Privacy Policy before continuing.",
    );
  });
});
