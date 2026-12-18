/**
 * Behaviors under test — Production bundle exclusion & D223 budget ceilings:
 *
 * 1. A real Vite production build (`import.meta.env.DEV === false`) completely
 *    eliminates the dev-gallery route, chunk, and copy from the output bundle.
 * 2. Cold-route initial JS (gzipped) stays <= `limits.budgets.initialDashboardJsKib` (250 KiB).
 * 3. Cold-route initial CSS (gzipped) stays <= `limits.budgets.initialCssKib` (50 KiB).
 * 4. Emitted compressed web font assets stay <= `limits.budgets.initialFontsKib` (200 KiB).
 *
 * Skipped checklist items from testing SKILL.md:
 * - Database, auth, and user interaction checks do not apply to static
 *   production build verification.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

import { limits } from "@saas/config/limits";
import { afterAll, describe, expect, it } from "vitest";

import { DEV_GALLERY_COPY } from "../src/lib/dev-gallery-copy";

const WEB_ROOT = resolve(import.meta.dirname, "..");
const REPO_ROOT = resolve(WEB_ROOT, "../..");
// Run Vite through the current Node binary: the `node_modules/.bin` shims are
// POSIX shell scripts (and Windows cannot spawn `.cmd` shims without a shell),
// so a direct Node invocation is the only cross-platform launcher.
const VITE_BIN = join(WEB_ROOT, "node_modules/vite/bin/vite.js");
const GZIP_LEVEL = 9;

const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

function extractEntryAssets(html: string): {
  readonly scripts: readonly string[];
  readonly styles: readonly string[];
} {
  const scripts: string[] = [];
  const styles: string[] = [];

  for (const match of html.matchAll(
    /<script[^>]+src=["']([^"']+)["'][^>]*>/gu,
  )) {
    const src = match[1];
    if (src !== undefined) {
      scripts.push(src.replace(/^\//u, ""));
    }
  }
  for (const match of html.matchAll(
    /<link[^>]+rel=["']modulepreload["'][^>]+href=["']([^"']+)["'][^>]*>/gu,
  )) {
    const href = match[1];
    if (href !== undefined) {
      scripts.push(href.replace(/^\//u, ""));
    }
  }
  for (const match of html.matchAll(
    /<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+)["'][^>]*>/gu,
  )) {
    const href = match[1];
    if (href !== undefined) {
      styles.push(href.replace(/^\//u, ""));
    }
  }

  return {
    scripts: [...new Set(scripts)],
    styles: [...new Set(styles)],
  };
}

describe("@saas/web production build gates", () => {
  it("excludes dev-gallery completely and meets D223 initial cold-route budgets", () => {
    const outDir = mkdtempSync(join(tmpdir(), "saas-web-prod-"));
    tempDirs.push(outDir);

    const buildEnv: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: "production",
    };
    delete buildEnv["VITEST"];

    execFileSync(
      process.execPath,
      [
        VITE_BIN,
        "build",
        WEB_ROOT,
        "--outDir",
        outDir,
        "--emptyOutDir",
        "--sourcemap",
        "false",
        "--logLevel",
        "silent",
      ],
      {
        cwd: REPO_ROOT,
        env: buildEnv,
      },
    );

    const allFiles = walkFiles(outDir);
    const assetFiles = allFiles.filter(
      (file) =>
        file.endsWith(".js") || file.endsWith(".css") || file.endsWith(".html"),
    );
    expect(assetFiles.length).toBeGreaterThan(0);

    for (const file of allFiles) {
      expect(file.toLowerCase()).not.toContain("dev-gallery");
    }
    for (const file of assetFiles) {
      const content = readFileSync(file, "utf8");
      expect(content, `Leak in ${file}`).not.toContain("/dev-gallery");
      expect(content, `Leak in ${file}`).not.toContain("DevGalleryPage");
      expect(content, `Leak in ${file}`).not.toContain(
        DEV_GALLERY_COPY.devOnlyNoticeBody,
      );
    }

    const indexHtml = readFileSync(join(outDir, "index.html"), "utf8");
    const { scripts, styles } = extractEntryAssets(indexHtml);
    expect(scripts.length).toBeGreaterThan(0);
    expect(styles.length).toBeGreaterThan(0);

    const jsGzipBytes = scripts.reduce(
      (sum, rel) =>
        sum +
        gzipSync(readFileSync(join(outDir, rel)), { level: GZIP_LEVEL })
          .byteLength,
      0,
    );
    const cssGzipBytes = styles.reduce(
      (sum, rel) =>
        sum +
        gzipSync(readFileSync(join(outDir, rel)), { level: GZIP_LEVEL })
          .byteLength,
      0,
    );
    const fontBytes = allFiles
      .filter((file) => file.endsWith(".woff2"))
      .reduce((sum, file) => sum + readFileSync(file).byteLength, 0);

    expect(jsGzipBytes).toBeLessThanOrEqual(
      limits.budgets.initialDashboardJsKib * limits.budgets.kibBytes,
    );
    expect(cssGzipBytes).toBeLessThanOrEqual(
      limits.budgets.initialCssKib * limits.budgets.kibBytes,
    );
    expect(fontBytes).toBeLessThanOrEqual(
      limits.budgets.initialFontsKib * limits.budgets.kibBytes,
    );
  });
});
