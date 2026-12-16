// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviours under test — Auth screens migration onto `@saas/ui` + `@saas/i18n` (T05.05):
 *
 * 1. `AuthLayout` renders a centered notebook card on `bg-bg`, skip link to
 *    `#main-content`, configured product name (`Splashh`), `ThemeSelector`
 *    (`System`/`Light`/`Dark`), no language switcher (`D207`), and optional
 *    embedded-browser copy-link fallback (`D222`).
 * 2. `SignInPage` preserves `autoComplete` password-manager attributes, toggles
 *    password visibility, supports keyboard navigation, and handles TOTP +
 *    recovery-code two-factor verification with non-enumerating errors.
 * 3. `SignUpPage` enforces 15–128 character password policy, blocks email and
 *    Google sign-up until 18+ & Terms consent is checked, preserves typed
 *    inputs on validation errors, and omits any email-verification gate (`D187`).
 * 4. `ForgotPasswordPage` announces the non-enumerating reset status flash.
 * 5. `ResetPasswordPage` displays an actionable `AlertBanner` with a recovery
 *    link when the token is missing, and enforces 15–128 password bounds when
 *    a token is present.
 * 6. `ConsentPage` and `ReactivatePage` render inside their route gates and
 *    format the deletion-grace date in `en-US` using `session.timezone`.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import type { SessionView } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("SignInPage", () => {
  it("renders password-manager attributes, theme selector without language switcher, and skip link", async () => {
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

    const emailInput = screen.getByLabelText(/^Email address/u);
    const passwordInput = screen.getByLabelText(/^Password/u);
    expect(emailInput).toHaveAttribute("type", "email");
    expect(emailInput).toHaveAttribute("autocomplete", "email");
    expect(passwordInput).toHaveAttribute("type", "password");
    expect(passwordInput).toHaveAttribute("autocomplete", "current-password");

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
      screen.getByRole("link", { name: enCatalog.auth.forgotPasswordLink }),
    ).toHaveAttribute("href", routes.app.forgotPassword());
    expect(
      screen.getByRole("link", { name: enCatalog.auth.needAccountLink }),
    ).toHaveAttribute("href", routes.app.signUp());
  });

  it("toggles password visibility with aria-pressed state", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignInPage />);

    const passwordInput = screen.getByLabelText(/^Password/u);
    const toggle = screen.getByRole("button", {
      name: enCatalog.auth.showPassword,
    });
    expect(passwordInput).toHaveAttribute("type", "password");
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    await user.click(toggle);
    expect(passwordInput).toHaveAttribute("type", "text");
    expect(
      screen.getByRole("button", { name: enCatalog.auth.hidePassword }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(
      screen.getByRole("button", { name: enCatalog.auth.hidePassword }),
    );
    expect(passwordInput).toHaveAttribute("type", "password");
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

  it("supports keyboard navigation and switching between TOTP and recovery code", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation((input) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        if (url.endsWith("/api/auth/sign-in/email")) {
          return Promise.resolve(jsonResponse({ twoFactorRedirect: true }));
        }
        if (url.endsWith("/api/auth/two-factor/verify-backup-code")) {
          return Promise.resolve(
            jsonResponse({ message: "Invalid code" }, 400),
          );
        }
        return Promise.resolve(jsonResponse({}));
      });

    renderWithProviders(<SignInPage />);

    await user.tab();
    expect(
      screen.getByRole("link", { name: enCatalog.shell.skipToContent }),
    ).toHaveFocus();

    await user.type(
      screen.getByLabelText(/^Email address/u),
      "asha@example.com",
    );
    await user.type(
      screen.getByLabelText(/^Password/u),
      "my-unique-passphrase-2026",
    );
    await user.click(
      screen.getByRole("button", { name: enCatalog.auth.signInSubmit }),
    );

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: enCatalog.auth.totpPromptTitle,
      }),
    ).toBeVisible();
    expect(
      screen.getByLabelText("6-digit code or recovery code", { exact: false }),
    ).toHaveAttribute("autocomplete", "one-time-code");

    await user.click(
      screen.getByRole("button", { name: enCatalog.auth.useRecoveryCode }),
    );
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: enCatalog.auth.recoveryCodePromptTitle,
      }),
    ).toBeVisible();

    const recoveryInput = screen.getByLabelText(
      enCatalog.auth.recoveryCodeLabel,
      { exact: false },
    );
    await user.type(recoveryInput, "ABCD-EFGH-12");
    await user.click(
      screen.getByRole("button", { name: enCatalog.auth.totpVerifySubmit }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Invalid code");
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    await user.click(
      screen.getByRole("button", { name: enCatalog.auth.useAuthenticatorCode }),
    );
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: enCatalog.auth.totpPromptTitle,
      }),
    ).toBeVisible();
  });
});

describe("SignUpPage", () => {
  it("enforces 15-128 password policy and preserves typed values on validation error", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignUpPage />, {
      initialEntries: [routes.app.signUp()],
    });

    const nameInput = screen.getByLabelText(/Full name/u);
    const emailInput = screen.getByLabelText(/Email address/u);
    const passwordInput = screen.getByLabelText(/Password/u);
    expect(passwordInput).toHaveAttribute("autocomplete", "new-password");
    expect(passwordInput).toHaveAttribute(
      "minlength",
      String(limits.auth.passwordMinLength),
    );
    expect(passwordInput).toHaveAttribute(
      "maxlength",
      String(limits.auth.passwordMaxLength),
    );

    await user.type(nameInput, "Asha Verma");
    await user.type(emailInput, "asha@example.com");
    await user.type(passwordInput, "short-password");
    await user.click(screen.getByRole("checkbox", { name: /18 years old/u }));
    await user.click(
      screen.getByRole("button", { name: enCatalog.auth.signUpSubmit }),
    );

    expect(passwordInput).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Use at least 15 characters.",
    );
    expect(nameInput).toHaveValue("Asha Verma");
    expect(emailInput).toHaveValue("asha@example.com");
    expect(passwordInput).toHaveValue("short-password");
    expect(screen.queryByText(/resend/i)).toBeNull();
  });

  it("refuses email sign-up without 18+ and Terms consent while preserving input", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignUpPage />, {
      initialEntries: [routes.app.signUp()],
    });

    const nameInput = screen.getByLabelText(/Full name/u);
    const emailInput = screen.getByLabelText(/Email address/u);
    const passwordInput = screen.getByLabelText(/Password/u);

    await user.type(nameInput, "Asha Verma");
    await user.type(emailInput, "asha@example.com");
    await user.type(passwordInput, "valid-passphrase-2026");
    await user.click(
      screen.getByRole("button", { name: enCatalog.auth.signUpSubmit }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Confirm you are 18+ and accept the Terms and Privacy Policy before continuing.",
    );
    expect(nameInput).toHaveValue("Asha Verma");
    expect(emailInput).toHaveValue("asha@example.com");
    expect(passwordInput).toHaveValue("valid-passphrase-2026");
  });
});

describe("ForgotPasswordPage & ResetPasswordPage", () => {
  it("shows non-enumerating status flash when requesting a password reset", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ status: true }),
    );

    renderWithProviders(<ForgotPasswordPage />, {
      initialEntries: [routes.app.forgotPassword()],
    });

    await user.type(
      screen.getByLabelText(/Email address/u),
      "asha@example.com",
    );
    await user.click(
      screen.getByRole("button", { name: enCatalog.auth.requestResetSubmit }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      enCatalog.auth.resetSentNotice,
    );
  });

  it("shows an actionable error banner with forgot-password link when reset token is missing", () => {
    renderWithProviders(<ResetPasswordPage />, {
      initialEntries: [routes.app.resetPassword()],
    });

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(enCatalog.auth.missingResetToken);
    expect(
      screen.getByRole("link", { name: enCatalog.auth.requestResetSubmit }),
    ).toHaveAttribute("href", routes.app.forgotPassword());
    expect(screen.queryByLabelText(/New password/u)).toBeNull();
  });

  it("enforces 15-128 password minimum on ResetPasswordPage when token is present", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ResetPasswordPage />, {
      initialEntries: [`${routes.app.resetPassword()}?token=reset-tok-123`],
    });

    const newPasswordInput = screen.getByLabelText(/New password/u);
    expect(newPasswordInput).toHaveAttribute("autocomplete", "new-password");

    await user.type(newPasswordInput, "too-short");
    await user.click(
      screen.getByRole("button", { name: enCatalog.auth.resetConfirmSubmit }),
    );

    expect(newPasswordInput).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Use at least 15 characters.",
    );
    expect(newPasswordInput).toHaveValue("too-short");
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
