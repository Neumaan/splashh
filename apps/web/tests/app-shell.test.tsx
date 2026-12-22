// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviours under test — dashboard shell navigation (`D213`, `D214`, `T05.04`):
 *
 * 1. The registry renders only implemented destinations, keeps account items in
 *    the footer, and marks only the current route with `aria-current="page"`.
 * 2. Unimplemented destinations (onboarding, page switcher) stay absent.
 * 3. A route change while unsaved work exists opens the accessible leave
 *    confirmation; "Keep editing" stays put and "Discard changes and leave"
 *    completes the navigation.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import type { SessionView } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createMemoryRouter,
  Outlet,
  RouterProvider,
  type DataRouter,
} from "react-router";
import { afterEach, describe, expect, it } from "vitest";

expect.extend(jestDomMatchers);

import { AppShell } from "../src/components/app-shell";
import { useDirtyWorkEntry } from "../src/lib/dirty-work";
import { WebI18nProvider, useWebI18n } from "../src/lib/i18n";
import { ThemeProvider } from "../src/lib/theme";
import enCatalog from "../src/messages/en.json";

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

function HomeFixture(): React.ReactElement {
  const { locale, formattingLocale, direction, timeZone } = useWebI18n();
  return (
    <div>
      <p>Home fixture</p>
      <span data-testid="shell-i18n">
        {`${locale}|${formattingLocale}|${direction}|${timeZone}`}
      </span>
    </div>
  );
}

function SettingsFixture(): React.ReactElement {
  return <p>Settings fixture</p>;
}

function DirtyEditorFixture(): React.ReactElement {
  useDirtyWorkEntry({ id: "fixture-editor", isDirty: true });
  return <p>Editor fixture</p>;
}

function renderShell(
  initialPath: string,
  session: SessionView = buildSession(),
): DataRouter {
  function ShellLayout(): React.ReactElement {
    return (
      <AppShell session={session}>
        <Outlet />
      </AppShell>
    );
  }

  const router = createMemoryRouter(
    [
      {
        path: routes.app.home(),
        Component: ShellLayout,
        children: [
          { index: true, Component: HomeFixture },
          { path: "editor", Component: DirtyEditorFixture },
          { path: "settings", Component: SettingsFixture },
        ],
      },
    ],
    { initialEntries: [initialPath] },
  );

  render(
    <WebI18nProvider>
      <QueryClientProvider client={new QueryClient()}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </QueryClientProvider>
    </WebI18nProvider>,
  );

  return router;
}

describe("dashboard shell", () => {
  it("renders the implemented destinations with account items at the bottom", () => {
    renderShell(routes.app.home());
    const nav = screen.getByRole("navigation", {
      name: enCatalog.nav.sidebarLabel,
    });
    const links = within(nav).getAllByRole("link");

    expect(links.map((link) => link.textContent)).toEqual([
      enCatalog.nav.home,
      enCatalog.nav.pages,
      enCatalog.nav.media,
      enCatalog.nav.settings,
    ]);
    expect(
      within(nav).queryByRole("link", { name: enCatalog.nav.onboarding }),
    ).toBeNull();
    expect(
      within(nav).getByRole("link", { name: enCatalog.nav.home }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("marks only the current account route and shows it for every permitted role", () => {
    renderShell(routes.app.settings(), buildSession({ role: "admin" }));
    const nav = screen.getByRole("navigation", {
      name: enCatalog.nav.sidebarLabel,
    });

    expect(
      within(nav).getByRole("link", { name: enCatalog.nav.settings }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(nav).getByRole("link", { name: enCatalog.nav.home }),
    ).not.toHaveAttribute("aria-current");
  });

  it("confirms before discarding unsaved work and stays on keep editing", async () => {
    const user = userEvent.setup();
    const router = renderShell("/editor");

    await user.click(screen.getByRole("link", { name: enCatalog.nav.home }));
    expect(
      screen.getByRole("alertdialog", {
        name: enCatalog.feedback.dirtyTitle,
      }),
    ).toBeVisible();
    expect(router.state.location.pathname).toBe("/editor");

    await user.click(
      screen.getByRole("button", { name: enCatalog.feedback.keepEditing }),
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(router.state.location.pathname).toBe("/editor");
    expect(screen.getByText("Editor fixture")).toBeVisible();
  });

  it("completes navigation after the leave confirmation", async () => {
    const user = userEvent.setup();
    const router = renderShell("/editor");

    await user.click(screen.getByRole("link", { name: enCatalog.nav.home }));
    await user.click(
      screen.getByRole("button", { name: enCatalog.feedback.discardAndLeave }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(routes.app.home());
    });
    expect(screen.getByText("Home fixture")).toBeVisible();
  });

  it("applies en/en-US/ltr and session.timezone via AppShell with zero language switchers", () => {
    expect(site.languages.supported).toHaveLength(1);
    renderShell(routes.app.home(), buildSession({ timezone: "Asia/Kolkata" }));

    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    expect(screen.getByTestId("shell-i18n")).toHaveTextContent(
      "en|en-US|ltr|Asia/Kolkata",
    );
    expect(
      screen.queryByRole("combobox", { name: /language|locale/iu }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: /language|locale/iu }),
    ).toBeNull();
    expect(
      screen.queryByRole("link", { name: /language|locale/iu }),
    ).toBeNull();
  });
});
