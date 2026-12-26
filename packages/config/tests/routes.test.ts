import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { declaredPaths } from "../routes";

/**
 * A configured route and the file that serves it cannot drift. Marketing paths
 * map to files under apps/marketing/src/pages/**, app paths to route modules.
 * Only routes whose files exist are declared (D79, N3).
 */

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

function marketingFile(path: string): string {
  const segments = path.split("/").filter((part) => part !== "");
  return segments.length === 0
    ? `${ROOT}/apps/marketing/src/pages/index.astro`
    : `${ROOT}/apps/marketing/src/pages/${segments
        .map((part) => part.replace(/\{([^}]+)\}/gu, "[$1]"))
        .join("/")}.astro`;
}

function appFile(path: string): string {
  const segments = path.split("/").filter((part) => part !== "");
  return segments.length === 0
    ? `${ROOT}/apps/web/src/app.tsx`
    : `${ROOT}/apps/web/src/pages/${segments.join("/")}.tsx`;
}

describe("declared routes have files on disk", () => {
  it.each(
    Object.values(declaredPaths.marketing).map((path) => [path] as const),
  )("marketing route %s has a page file", (path) => {
    expect(existsSync(marketingFile(path)), marketingFile(path)).toBe(true);
  });

  it.each(Object.values(declaredPaths.app).map((path) => [path] as const))(
    "app route %s has a route module",
    (path) => {
      expect(existsSync(appFile(path)), appFile(path)).toBe(true);
    },
  );

  it("declares the ten Spec 3, Spec 4 and Spec 7 public API routes", () => {
    expect(Object.values(declaredPaths.api)).toEqual([
      "/health",
      "/api/rpc",
      "/api/auth",
      "/api/inngest",
      "/api/webhooks/dodo",
      "/api/webhooks/resend",
      "/api/public/pages",
      "/api/public/page-views",
      "/api/public/reports",
      "/api/public/reports/token",
    ]);
  });
});

