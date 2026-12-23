import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { extname, join, resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

const HTTP_OK = 200;
const LOOPBACK = "127.0.0.1";
const DIST_DIR = resolve("apps/web/dist");
const FALLBACK_ORIGIN = "http://localhost";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

interface TestSession {
  id: string;
  email: string;
  name: string;
  role: "creator" | "admin";
  timezone: string;
  twoFactorEnabled: boolean;
  hasPassword: boolean;
  linkedProviders: ("credential" | "google")[];
  onboardingStep:
    "account" | "slug" | "theme" | "links" | "publish" | "completed";
  onboardingCompletedAt: string | null;
  consentRequired: boolean;
  deletionScheduledFor: string | null;
  banned: boolean;
  banReason: string | null;
  freshUntil: string | null;
}

function startWebServer(): Promise<{ server: Server; baseUrl: string }> {
  return new Promise((resolveStart) => {
    const server = createServer((req, res) => {
      const pathname = decodeURIComponent(
        new URL(req.url ?? "/", FALLBACK_ORIGIN).pathname,
      );
      const candidate = resolve(DIST_DIR, `.${pathname}`);
      const isFile = existsSync(candidate) && statSync(candidate).isFile();
      const target = isFile ? candidate : join(DIST_DIR, "index.html");
      res.writeHead(HTTP_OK, {
        "content-type": MIME[extname(target)] ?? "application/octet-stream",
      });
      createReadStream(target).pipe(res);
    });
    server.listen(0, LOOPBACK, () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr !== null ? addr.port : 0;
      resolveStart({ server, baseUrl: `http://${LOOPBACK}:${String(port)}` });
    });
  });
}

interface ApiState {
  session: TestSession | null;
  savedSession: TestSession | null;
  latestExport: {
    id: string;
    status: "pending" | "processing" | "ready" | "failed";
    requestedAt: string;
    completedAt: string | null;
    expiresAt: string | null;
  } | null;
  otherSessionRevoked: boolean;
}

function defaultSession(consentRequired = false): TestSession {
  return {
    id: "01945000-0000-7000-8000-000000000001",
    email: "asha@example.com",
    name: "Asha",
    role: "creator",
    timezone: "UTC",
    twoFactorEnabled: false,
    hasPassword: true,
    linkedProviders: ["credential"],
    onboardingStep: "slug",
    onboardingCompletedAt: null,
    consentRequired,
    deletionScheduledFor: null,
    banned: false,
    banReason: null,
    freshUntil: "2026-12-31T00:00:00.000Z",
  };
}

function completedSession(role: TestSession["role"] = "creator"): TestSession {
  return {
    ...defaultSession(),
    role,
    onboardingStep: "completed",
    onboardingCompletedAt: "2026-12-14T10:00:00.000Z",
  };
}

function handleAuthEntryCall(pathname: string, state: ApiState): unknown {
  if (pathname === "/api/auth/sign-up/email") {
    state.session = defaultSession(false);
    return { user: { id: state.session.id, email: state.session.email } };
  }
  if (pathname === "/api/auth/sign-in/email") {
    state.session = state.savedSession ?? defaultSession(false);
    return { user: { id: state.session.id, email: state.session.email } };
  }
  if (pathname === "/api/auth/sign-out") {
    state.savedSession = state.session;
    state.session = null;
    return { success: true };
  }
  return undefined;
}

function handleOnboardingCall(pathname: string, state: ApiState): unknown {
  const authResult = handleAuthEntryCall(pathname, state);
  if (authResult !== undefined) {
    return authResult;
  }
  if (pathname === "/api/rpc/auth/completeConsent" && state.session !== null) {
    state.session = { ...state.session, consentRequired: false };
    return { json: state.session };
  }
  if (pathname === "/api/rpc/auth/session") {
    return { json: state.session };
  }
  if (pathname === "/api/rpc/slug/checkAvailability") {
    return { json: { available: true } };
  }
  if (pathname === "/api/rpc/onboarding/claimSlug" && state.session !== null) {
    state.session = { ...state.session, onboardingStep: "theme" };
    return {
      json: {
        pageId: "01945000-0000-7000-8000-000000000099",
        slug: "asha",
        session: state.session,
      },
    };
  }
  if (pathname === "/api/rpc/onboarding/skipStep" && state.session !== null) {
    state.session = {
      ...state.session,
      onboardingStep:
        state.session.onboardingStep === "theme" ? "links" : "publish",
    };
    return { json: state.session };
  }
  if (
    pathname === "/api/rpc/onboarding/advanceStep" &&
    state.session !== null
  ) {
    state.session = {
      ...state.session,
      onboardingStep: "completed",
      onboardingCompletedAt: "2026-12-14T10:00:00.000Z",
    };
    return { json: state.session };
  }
  return undefined;
}

function buildTestSessions(otherSessionRevoked: boolean) {
  return [
    {
      id: "01945000-0000-7000-8000-000000000010",
      userAgent: "Desktop Chrome",
      createdAt: "2026-12-14T10:00:00.000Z",
      updatedAt: "2026-12-14T10:00:00.000Z",
      expiresAt: "2027-01-13T10:00:00.000Z",
      current: true,
    },
    ...(otherSessionRevoked
      ? []
      : [
          {
            id: "01945000-0000-7000-8000-000000000011",
            userAgent: "Phone Safari",
            createdAt: "2026-12-13T10:00:00.000Z",
            updatedAt: "2026-12-13T10:00:00.000Z",
            expiresAt: "2027-01-12T10:00:00.000Z",
            current: false,
          },
        ]),
  ];
}

function handleAccountCall(pathname: string, state: ApiState): unknown {
  if (pathname === "/api/rpc/auth/listSessions") {
    return { json: { sessions: buildTestSessions(state.otherSessionRevoked) } };
  }
  if (pathname === "/api/rpc/auth/revokeOtherSessions") {
    state.otherSessionRevoked = true;
    return { json: { revokedCount: 1 } };
  }
  if (pathname === "/api/rpc/account/requestExport") {
    state.latestExport = {
      id: "01945000-0000-7000-8000-000000000020",
      status: "pending",
      requestedAt: "2026-12-14T10:00:00.000Z",
      completedAt: null,
      expiresAt: null,
    };
    return { json: state.latestExport };
  }
  if (pathname === "/api/rpc/account/getExportStatus") {
    return { json: state.latestExport };
  }
  if (
    pathname === "/api/rpc/account/requestDeletion" &&
    state.session !== null
  ) {
    state.session = {
      ...state.session,
      deletionScheduledFor: "2026-12-28T10:00:00.000Z",
    };
    return {
      json: { deletionScheduledFor: state.session.deletionScheduledFor },
    };
  }
  if (pathname === "/api/rpc/account/reactivate" && state.session !== null) {
    state.session = { ...state.session, deletionScheduledFor: null };
    return { json: state.session };
  }
  return { json: {} };
}

async function installApiRoutes(
  page: Page,
  webOrigin: string,
  initialSession: TestSession | null = null,
): Promise<void> {
  const state: ApiState = {
    session: initialSession,
    savedSession: initialSession,
    latestExport: null,
    otherSessionRevoked: false,
  };
  await page.route("**/api/**", async (route) => {
    const corsHeaders = {
      "access-control-allow-origin": webOrigin,
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "content-type, cf-turnstile-response",
      "access-control-allow-methods": "GET, POST, OPTIONS",
    };
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: HTTP_OK, headers: corsHeaders });
      return;
    }
    const pathname = new URL(route.request().url()).pathname;
    const payload =
      handleOnboardingCall(pathname, state) ??
      handleAccountCall(pathname, state);
    await route.fulfill({
      status: HTTP_OK,
      contentType: "application/json",
      headers: corsHeaders,
      body: JSON.stringify(payload),
    });
  });
}

let webServer: Server | undefined;
let webBaseUrl = "";

test.beforeAll(async () => {
  const started = await startWebServer();
  webServer = started.server;
  webBaseUrl = started.baseUrl;
});

test.afterAll(async () => {
  await new Promise<void>((resolveClose) => {
    if (webServer === undefined) {
      resolveClose();
      return;
    }
    webServer.close(() => resolveClose());
  });
});

async function runSignUpAndOnboarding(page: Page): Promise<void> {
  await page.goto(`${webBaseUrl}/sign-up`);
  await page.getByLabel("Full name").fill("Asha");
  await page.getByLabel("Email address").fill("asha@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("my-unique-passphrase-2026");
  await page.getByLabel(/18 years old/u).check();
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/onboarding$/u);
  await page.getByLabel("Page title").fill("Asha Studio");
  await page.getByLabel("Your page handle").fill("asha");
  await expect(page.getByText("Available")).toBeVisible();
  await page.getByRole("button", { name: "Create page and continue" }).click();

  await expect(
    page.getByRole("heading", { name: "Theme preset" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Theme preset" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(
    page.getByRole("heading", { name: "First links & blocks" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(
    page.getByRole("heading", { name: "Subscribe & publish" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Go to dashboard" }).click();
  await expect(page).toHaveURL(/\/$/u);
}

test("sign-up, onboarding, sign-in, session management, export, soft-delete and reactivate", async ({
  page,
}, testInfo) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });
  await installApiRoutes(page, webBaseUrl);
  await runSignUpAndOnboarding(page);

  if (testInfo.project.name === "mobile") {
    await page.getByRole("button", { name: "Open navigation" }).click();
  }
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/u);
  await page.getByLabel("Email address").fill("asha@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("my-unique-passphrase-2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/$/u);

  if (testInfo.project.name === "mobile") {
    await page.getByRole("button", { name: "Open navigation" }).click();
  }
  await page.getByRole("link", { name: "Account settings" }).click();
  await expect(page).toHaveURL(/\/settings$/u);

  await page.getByRole("tab", { name: "Security" }).click();
  await expect(page.getByText("Phone Safari")).toBeVisible();
  await page
    .getByRole("button", { name: "Sign out all other devices" })
    .click();
  await expect(page.getByText("Phone Safari")).toBeHidden();

  await page.getByRole("tab", { name: "Data and privacy" }).click();
  await page.getByRole("button", { name: "Request data export" }).click();
  await expect(page.getByText(/Queued/u)).toBeVisible();

  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByLabel(/Type DELETE to confirm/u).fill("DELETE");
  await page.getByRole("button", { name: "Schedule account deletion" }).click();
  await expect(page).toHaveURL(/\/reactivate$/u);
  await page.getByRole("button", { name: "Reactivate account" }).click();
  await expect(page).toHaveURL(/\/$/u);
  expect(pageErrors).toEqual([]);
});

test("post-OAuth unconsented session blocks dashboard until consent is accepted", async ({
  page,
}) => {
  await installApiRoutes(page, webBaseUrl, defaultSession(true));
  await page.goto(`${webBaseUrl}/`);
  await expect(page).toHaveURL(/\/consent$/u);
  await page.getByLabel(/18 years old/u).check();
  await page.getByRole("button", { name: "Confirm and continue" }).click();
  await expect(page).toHaveURL(/\/onboarding$/u);
});

test("dashboard shell shows implemented nav, route titles and not-found", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Desktop sidebar assertion");
  await installApiRoutes(page, webBaseUrl, completedSession());
  await page.goto(`${webBaseUrl}/`);

  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  await expect(nav.getByRole("link")).toHaveText([
    "Home",
    "Pages",
    "Media",
    "Account settings",
  ]);
  await expect(nav.getByRole("link", { name: "Onboarding" })).toHaveCount(0);
  await expect(page).toHaveTitle("Home · Splashh");
  await expect(
    page.getByRole("heading", { level: 1, name: "Welcome to Splashh" }),
  ).toBeVisible();

  await nav.getByRole("link", { name: "Account settings" }).click();
  await expect(page).toHaveURL(/\/settings$/u);
  await expect(page).toHaveTitle("Account settings · Splashh");
  await expect(
    page.getByRole("heading", { level: 1, name: "Account settings" }),
  ).toBeVisible();

  await page.goto(`${webBaseUrl}/does-not-exist`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Page not found" }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Page not found · Splashh");
});

test("mobile drawer opens, restores focus on Escape and closes on navigation", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Mobile drawer assertion");
  await installApiRoutes(page, webBaseUrl, completedSession());
  await page.goto(`${webBaseUrl}/`);

  const trigger = page.getByRole("button", { name: "Open navigation" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Primary navigation" });
  await expect(dialog).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await dialog.getByRole("link", { name: "Account settings" }).click();
  await expect(page).toHaveURL(/\/settings$/u);
  await expect(dialog).toBeHidden();
});
