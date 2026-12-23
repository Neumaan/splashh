// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviours under test — Auth screens migration onto `@saas/ui` + `@saas/i18n` (T05.05):
 *
 * 1. `AuthLayout` renders a centered notebook card on `bg-bg`, skip link to
 *    `#main-content`, configured product name (`Splashh`), `ThemeSelector`
 *    (`System`/`Light`/`Dark`), no language switcher (`D207`), and optional
 *    embedded-browser copy-link fallback (`D222`).
 * 2. `SignInPage` renders the shared auth shell around Clerk's hosted flow
 *    (or an offline fallback notice when the publishable key is unset).
 * 3. `SignUpPage` renders the shared auth shell around Clerk's hosted sign-up
 *    flow (or an offline fallback notice when the publishable key is unset).
 * 4. `ForgotPasswordPage` and `ResetPasswordPage` redirect to `/sign-in` so
 *    password resets stay on Clerk's hosted flow with no dead `/api/auth/*` calls.
 * 5. `ConsentPage` and `ReactivatePage` render inside their route gates and
 *    format the deletion-grace date in `en-US` using `session.timezone`.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import type { SessionView } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import { SESSION_QUERY_KEY } from "../src/components/auth-guard";
import { WebI18nProvider } from "../src/lib/i18n";
import { ThemeProvider } from "../src/lib/theme";
import enCatalog from "../src/messages/en.json";
import { ConsentPage } from "../src/pages/consent";
import { ForgotPasswordPage } from "../src/pages/forgot-password";
import { ReactivatePage } from "../src/pages/reactivate";
import { ResetPasswordPage } from "../src/pages/reset-password";
import { SignInPage } from "../src/pages/sign-in";
import { SignUpPage } from "../src/pages/sign-up";

const originalClipboard = navigator.clipboard;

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
  vi.restoreAllMocks();
  delete document.documentElement.dataset["theme"];
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: originalClipboard,
  });
});

function buildSession(overrides: Partial<SessionView> = {}): SessionView {
  return {
    id: "01950000-0000-7000-8000-000000000001",
    email: "asha@example.com",
    name: "Asha Verma",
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

function createTestQueryClient(session?: SessionView): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: Infinity,
      },
      mutations: {
        retry: false,
      },
    },
  });
  if (session !== undefined) {
    client.setQueryData(SESSION_QUERY_KEY, session);
  }
  return client;
}

function renderWithProviders(
  ui: React.ReactElement,
  options?: {
    readonly initialEntries?: readonly string[];
    readonly session?: SessionView;
  },
) {
  const client = createTestQueryClient(options?.session);
  return {
    client,
    ...render(
      <WebI18nProvider>
        <QueryClientProvider client={client}>
          <ThemeProvider>
            <MemoryRouter
              initialEntries={[
                ...(options?.initialEntries ?? [routes.app.signIn()]),
              ]}
            >
              {ui}
            </MemoryRouter>
          </ThemeProvider>
        </QueryClientProvider>
      </WebI18nProvider>,
    ),
  };
}

describe("SignInPage", () => {
  it("renders theme selector without language switcher, skip link, and sign-up link", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignInPage />);

    const skipLink = screen.getByRole("link", {
      name: enCatalog.shell.skipToContent,
    });
    expect(skipLink).toHaveAttribute("href", "#main-content");
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");

    expect(
      screen.getByRole("heading", { level: 1, name: "Sign in to Splashh" }),
    ).toBeVisible();
    expect(screen.getByText("Splashh")).toBeVisible();

    const themeGroup = screen.getByRole("group", {
      name: enCatalog.shell.themeLabel,
    });
    expect(themeGroup).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: enCatalog.shell.themeDark }),
    );
    expect(document.documentElement.dataset["theme"]).toBe("dark");
    expect(screen.queryByRole("combobox", { name: /language/i })).toBeNull();

    expect(
      screen.getByRole("link", { name: enCatalog.auth.needAccountLink }),
    ).toHaveAttribute("href", routes.app.signUp());
  });

  it("provides embedded-browser copy-link fallback using window.location.href", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn<Clipboard["writeText"]>().mockResolvedValue();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    renderWithProviders(<SignInPage />);

    expect(screen.getByText(enCatalog.auth.embeddedBrowserTitle)).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: enCatalog.auth.copyPageLink }),
    );

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(window.location.href);
    expect(
      screen.getByRole("button", { name: enCatalog.auth.copiedPageLink }),
    ).toBeVisible();
  });
});

describe("SignUpPage", () => {
  it("renders the shared auth shell with sign-in link", () => {
    renderWithProviders(<SignUpPage />, {
      initialEntries: [routes.app.signUp()],
    });

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Create your Splashh account",
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: enCatalog.auth.haveAccountLink }),
    ).toHaveAttribute("href", routes.app.signIn());
  });
});

describe("ForgotPasswordPage & ResetPasswordPage", () => {
  it("redirects forgot-password directly to Clerk sign-in", () => {
    renderWithProviders(
      <Routes>
        <Route
          path={routes.app.forgotPassword()}
          element={<ForgotPasswordPage />}
        />
        <Route
          path={routes.app.signIn()}
          element={<div>Redirected to sign-in</div>}
        />
      </Routes>,
      { initialEntries: [routes.app.forgotPassword()] },
    );

    expect(screen.getByText("Redirected to sign-in")).toBeVisible();
  });

  it("redirects reset-password directly to Clerk sign-in", () => {
    renderWithProviders(
      <Routes>
        <Route
          path={routes.app.resetPassword()}
          element={<ResetPasswordPage />}
        />
        <Route
          path={routes.app.signIn()}
          element={<div>Redirected to sign-in</div>}
        />
      </Routes>,
      { initialEntries: [`${routes.app.resetPassword()}?token=reset-tok-123`] },
    );

    expect(screen.getByText("Redirected to sign-in")).toBeVisible();
  });
});

describe("ConsentPage & ReactivatePage", () => {
  it("renders ConsentPage gate and requires checking 18+ & Terms before continuing", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path={routes.app.consent()} element={<ConsentPage />} />
      </Routes>,
      {
        initialEntries: [routes.app.consent()],
        session: buildSession({ consentRequired: true }),
      },
    );

    expect(
      screen.getByRole("heading", { level: 1, name: enCatalog.consent.title }),
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: enCatalog.consent.acceptButton }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Confirm you are 18+ and accept the Terms and Privacy Policy before continuing.",
    );
    expect(
      screen.getByRole("button", { name: enCatalog.consent.declineButton }),
    ).toBeVisible();
  });

  it("formats deletion-grace date on ReactivatePage using en-US and session.timezone", () => {
    renderWithProviders(
      <Routes>
        <Route path={routes.app.reactivate()} element={<ReactivatePage />} />
      </Routes>,
      {
        initialEntries: [routes.app.reactivate()],
        session: buildSession({
          timezone: "Asia/Kolkata",
          // 2026-12-28T23:30:00Z +05:30 = December 29, 2026 in Asia/Kolkata
          deletionScheduledFor: "2026-12-28T23:30:00.000Z",
        }),
      },
    );

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: enCatalog.reactivate.title,
      }),
    ).toBeVisible();
    expect(screen.getByText(/December 29, 2026/u)).toBeVisible();
    expect(
      screen.getByRole("button", {
        name: enCatalog.reactivate.reactivateButton,
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", {
        name: enCatalog.reactivate.signOutButton,
      }),
    ).toBeVisible();
  });
});
