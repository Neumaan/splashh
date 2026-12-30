import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { extname, join, resolve } from "node:path";

import { limits } from "@saas/config/limits";
import type { Page } from "@playwright/test";

const HTTP_OK = 200;
const LOOPBACK = "127.0.0.1";
const FALLBACK_ORIGIN = "http://localhost";

export const WEB_DIST_DIR = resolve(import.meta.dirname, "../../apps/web/dist");

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

export interface TestSession {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: "creator" | "admin";
  readonly timezone: string;
  readonly twoFactorEnabled: boolean;
  readonly hasPassword: boolean;
  readonly linkedProviders: readonly ("credential" | "google")[];
  readonly onboardingStep:
    "account" | "slug" | "theme" | "links" | "publish" | "completed";
  readonly onboardingCompletedAt: string | null;
  readonly consentRequired: boolean;
  readonly deletionScheduledFor: string | null;
  readonly banned: boolean;
  readonly banReason: string | null;
  readonly freshUntil: string | null;
}

export function buildTestSession(
  overrides: Partial<TestSession> = {},
): TestSession {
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
    consentRequired: false,
    deletionScheduledFor: null,
    banned: false,
    banReason: null,
    freshUntil: "2026-12-31T00:00:00.000Z",
    ...overrides,
  };
}

export function buildCompletedSession(
  role: TestSession["role"] = "creator",
): TestSession {
  return buildTestSession({
    role,
    onboardingStep: "completed",
    onboardingCompletedAt: "2026-12-14T10:00:00.000Z",
  });
}

export interface WebDistServerOptions {
  /**
   * Test-only response overrides keyed by URL pathname. A function is read on
   * each request so an update test can publish a new release of one file.
   */
  readonly overrides?: Readonly<Record<string, string | (() => string)>>;
}

export function startWebDistServer(
  options: WebDistServerOptions = {},
): Promise<{
  server: Server;
  baseUrl: string;
}> {
  if (!existsSync(join(WEB_DIST_DIR, "index.html"))) {
    throw new Error(
      `Built web bundle not found at ${WEB_DIST_DIR}. Run pnpm --filter @saas/web build first.`,
    );
  }
  return new Promise((resolveStart) => {
    const server = createServer((req, res) => {
      const pathname = decodeURIComponent(
        new URL(req.url ?? "/", FALLBACK_ORIGIN).pathname,
      );
      const override = options.overrides?.[pathname];
      if (override !== undefined) {
        const body = typeof override === "function" ? override() : override;
        res.writeHead(HTTP_OK, {
          "content-type":
            MIME_TYPES[extname(pathname)] ?? "application/octet-stream",
          "cache-control": "no-store",
          "access-control-allow-origin": "*",
        });
        res.end(body);
        return;
      }
      const candidate = resolve(WEB_DIST_DIR, `.${pathname}`);
      const isFile = existsSync(candidate) && statSync(candidate).isFile();
      const target = isFile ? candidate : join(WEB_DIST_DIR, "index.html");
      res.writeHead(HTTP_OK, {
        "content-type":
          MIME_TYPES[extname(target)] ?? "application/octet-stream",
        "access-control-allow-origin": "*",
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

export function stopWebDistServer(server: Server | undefined): Promise<void> {
  return new Promise((resolveClose) => {
    if (server === undefined) {
      resolveClose();
      return;
    }
    server.close(() => resolveClose());
  });
}

export interface TestPageSummary {
  readonly id: string;
  readonly slug: string;
  readonly title: string | null;
  readonly status: "unpublished" | "live";
  readonly publishedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface WebDraftRecord {
  readonly document: unknown;
  readonly etag: string;
}

/**
 * Mutable API state shared across pages of one browser test: the owner's page
 * list and the conditional private-draft store (T06.03). Tests can simulate
 * remote changes, conflicts and unavailable stores through this object.
 */
export interface WebLinkPreviewFixture {
  readonly status: "ready" | "unavailable";
  readonly title: string | null;
}

export interface WebThemeSnapshotFixture {
  id: string;
  name: string;
  theme: Record<string, unknown>;
  assets: Array<{ assetId: string; ready: boolean }>;
  updatedAt: string;
}

export interface WebHarnessState {
  readonly pages: TestPageSummary[];
  readonly drafts: Map<string, WebDraftRecord>;
  readonly etagCounters: Map<string, number>;
  getDraftUnavailable: boolean;
  saveDraftForced: "conflict" | "unavailable" | null;
  readonly linkPreviewRequests: Array<{
    readonly url: string;
    readonly mode: string;
  }>;
  linkPreviewResponse: WebLinkPreviewFixture;
  /** T08.01 private theme snapshots; mutable like the other harness stores. */
  readonly themeSnapshots: WebThemeSnapshotFixture[];
}

export function createWebHarnessState(
  pages: readonly TestPageSummary[] = [],
): WebHarnessState {
  return {
    pages: [...pages],
    drafts: new Map(),
    etagCounters: new Map(),
    getDraftUnavailable: false,
    saveDraftForced: null,
    linkPreviewRequests: [],
    linkPreviewResponse: { status: "ready", title: "Fetched preview title" },
    themeSnapshots: [],
  };
}

function handleThemesSaveRpc(
  body: Record<string, unknown>,
  state: WebHarnessState,
): {
  readonly status: string;
  readonly name?: string;
  readonly snapshot?: WebThemeSnapshotFixture;
} | null {
  const name = typeof body["name"] === "string" ? body["name"] : "";
  const theme = isThemeRecord(body["theme"]) ? body["theme"] : {};
  const taken = state.themeSnapshots.find((entry) => entry.name === name);
  if (body["operation"] === "create" && taken !== undefined) {
    return { status: "name_taken", name };
  }
  if (body["operation"] === "replace") {
    const themeId = typeof body["themeId"] === "string" ? body["themeId"] : "";
    const index = state.themeSnapshots.findIndex(
      (entry) => entry.id === themeId,
    );
    if (index === -1) {
      return null;
    }
    state.themeSnapshots[index] = {
      ...state.themeSnapshots[index],
      name,
      theme,
      updatedAt: "2026-12-28T12:00:00.000Z",
    };
    return { status: "saved", snapshot: state.themeSnapshots[index] };
  }
  const created: WebThemeSnapshotFixture = {
    id: "01960000-0000-7000-8000-0000000000aa",
    name,
    theme,
    assets: [],
    updatedAt: "2026-12-28T12:00:00.000Z",
  };
  state.themeSnapshots.push(created);
  return { status: "saved", snapshot: created };
}

function handleThemesRpc(
  pathname: string,
  body: Record<string, unknown>,
  state: WebHarnessState,
): unknown {
  if (pathname === "/api/rpc/themes/list") {
    return { snapshots: state.themeSnapshots };
  }
  if (pathname === "/api/rpc/themes/get") {
    const themeId = typeof body["themeId"] === "string" ? body["themeId"] : "";
    return state.themeSnapshots.find((entry) => entry.id === themeId) ?? null;
  }
  if (pathname === "/api/rpc/themes/save") {
    return handleThemesSaveRpc(body, state);
  }
  if (pathname === "/api/rpc/themes/delete") {
    const themeId = typeof body["themeId"] === "string" ? body["themeId"] : "";
    const index = state.themeSnapshots.findIndex(
      (entry) => entry.id === themeId,
    );
    if (index === -1) {
      return null;
    }
    state.themeSnapshots.splice(index, 1);
    return { deleted: true };
  }
  return null;
}

/** Simulates another writer publishing a newer remote revision. */
export function setRemoteDraft(
  state: WebHarnessState,
  pageId: string,
  document: unknown,
): void {
  const next = (state.etagCounters.get(pageId) ?? 0) + 1;
  state.etagCounters.set(pageId, next);
  state.drafts.set(pageId, { document, etag: `etag-remote-${String(next)}` });
}

function isThemeRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRpcBody(request: {
  postDataJSON(): unknown;
}): Record<string, unknown> {
  try {
    const raw: unknown = request.postDataJSON();
    if (raw !== null && typeof raw === "object" && "json" in raw) {
      const json: unknown = raw.json;
      if (json !== null && typeof json === "object" && !Array.isArray(json)) {
        return Object.fromEntries(Object.entries(json));
      }
    }
  } catch {
    // Requests without a JSON body fall through to an empty payload.
  }
  return {};
}

function handlePagesRpc(
  pathname: string,
  body: Record<string, unknown>,
  state: WebHarnessState,
): unknown {
  if (pathname === "/api/rpc/pages/list") {
    return { pages: state.pages, nextCursor: null };
  }
  const pageId = typeof body["pageId"] === "string" ? body["pageId"] : "";
  if (pathname === "/api/rpc/pages/getDraft") {
    if (state.getDraftUnavailable) {
      return { status: "unavailable", reason: "read-failed" };
    }
    const record = state.drafts.get(pageId);
    if (record === undefined) {
      return { status: "absent" };
    }
    return { status: "present", ...record };
  }
  if (pathname === "/api/rpc/pages/saveDraft") {
    if (state.saveDraftForced === "conflict") {
      return { status: "conflict" };
    }
    if (state.saveDraftForced === "unavailable") {
      return { status: "unavailable", reason: "not-configured" };
    }
    const current = state.drafts.get(pageId);
    const baseEtag =
      typeof body["baseEtag"] === "string" ? body["baseEtag"] : undefined;
    if (
      (current === undefined && baseEtag !== undefined) ||
      (current !== undefined && baseEtag !== current.etag)
    ) {
      return { status: "conflict" };
    }
    const next = (state.etagCounters.get(pageId) ?? 0) + 1;
    state.etagCounters.set(pageId, next);
    const etag = `etag-saved-${String(next)}`;
    state.drafts.set(pageId, { document: body["document"], etag });
    return { status: "saved", etag, verified: false };
  }
  return null;
}

function handleLinksRpc(
  pathname: string,
  body: Record<string, unknown>,
  state: WebHarnessState,
): unknown {
  if (pathname !== "/api/rpc/links/preview") {
    return null;
  }
  const url = typeof body["url"] === "string" ? body["url"] : "";
  const mode = typeof body["mode"] === "string" ? body["mode"] : "";
  state.linkPreviewRequests.push({ url, mode });
  const fixture = state.linkPreviewResponse;
  if (fixture.status === "unavailable") {
    return {
      url,
      status: "unavailable",
      title: null,
      image: null,
    };
  }
  return {
    url,
    status: "ready",
    title: fixture.title,
    image: null,
  };
}

function listSessionsPayload(): unknown {
  return {
    json: {
      sessions: [
        {
          id: "01945000-0000-7000-8000-000000000010",
          userAgent: "Desktop Chrome",
          createdAt: "2026-12-14T10:00:00.000Z",
          updatedAt: "2026-12-14T10:00:00.000Z",
          expiresAt: "2027-01-13T10:00:00.000Z",
          current: true,
        },
        {
          id: "01945000-0000-7000-8000-000000000011",
          userAgent: "Phone Safari",
          createdAt: "2026-12-13T10:00:00.000Z",
          updatedAt: "2026-12-13T10:00:00.000Z",
          expiresAt: "2027-01-12T10:00:00.000Z",
          current: false,
        },
      ],
    },
  };
}

export function buildRpcPayload(
  pathname: string,
  session: TestSession | null,
  body: Record<string, unknown> = {},
  state?: WebHarnessState,
): unknown {
  if (pathname === "/api/rpc/auth/session") {
    return { json: session };
  }
  if (state !== undefined) {
    const pagesResult = handlePagesRpc(pathname, body, state);
    if (pagesResult !== null) {
      return { json: pagesResult };
    }
    const linksResult = handleLinksRpc(pathname, body, state);
    if (linksResult !== null) {
      return { json: linksResult };
    }
    const themesResult = handleThemesRpc(pathname, body, state);
    if (themesResult !== null) {
      return { json: themesResult };
    }
  }
  if (pathname === "/api/rpc/auth/listSessions") {
    return listSessionsPayload();
  }
  if (pathname === "/api/rpc/account/getExportStatus") {
    return { json: null };
  }
  if (pathname === "/api/rpc/slug/checkAvailability") {
    return { json: { available: true } };
  }
  if (
    pathname === "/api/rpc/safety/getPageStatus" ||
    pathname === "/api/rpc/safety/checkPageDestinations"
  ) {
    const pageId = typeof body["pageId"] === "string" ? body["pageId"] : "";
    return { json: { pageId, items: [] } };
  }
  const misc = handleMiscRpc(pathname, body);
  return misc === null ? { json: {} } : misc;
}

function handleMiscRpc(
  pathname: string,
  body: Record<string, unknown>,
): { readonly json: unknown } | null {
  if (pathname === "/api/rpc/safety/submitAppeal") {
    return {
      json: {
        appealId: "01945000-0000-7000-8000-000000000099",
        flagId: typeof body["flagId"] === "string" ? body["flagId"] : "",
        status: "pending",
        createdAt: "2026-12-25T10:00:00.000Z",
      },
    };
  }
  if (pathname === "/api/rpc/media/list") {
    return {
      json: {
        assets: [],
        nextCursor: null,
        usage: {
          usedBytes: 0,
          budgetBytes:
            limits.media.storageBudgetMib *
            limits.budgets.kibBytes *
            limits.budgets.kibBytes,
          assetCount: 0,
          assetCeiling: limits.media.assetCeiling,
        },
      },
    };
  }
  return null;
}

export interface WebApiRouteOptions {
  readonly state?: WebHarnessState;
}

export async function installWebApiRoutes(
  page: Page,
  webOrigin: string,
  initialSession: TestSession | null = null,
  options: WebApiRouteOptions = {},
): Promise<void> {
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
    const body =
      route.request().method() === "POST" ? readRpcBody(route.request()) : {};
    const payload = buildRpcPayload(
      pathname,
      initialSession,
      body,
      options.state,
    );
    await route.fulfill({
      status: HTTP_OK,
      contentType: "application/json",
      headers: corsHeaders,
      body: JSON.stringify(payload),
    });
  });
}
