// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — Dashboard Home M0 baseline (T05.07, D216, O-S5-06):
 *
 * 1. Incomplete onboarding creator sees welcome header, onboarding progress card
 *    with step checklist derived from `session.onboardingStep`, and a link to
 *    `routes.app.onboarding()`.
 * 2. Completed onboarding creator sees `onboardingStatusDone`, account summary
 *    (`timezone`, 2FA `StatusChip` Active/Off, `linkedProviders`), a link to
 *    `routes.app.settings()`, and an `EmptyState` for unbuilt page tools.
 * 3. No fabricated subscriber counts, page views, click rates, page status
 *    cards, activity feed items, or broken feature links appear.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import type { SessionView } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

expect.extend(jestDomMatchers);

import { AppShell } from "../src/components/app-shell";
import { WebI18nProvider } from "../src/lib/i18n";
import { ThemeProvider } from "../src/lib/theme";
import enCatalog from "../src/messages/en.json";
import { HomePage } from "../src/pages/home";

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
    onboardingCompletedAt: "2026-12-14T10:00:00.000Z",
    consentRequired: false,
    deletionScheduledFor: null,
    banned: false,
    banReason: null,
    freshUntil: null,
    ...overrides,
  };
}

function renderHome(session: SessionView): void {
  const client = new QueryClient();
  const router = createMemoryRouter(
    [
      {
        path: routes.app.home(),
        element: (
          <AppShell session={session}>
            <HomePage />
          </AppShell>
        ),
      },
      { path: routes.app.onboarding(), element: <p>Onboarding route</p> },
      { path: routes.app.settings(), element: <p>Settings route</p> },
    ],
    { initialEntries: [routes.app.home()] },
  );

  render(
    <WebI18nProvider>
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </QueryClientProvider>
    </WebI18nProvider>,
  );
}

function getCardByHeading(title: string): HTMLElement {
  return screen.getByRole("region", { name: title });
}

describe("HomePage M0 baseline", () => {
  it("shows onboarding progress, step checklist, and setup link when onboarding is incomplete", () => {
    renderHome(
      buildSession({
        email: "meera@example.com",
        onboardingStep: "theme",
        onboardingCompletedAt: null,
      }),
    );

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: `Welcome to ${site.name}`,
      }),
    ).toBeVisible();
    expect(screen.getByText("Signed in as meera@example.com")).toBeVisible();

    const onboardingCard = getCardByHeading(
      enCatalog.home.onboardingPromptTitle,
    );
    const progress = within(onboardingCard).getByRole("progressbar", {
      name: "2 of 5 steps completed",
    });
    expect(progress).toHaveAttribute("aria-valuenow", "2");
    expect(progress).toHaveAttribute("aria-valuemax", "5");
    expect(
      within(onboardingCard).getByText("2 of 5 steps completed"),
    ).toBeVisible();
    expect(
      within(onboardingCard).getByText(
        enCatalog.home.onboardingStatusInProgress,
      ),
    ).toBeVisible();

    const stepList = within(onboardingCard).getByRole("list", {
      name: enCatalog.onboarding.stepsLabel,
    });
    const rows = within(stepList).getAllByRole("listitem");
    expect(rows).toHaveLength(5);
    const expectedRows = [
      {
        label: enCatalog.onboarding.stepAccount,
        status: enCatalog.home.onboardingStepCompleted,
      },
      {
        label: enCatalog.onboarding.stepSlug,
        status: enCatalog.home.onboardingStepCompleted,
      },
      {
        label: enCatalog.onboarding.stepTheme,
        status: enCatalog.home.onboardingStepCurrent,
      },
      {
        label: enCatalog.onboarding.stepLinks,
        status: enCatalog.home.onboardingStepUpcoming,
      },
      {
        label: enCatalog.onboarding.stepPublish,
        status: enCatalog.home.onboardingStepUpcoming,
      },
    ];
    expectedRows.forEach((expected, index) => {
      const row = rows[index];
      if (row === undefined) {
        throw new Error(`Missing step row at index ${String(index)}`);
      }
      expect(within(row).getByText(expected.label)).toBeVisible();
      expect(within(row).getByText(expected.status)).toBeVisible();
    });

    const continueLink = within(onboardingCard).getByRole("link", {
      name: enCatalog.home.onboardingPromptAction,
    });
    expect(continueLink).toHaveAttribute("href", routes.app.onboarding());
    expect(screen.queryByText(enCatalog.home.onboardingDoneNotice)).toBeNull();
  });

  it("shows completed setup, account summary, empty page tools, and no fabricated metrics", () => {
    renderHome(
      buildSession({
        timezone: "America/New_York",
        twoFactorEnabled: true,
        linkedProviders: ["credential", "google"],
        onboardingStep: "completed",
        onboardingCompletedAt: "2026-12-14T10:00:00.000Z",
      }),
    );

    expect(screen.getByText(enCatalog.home.onboardingStatusDone)).toBeVisible();
    expect(screen.getByText("5 of 5 steps completed")).toBeVisible();
    expect(screen.getByText(enCatalog.home.onboardingDoneNotice)).toBeVisible();
    expect(
      screen.queryByRole("link", {
        name: enCatalog.home.onboardingPromptAction,
      }),
    ).toBeNull();

    const summaryCard = getCardByHeading(enCatalog.home.accountStatusCardTitle);
    expect(within(summaryCard).getByText("America/New_York")).toBeVisible();
    expect(
      within(summaryCard).getByText(enCatalog.home.accountTwoFactorOn),
    ).toBeVisible();
    expect(
      within(summaryCard).getByText(enCatalog.settings.passwordHeading),
    ).toBeVisible();
    expect(
      within(summaryCard).getByText(enCatalog.settings.googleHeading),
    ).toBeVisible();

    const securityLink = within(summaryCard).getByRole("link", {
      name: enCatalog.home.manageSecurityLink,
    });
    expect(securityLink).toHaveAttribute("href", routes.app.settings());

    expect(screen.getByText(enCatalog.home.emptyModulesTitle)).toBeVisible();
    expect(
      screen.getByText(enCatalog.home.emptyModulesDescription),
    ).toBeVisible();

    expect(screen.queryByText(/page views/iu)).toBeNull();
    expect(screen.queryByText(/link clicks/iu)).toBeNull();
    expect(screen.queryByText(/click rate/iu)).toBeNull();
    expect(screen.queryByText(/new subscribers/iu)).toBeNull();
    expect(screen.queryByText(/Your page is live/iu)).toBeNull();
    expect(screen.queryByText("TODAY")).toBeNull();
    expect(screen.queryByText("YESTERDAY")).toBeNull();
  });

  it("shows inactive 2FA chip and single provider when 2FA is off", () => {
    renderHome(
      buildSession({
        timezone: "UTC",
        twoFactorEnabled: false,
        linkedProviders: ["credential"],
      }),
    );

    const summaryCard = getCardByHeading(enCatalog.home.accountStatusCardTitle);
    expect(within(summaryCard).getByText("UTC")).toBeVisible();
    expect(
      within(summaryCard).getByText(enCatalog.home.accountTwoFactorOff),
    ).toBeVisible();
    expect(
      within(summaryCard).queryByText(enCatalog.home.accountTwoFactorOn),
    ).toBeNull();
    expect(
      within(summaryCard).getByText(enCatalog.settings.passwordHeading),
    ).toBeVisible();
    expect(
      within(summaryCard).queryByText(enCatalog.settings.googleHeading),
    ).toBeNull();
  });
});
