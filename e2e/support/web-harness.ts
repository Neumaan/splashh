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

export function buildRpcPayload(
  pathname: string,
  session: TestSession | null,
): unknown {
  if (pathname === "/api/rpc/auth/session") {
    return { json: session };
  }
  if (pathname === "/api/rpc/auth/listSessions") {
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
  if (pathname === "/api/rpc/account/getExportStatus") {
    return { json: null };
  }
  if (pathname === "/api/rpc/slug/checkAvailability") {
    return { json: { available: true } };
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
  return { json: {} };
}

export async function installWebApiRoutes(
  page: Page,
  webOrigin: string,
  initialSession: TestSession | null = null,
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
    const payload = buildRpcPayload(pathname, initialSession);
    await route.fulfill({
      status: HTTP_OK,
      contentType: "application/json",
      headers: corsHeaders,
      body: JSON.stringify(payload),
    });
  });
}
