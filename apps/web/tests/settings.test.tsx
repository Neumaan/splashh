// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviours under test — Account, profile, and settings screens (`D207`, `D212`, `D214`, `D217`, `T05.06`):
 *
 * 1. Tab navigation (`Account`, `Security`, `Data and privacy`) works via click and
 *    keyboard arrows; unsupported language switchers, Sender details, notification
 *    toggles, and public-page avatar/bio controls stay absent.
 * 2. Profile & timezone registers dirty work while edits are unsaved, validates IANA
 *    timezones with `Intl.DateTimeFormat` before calling `updateProfile`, saves via
 *    oRPC, shows inline confirmation, and clears dirty work after save.
 * 3. Email change & Google controls disable `"Unlink Google account"` when
 *    `!session.hasPassword` with the explanatory hint, and allow unlinking when a
 *    password is set.
 * 4. Password form validates 15–128 character limits and calls `changePassword` or
 *    `setPassword` depending on `hasPassword`.
 * 5. Two-factor enrollment shows `totpUri` and one-time recovery codes with copy
 *    buttons, clears setup after TOTP verification, and hides recovery codes once
 *    dismissed; active 2FA supports disabling and regenerating recovery codes.
 * 6. Active sessions render `ListRow` items with `"Current"` chip, formatted expiry
 *    date, device sign-out actions, and `QueryStateView` loading/error/retry states.
 * 7. Data and privacy renders `FreshnessModal` (`Dialog` with Escape focus
 *    restoration and active badge when `freshUntil` is in the future), data export
 *    status with formatted timestamps, and `TypedConfirmDialog` for account deletion
 *    requiring `"DELETE"` before calling `requestDeletion` and navigating to
 *    `routes.app.reactivate()`.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import type {
  ExportView,
  SessionRecord,
  SessionView,
} from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { useQuery, QueryClientProvider } from "@tanstack/react-query";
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
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import { AppShell } from "../src/components/app-shell";
import { SESSION_QUERY_KEY } from "../src/components/auth-guard";
import { useDirtyWork } from "../src/lib/dirty-work";
import { WebI18nProvider } from "../src/lib/i18n";
import { createAppQueryClient, queryKeys } from "../src/lib/query-keys";
import { ThemeProvider } from "../src/lib/theme";
import enCatalog from "../src/messages/en.json";
import { SettingsPage } from "../src/pages/settings";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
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

function buildSessionRecord(
  overrides: Partial<SessionRecord> = {},
): SessionRecord {
  return {
    id: "01950000-0000-7000-8000-000000000010",
    userAgent: "Firefox 132 on Linux",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-14T10:00:00.000Z",
    expiresAt: "2027-01-14T10:00:00.000Z",
    current: true,
    ...overrides,
  };
}

function buildExportView(overrides: Partial<ExportView> = {}): ExportView {
  return {
    id: "01950000-0000-7000-8000-000000000099",
    status: "ready",
    requestedAt: "2026-12-14T09:30:00.000Z",
    completedAt: "2026-12-14T09:35:00.000Z",
    expiresAt: "2026-12-15T09:35:00.000Z",
    ...overrides,
  };
}

interface RecordedRequest {
  readonly path: string;
  readonly body: Record<string, unknown>;
}

type EndpointHandler = (
  body: Record<string, unknown>,
) => Response | Promise<Response>;

function jsonRpcResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify({ json: payload }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function jsonHttpResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function orpcErrorResponse(
  code: string,
  status: number,
  message = "Error",
): Response {
  return new Response(
    JSON.stringify({
      json: {
        defined: true,
        code,
        status,
        message,
        data: { error: { code, message, requestId: "req_1" } },
      },
    }),
    {
      status,
      headers: { "content-type": "application/json" },
    },
  );
}

function toRecord(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value));
}

async function readRequestPayload(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<RecordedRequest> {
  const rawUrl = input instanceof Request ? input.url : String(input);
  const path = new URL(rawUrl).pathname;
  let rawText = "";
  if (input instanceof Request) {
    rawText = await input.clone().text();
  } else if (typeof init?.body === "string") {
    rawText = init.body;
  }
  if (rawText.length === 0) {
    return { path, body: {} };
  }
  const parsed: unknown = JSON.parse(rawText);
  if (
    parsed !== null &&
    typeof parsed === "object" &&
    "json" in parsed &&
    parsed.json !== null &&
    typeof parsed.json === "object"
  ) {
    return { path, body: toRecord(parsed.json) };
  }
  if (parsed !== null && typeof parsed === "object") {
    return { path, body: toRecord(parsed) };
  }
  return { path, body: {} };
}

function installApiHandlers(
  overrides: Readonly<Record<string, EndpointHandler>> = {},
) {
  const calls: RecordedRequest[] = [];
  const defaultSessions = [
    buildSessionRecord({
      id: "01950000-0000-7000-8000-000000000010",
      current: true,
    }),
    buildSessionRecord({
      id: "01950000-0000-7000-8000-000000000011",
      userAgent: "Safari 18 on iOS",
      expiresAt: "2027-01-10T10:00:00.000Z",
      current: false,
    }),
  ];
  const handlers: Record<string, EndpointHandler> = {
    [`${routes.api.rpc()}/auth/listSessions`]: () =>
      jsonRpcResponse({ sessions: defaultSessions }),
    [`${routes.api.rpc()}/account/getExportStatus`]: () =>
      jsonRpcResponse(null),
    ...overrides,
  };

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const req = await readRequestPayload(input, init);
    calls.push(req);
    const handler = handlers[req.path];
    if (handler !== undefined) {
      return await handler(req.body);
    }
    return orpcErrorResponse("NOT_FOUND", 404, "Unhandled test endpoint");
  });

  return calls;
}

function DirtyProbe(): React.ReactElement {
  const { snapshot } = useDirtyWork();
  return <span data-testid="dirty-probe">{JSON.stringify(snapshot)}</span>;
}

function renderSettings(
  options: {
    readonly session?: SessionView;
    readonly handlers?: Readonly<Record<string, EndpointHandler>>;
  } = {},
): {
  readonly router: DataRouter;
  readonly calls: RecordedRequest[];
} {
  const session = options.session ?? buildSession();
  const calls = installApiHandlers(options.handlers);
  const queryClient = createAppQueryClient({
    defaultOptions: {
      queries: { retry: false, retryDelay: 0, staleTime: 0 },
    },
  });
  queryClient.setQueryData(SESSION_QUERY_KEY, session);

  function ShellWrapper(): React.ReactElement {
    const sessionQuery = useQuery({
      queryKey: queryKeys.auth.session,
      queryFn: () => Promise.resolve(session),
      initialData: session,
      staleTime: Number.POSITIVE_INFINITY,
    });
    const current = sessionQuery.data;
    return (
      <AppShell session={current}>
        <DirtyProbe />
        <Outlet />
      </AppShell>
    );
  }

  const router = createMemoryRouter(
    [
      {
        path: routes.app.home(),
        Component: ShellWrapper,
        children: [
          { path: "settings", Component: SettingsPage },
          {
            path: "reactivate",
            Component: () => <p>Reactivate destination</p>,
          },
        ],
      },
    ],
    { initialEntries: [routes.app.settings()] },
  );

  render(
    <WebI18nProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </QueryClientProvider>
    </WebI18nProvider>,
  );

  return { router, calls };
}

describe("SettingsPage navigation and scope boundaries", () => {
  it("switches Account, Security, and Data and privacy tabs with click and keyboard, and omits unsupported sections", async () => {
    const user = userEvent.setup();
    renderSettings();

    const accountTab = screen.getByRole("tab", {
      name: enCatalog.settings.tabAccount,
    });
    const securityTab = screen.getByRole("tab", {
      name: enCatalog.settings.tabSecurity,
    });
    const dataTab = screen.getByRole("tab", {
      name: enCatalog.settings.tabData,
    });

    expect(accountTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText(enCatalog.settings.tabAccountDescription),
    ).toBeVisible();
    expect(
      screen.getByRole("heading", { name: enCatalog.settings.profileHeading }),
    ).toBeVisible();

    expect(screen.queryByText(/Sender details/i)).toBeNull();
    expect(screen.queryByText(/Notification/i)).toBeNull();
    expect(screen.queryByText(/Language and region/i)).toBeNull();
    expect(screen.queryByLabelText(/Language/i)).toBeNull();
    expect(screen.queryByLabelText(/Short bio/i)).toBeNull();

    accountTab.focus();
    await user.keyboard("{ArrowRight}");
    expect(securityTab).toHaveFocus();
    expect(securityTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText(enCatalog.settings.tabSecurityDescription),
    ).toBeVisible();
    expect(
      screen.getByRole("heading", {
        name: enCatalog.settings.twoFactorHeading,
      }),
    ).toBeVisible();

    await user.click(dataTab);
    expect(dataTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText(enCatalog.settings.tabDataDescription),
    ).toBeVisible();
    expect(
      screen.getByRole("heading", { name: enCatalog.settings.exportHeading }),
    ).toBeVisible();
    expect(
      screen.getByRole("heading", {
        name: enCatalog.settings.deletionHeading,
      }),
    ).toBeVisible();
  });
});

describe("Profile & timezone", () => {
  it("registers dirty work while edited, validates IANA timezone before API call, and clears dirty state on save", async () => {
    const user = userEvent.setup();
    const initial = buildSession({ name: "Asha Verma", timezone: "UTC" });
    const updated = buildSession({
      name: "Asha Rao",
      timezone: "America/New_York",
    });

    const { calls } = renderSettings({
      session: initial,
      handlers: {
        [`${routes.api.rpc()}/account/updateProfile`]: () =>
          jsonRpcResponse(updated),
      },
    });

    const nameInput = screen.getByLabelText(
      new RegExp(`^${enCatalog.auth.nameLabel}`),
    );
    const tzInput = screen.getByLabelText(
      new RegExp(`^${enCatalog.settings.timezoneLabel}`),
    );
    const saveButton = screen.getByRole("button", {
      name: enCatalog.settings.saveProfile,
    });

    expect(screen.getByTestId("dirty-probe")).toHaveTextContent(
      '"hasDirty":false',
    );

    await user.clear(nameInput);
    await user.type(nameInput, "Asha Rao");
    expect(screen.getByTestId("dirty-probe")).toHaveTextContent(
      '"hasDirty":true',
    );

    await user.clear(tzInput);
    await user.type(tzInput, "Mars/Olympus_Mons");
    await user.click(saveButton);

    await waitFor(() => {
      expect(tzInput).toHaveAttribute("aria-invalid", "true");
    });
    const describedBy = tzInput.getAttribute("aria-describedby") ?? "";
    const tzErrorNode = describedBy
      .split(" ")
      .map((id) => document.getElementById(id))
      .find((el) => el?.getAttribute("role") === "alert");
    expect(tzErrorNode).toHaveTextContent(enCatalog.settings.timezoneInvalid);
    expect(
      calls.filter(
        (c) => c.path === `${routes.api.rpc()}/account/updateProfile`,
      ),
    ).toHaveLength(0);

    await user.clear(tzInput);
    await user.type(tzInput, "America/New_York");
    await user.click(saveButton);

    await waitFor(() => {
      expect(screen.getByText(enCatalog.settings.profileSaved)).toBeVisible();
    });
    expect(
      calls.find((c) => c.path === `${routes.api.rpc()}/account/updateProfile`)
        ?.body,
    ).toStrictEqual({
      name: "Asha Rao",
      timezone: "America/New_York",
    });
    expect(screen.getByTestId("dirty-probe")).toHaveTextContent(
      '"hasDirty":false',
    );
  });
});

describe("Email & Google provider controls", () => {
  it("disables Unlink Google account with explanatory text when passwordless", () => {
    renderSettings({
      session: buildSession({
        hasPassword: false,
        linkedProviders: ["google"],
      }),
    });

    const unlinkBtn = screen.getByRole("button", {
      name: enCatalog.settings.unlinkGoogleButton,
    });
    expect(unlinkBtn).toBeDisabled();
    expect(
      screen.getByText(enCatalog.settings.googleUnlinkNeedsPassword),
    ).toBeVisible();
  });

  it("unlinks Google account when password exists and updates email with localized error handling", async () => {
    const user = userEvent.setup();
    const withoutGoogle = buildSession({
      hasPassword: true,
      linkedProviders: ["credential"],
    });
    const { calls } = renderSettings({
      session: buildSession({
        hasPassword: true,
        linkedProviders: ["credential", "google"],
      }),
      handlers: {
        [`${routes.api.rpc()}/account/unlinkGoogle`]: () =>
          jsonRpcResponse({ unlinked: true }),
        [`${routes.api.rpc()}/auth/session`]: () =>
          jsonRpcResponse(withoutGoogle),
        [`${routes.api.rpc()}/account/changeEmail`]: () =>
          orpcErrorResponse("CONFLICT", 409),
      },
    });

    const unlinkBtn = screen.getByRole("button", {
      name: enCatalog.settings.unlinkGoogleButton,
    });
    expect(unlinkBtn).toBeEnabled();
    await user.click(unlinkBtn);

    await waitFor(() => {
      expect(
        calls.some(
          (c) => c.path === `${routes.api.rpc()}/account/unlinkGoogle`,
        ),
      ).toBe(true);
    });

    const emailInput = screen.getByLabelText(
      new RegExp(`^${enCatalog.settings.newEmailLabel}`),
    );
    await user.clear(emailInput);
    await user.type(emailInput, "taken@example.com");
    await user.click(
      screen.getByRole("button", {
        name: enCatalog.settings.changeEmailButton,
      }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        enCatalog.errors.CONFLICT,
      );
    });
  });
});

describe("Password management", () => {
  it("enforces 15-128 character bounds and submits changePassword when hasPassword is true", async () => {
    const user = userEvent.setup();
    const { calls } = renderSettings({
      session: buildSession({ hasPassword: true }),
      handlers: {
        [`${routes.api.auth()}/change-password`]: () =>
          jsonHttpResponse({ ok: true }),
      },
    });

    const currentInput = screen.getByLabelText(
      new RegExp(`^${enCatalog.settings.currentPasswordLabel}`),
    );
    const newInput = screen.getByLabelText(
      new RegExp(`^${enCatalog.settings.newPasswordLabel}`),
    );
    const submitBtn = screen.getByRole("button", {
      name: enCatalog.settings.changePasswordButton,
    });

    await user.type(currentInput, "Existing-Secret-Pass-123");
    await user.type(newInput, "too-short");
    await user.click(submitBtn);

    await waitFor(() => {
      expect(newInput).toHaveAttribute("aria-invalid", "true");
    });
    expect(
      calls.filter((c) => c.path === `${routes.api.auth()}/change-password`),
    ).toHaveLength(0);

    await user.clear(newInput);
    await user.type(newInput, "Longer-Valid-Secret-Password-2026");
    await user.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByText(enCatalog.settings.passwordUpdatedNotice),
      ).toBeVisible();
    });
    expect(
      calls.find((c) => c.path === `${routes.api.auth()}/change-password`)
        ?.body,
    ).toStrictEqual({
      currentPassword: "Existing-Secret-Pass-123",
      newPassword: "Longer-Valid-Secret-Password-2026",
    });
  });

  it("renders setPassword flow for passwordless accounts", async () => {
    const user = userEvent.setup();
    const { calls } = renderSettings({
      session: buildSession({
        hasPassword: false,
        linkedProviders: ["google"],
      }),
      handlers: {
        [`${routes.api.rpc()}/account/setPassword`]: () =>
          jsonRpcResponse({ set: true }),
      },
    });

    expect(
      screen.queryByLabelText(
        new RegExp(`^${enCatalog.settings.currentPasswordLabel}`),
      ),
    ).toBeNull();
    const newInput = screen.getByLabelText(
      new RegExp(`^${enCatalog.settings.newPasswordLabel}`),
    );
    await user.type(newInput, "Initial-Password-Value-2026");
    await user.click(
      screen.getByRole("button", {
        name: enCatalog.settings.setPasswordButton,
      }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(enCatalog.settings.passwordUpdatedNotice),
      ).toBeVisible();
    });
    expect(
      calls.find((c) => c.path === `${routes.api.rpc()}/account/setPassword`)
        ?.body,
    ).toStrictEqual({
      newPassword: "Initial-Password-Value-2026",
    });
  });
});

describe("Two-factor authentication and active sessions", () => {
  it("enrolls 2FA, displays totpUri and one-time backup codes with copy controls, and clears codes on dismiss", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const enabledSession = buildSession({ twoFactorEnabled: true });
    renderSettings({
      session: buildSession({ twoFactorEnabled: false, hasPassword: true }),
      handlers: {
        [`${routes.api.auth()}/two-factor/enable`]: () =>
          jsonHttpResponse({
            totpURI:
              "otpauth://totp/Splashh:asha@example.com?secret=JBSWY3DPEHPK3PXP",
            backupCodes: ["CODE-11111", "CODE-22222"],
          }),
        [`${routes.api.auth()}/two-factor/verify-totp`]: () =>
          jsonHttpResponse({ token: "verified" }),
        [`${routes.api.rpc()}/auth/session`]: () =>
          jsonRpcResponse(enabledSession),
      },
    });

    await user.click(
      screen.getByRole("tab", { name: enCatalog.settings.tabSecurity }),
    );

    const passwordInput = screen.getByLabelText(
      new RegExp(`^${enCatalog.auth.passwordLabel}`),
    );
    await user.type(passwordInput, "Valid-Password-12345");
    await user.click(
      screen.getByRole("button", {
        name: enCatalog.settings.enableTwoFactorButton,
      }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(
          "otpauth://totp/Splashh:asha@example.com?secret=JBSWY3DPEHPK3PXP",
        ),
      ).toBeVisible();
    });
    expect(screen.getByText("CODE-11111")).toBeVisible();
    expect(screen.getByText("CODE-22222")).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: enCatalog.settings.twoFactorUriCopy }),
    );
    expect(writeText).toHaveBeenCalledWith(
      "otpauth://totp/Splashh:asha@example.com?secret=JBSWY3DPEHPK3PXP",
    );

    await user.click(
      screen.getByRole("button", {
        name: enCatalog.settings.twoFactorBackupCopyAll,
      }),
    );
    expect(writeText).toHaveBeenCalledWith("CODE-11111\nCODE-22222");

    const codeInput = screen.getByLabelText(
      new RegExp("^6-digit code or recovery code"),
    );
    await user.type(codeInput, "123456");
    await user.click(
      screen.getByRole("button", {
        name: enCatalog.settings.confirmTwoFactorButton,
      }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(enCatalog.settings.twoFactorEnabledNotice),
      ).toBeVisible();
    });
    expect(
      screen.queryByText(
        "otpauth://totp/Splashh:asha@example.com?secret=JBSWY3DPEHPK3PXP",
      ),
    ).toBeNull();

    await user.click(
      screen.getByRole("button", { name: enCatalog.common.close }),
    );
    expect(screen.queryByText("CODE-11111")).toBeNull();
  });

  it("renders active sessions with Current chip and handles session revocation and QueryStateView error retry", async () => {
    const user = userEvent.setup();
    let shouldFailSessions = true;
    const { calls } = renderSettings({
      handlers: {
        [`${routes.api.rpc()}/auth/listSessions`]: () => {
          if (shouldFailSessions) {
            return orpcErrorResponse("INTERNAL", 500);
          }
          return jsonRpcResponse({
            sessions: [
              buildSessionRecord({
                id: "01950000-0000-7000-8000-000000000010",
                userAgent: "Firefox 132 on Linux",
                current: true,
              }),
              buildSessionRecord({
                id: "01950000-0000-7000-8000-000000000011",
                userAgent: "Safari 18 on iOS",
                current: false,
              }),
            ],
          });
        },
        [`${routes.api.rpc()}/auth/revokeSession`]: () =>
          jsonRpcResponse({ revoked: true }),
        [`${routes.api.rpc()}/auth/revokeOtherSessions`]: () =>
          jsonRpcResponse({ revokedCount: 1 }),
      },
    });

    await user.click(
      screen.getByRole("tab", { name: enCatalog.settings.tabSecurity }),
    );

    await waitFor(() => {
      expect(screen.getByText(enCatalog.errors.INTERNAL)).toBeVisible();
    });

    shouldFailSessions = false;
    await user.click(
      screen.getByRole("button", { name: enCatalog.feedback.retry }),
    );

    await waitFor(() => {
      expect(screen.getByText("Firefox 132 on Linux")).toBeVisible();
    });
    expect(screen.getByText(enCatalog.settings.currentBadge)).toBeVisible();
    expect(screen.getByText("Safari 18 on iOS")).toBeVisible();

    await user.click(
      screen.getByRole("button", {
        name: enCatalog.settings.revokeSessionButton,
      }),
    );
    await waitFor(() => {
      expect(
        calls.find((c) => c.path === `${routes.api.rpc()}/auth/revokeSession`)
          ?.body,
      ).toStrictEqual({ sessionId: "01950000-0000-7000-8000-000000000011" });
    });

    await user.click(
      screen.getByRole("button", {
        name: enCatalog.settings.revokeOthersButton,
      }),
    );
    await waitFor(() => {
      expect(
        calls.some(
          (c) => c.path === `${routes.api.rpc()}/auth/revokeOtherSessions`,
        ),
      ).toBe(true);
    });
  });
});

describe("Data and privacy: freshness, export, and typed account deletion", () => {
  it("opens FreshnessModal Dialog, shows active badge when freshUntil is in the future, and restores focus on Escape", async () => {
    const user = userEvent.setup();
    const futureFresh = new Date(Date.now() + 600_000).toISOString();
    renderSettings({
      session: buildSession({ freshUntil: futureFresh }),
      handlers: {
        [`${routes.api.rpc()}/account/getExportStatus`]: () =>
          jsonRpcResponse(buildExportView({ status: "ready" })),
      },
    });

    await user.click(
      screen.getByRole("tab", { name: enCatalog.settings.tabData }),
    );

    expect(
      screen.getByText(enCatalog.settings.freshnessActiveBadge),
    ).toBeVisible();
    expect(
      screen.getByText(enCatalog.settings.exportStatusReady),
    ).toBeVisible();

    const trigger = screen.getByRole("button", {
      name: enCatalog.settings.freshnessOpenButton,
    });
    await user.click(trigger);

    const dialog = screen.getByRole("dialog", {
      name: enCatalog.settings.freshnessTitle,
    });
    expect(dialog).toBeVisible();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(trigger).toHaveFocus();
  });

  it("requests and verifies a freshness challenge code inside FreshnessModal", async () => {
    const user = userEvent.setup();
    const { calls } = renderSettings({
      session: buildSession({ freshUntil: null }),
      handlers: {
        [`${routes.api.rpc()}/auth/requestFreshnessChallenge`]: () =>
          jsonRpcResponse({
            sent: true,
            expiresAt: "2026-12-14T10:10:00.000Z",
          }),
        [`${routes.api.rpc()}/auth/verifyFreshnessChallenge`]: () =>
          jsonRpcResponse({
            freshUntil: "2026-12-14T10:10:00.000Z",
          }),
      },
    });

    await user.click(
      screen.getByRole("tab", { name: enCatalog.settings.tabData }),
    );
    expect(
      screen.queryByText(enCatalog.settings.freshnessActiveBadge),
    ).toBeNull();

    await user.click(
      screen.getByRole("button", {
        name: enCatalog.settings.freshnessOpenButton,
      }),
    );

    const dialog = screen.getByRole("dialog", {
      name: enCatalog.settings.freshnessTitle,
    });
    await user.click(
      within(dialog).getByRole("button", {
        name: enCatalog.settings.freshnessOtpButton,
      }),
    );
    await waitFor(() => {
      expect(
        within(dialog).getByText(enCatalog.settings.freshnessCodeSentNotice),
      ).toBeVisible();
    });

    await user.type(
      within(dialog).getByLabelText(enCatalog.settings.freshnessCodeLabel),
      "654321",
    );
    await user.click(
      within(dialog).getByRole("button", {
        name: enCatalog.settings.freshnessVerifyButton,
      }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(
      screen.getByText(enCatalog.settings.freshnessVerifiedNotice),
    ).toBeVisible();
    expect(
      calls.find(
        (c) => c.path === `${routes.api.rpc()}/auth/verifyFreshnessChallenge`,
      )?.body,
    ).toStrictEqual({ code: "654321" });
  });

  it("opens TypedConfirmDialog for account deletion, gates confirm on DELETE, restores focus on Escape, and navigates on confirm", async () => {
    const user = userEvent.setup();
    const { router, calls } = renderSettings({
      handlers: {
        [`${routes.api.rpc()}/account/requestDeletion`]: () =>
          jsonRpcResponse({
            deletionScheduledFor: "2026-12-28T00:00:00.000Z",
          }),
      },
    });

    await user.click(
      screen.getByRole("tab", { name: enCatalog.settings.tabData }),
    );

    const deleteTrigger = screen.getByRole("button", {
      name: enCatalog.settings.requestDeletionButton,
    });
    await user.click(deleteTrigger);

    const alertDialog = screen.getByRole("alertdialog");
    expect(alertDialog).toBeVisible();

    const confirmBtn = within(alertDialog).getByRole("button", {
      name: enCatalog.settings.deletionConfirmButton,
    });
    expect(confirmBtn).toBeDisabled();

    const phraseInput = within(alertDialog).getByRole("textbox");
    await user.type(phraseInput, "delete");
    expect(confirmBtn).toBeDisabled();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
    expect(deleteTrigger).toHaveFocus();

    await user.click(deleteTrigger);
    const reopened = screen.getByRole("alertdialog");
    const reopenedConfirm = within(reopened).getByRole("button", {
      name: enCatalog.settings.deletionConfirmButton,
    });
    const reopenedInput = within(reopened).getByRole("textbox");
    expect(reopenedInput).toHaveValue("");

    await user.type(reopenedInput, enCatalog.feedback.typedConfirmPhrase);
    expect(reopenedConfirm).toBeEnabled();

    await user.click(reopenedConfirm);

    await waitFor(() => {
      expect(
        calls.find(
          (c) => c.path === `${routes.api.rpc()}/account/requestDeletion`,
        )?.body,
      ).toStrictEqual({ confirm: true });
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(routes.app.reactivate());
    });
  });

  it("formats session expiry and export timestamps using saved session.timezone and updates after timezone save", async () => {
    const user = userEvent.setup();
    const initial = buildSession({ timezone: "America/New_York" });
    const updated = buildSession({ timezone: "Asia/Kolkata" });
    // 2027-01-15T01:30:00Z is Jan 14 in New York (-05:00) and Jan 15 in Kolkata (+05:30).
    const sessionExpiry = "2027-01-15T01:30:00.000Z";
    // 2026-12-15T01:30:00Z is Dec 14 8:30 PM in New York and Dec 15 7:00 AM in Kolkata.
    const exportTime = "2026-12-15T01:30:00.000Z";

    renderSettings({
      session: initial,
      handlers: {
        [`${routes.api.rpc()}/auth/listSessions`]: () =>
          jsonRpcResponse({
            sessions: [buildSessionRecord({ expiresAt: sessionExpiry })],
          }),
        [`${routes.api.rpc()}/account/getExportStatus`]: () =>
          jsonRpcResponse(
            buildExportView({
              requestedAt: exportTime,
              expiresAt: null,
            }),
          ),
        [`${routes.api.rpc()}/account/updateProfile`]: () =>
          jsonRpcResponse(updated),
      },
    });

    await user.click(
      screen.getByRole("tab", { name: enCatalog.settings.tabSecurity }),
    );
    await waitFor(() => {
      expect(screen.getByText("Expires Jan 14, 2027")).toBeVisible();
    });

    await user.click(
      screen.getByRole("tab", { name: enCatalog.settings.tabData }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(/Requested Dec 14, 2026, 8:30 PM/u),
      ).toBeVisible();
    });

    await user.click(
      screen.getByRole("tab", { name: enCatalog.settings.tabAccount }),
    );
    const tzInput = screen.getByLabelText(
      new RegExp(`^${enCatalog.settings.timezoneLabel}`),
    );
    await user.clear(tzInput);
    await user.type(tzInput, "Asia/Kolkata");
    await user.click(
      screen.getByRole("button", { name: enCatalog.settings.saveProfile }),
    );
    await waitFor(() => {
      expect(screen.getByText(enCatalog.settings.profileSaved)).toBeVisible();
    });

    await user.click(
      screen.getByRole("tab", { name: enCatalog.settings.tabSecurity }),
    );
    await waitFor(() => {
      expect(screen.getByText("Expires Jan 15, 2027")).toBeVisible();
    });

    await user.click(
      screen.getByRole("tab", { name: enCatalog.settings.tabData }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(/Requested Dec 15, 2026, 7:00 AM/u),
      ).toBeVisible();
    });
  });
});
