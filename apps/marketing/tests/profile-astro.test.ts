// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import {
  curatedFontFamilies,
  curatedFontFaces,
  curatedFontLicenceId,
  curatedFontLicenceRecords,
} from "@saas/config/fonts";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { build } from "astro";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Build/artifact contract for the public profile fixture (Spec 7, T07.01,
 * D223): the fixture compiles the production profile layout, renderer
 * registry, embed activation and beacon. The built profile HTML is escaped,
 * script-free except for same-origin external assets, and the complete
 * production beacon asset (including generated wrappers) stays within the
 * 1024-byte gzip ceiling. The public host's font delivery (T08.03, CUS-03)
 * is self-hosted and licence-recorded: the emitted subset files measure the
 * bytes the curated registry counts against D223's initial-font ceiling.
 */

const FIXTURE_ROOT = fileURLToPath(
  new URL("./fixtures/profile/", import.meta.url),
);
const FIXTURE_DIST = join(FIXTURE_ROOT, "dist");
const PUBLIC_ROOT = fileURLToPath(new URL("../public/", import.meta.url));
const BUILD_TIMEOUT_MS = 120_000;

let html = "";
let scriptSources: string[] = [];

beforeAll(async () => {
  await build({ root: FIXTURE_ROOT, logLevel: "silent" });
  html = readFileSync(join(FIXTURE_DIST, "@asha", "index.html"), "utf8");
  scriptSources = [
    ...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gu),
  ].map((match) => match[1] ?? "");
}, BUILD_TIMEOUT_MS);

describe("built public profile HTML artifact", () => {
  it("renders the escaped profile, split layout and fail-closed embeds", () => {
    expect(html).toContain('class="spr-profile-name"');
    expect(html).toContain(
      'class="spr-page spr-width-fluid spr-layout-split spr-content-center"',
    );
    expect(html).toContain("Asha &lt;script&gt;");
    expect(html).toContain("Sound designer &lt;img src=x onerror=");
    expect(html).toContain("Selected work &lt;script&gt;");
    expect(html).not.toContain("<script>window.profileXss");
    expect(html).not.toContain('src="x" onerror=');
    expect(html).not.toContain("Hidden draft block");
    expect(html).toContain('data-consent="denied"');
    expect(html).toContain('data-embed-activation=""');
    expect(html).toContain('data-provider="youtube"');
    expect(html).toContain('data-provider="apple-music"');
    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("spr-embed-placeholder");
  });

  it("loads only same-origin external module scripts and no marketing shell", () => {
    expect(html).not.toMatch(/<script\b[^>]*\bis:inline\b/u);
    expect(scriptSources.length).toBeGreaterThan(0);
    for (const attributes of scriptSources) {
      expect(attributes).toContain('type="module"');
      expect(attributes).toMatch(/src="\/_astro\/[^"]+\.js"/u);
      expect(attributes).not.toContain("http://");
      expect(attributes).not.toContain("https://");
      expect(attributes).not.toContain("sentry");
    }
    expect(html).not.toContain("client.C0ADiuoh.js");
    expect(html).not.toContain("sentry-browser");
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("script-src 'self'");
    expect(html).not.toContain("frame-src");
    expect(html).not.toContain("Set-Cookie");
    expect(html).not.toContain("Vary");
  });

  it("keeps the complete production beacon asset within the 1024 gzip-byte budget", () => {
    const assetDir = join(FIXTURE_DIST, "_astro");
    const jsFiles = readdirSync(assetDir).filter((name) =>
      name.endsWith(".js"),
    );
    const beaconFiles = jsFiles.filter((name) =>
      readFileSync(join(assetDir, name), "utf8").includes(
        "data-profile-beacon",
      ),
    );
    expect(beaconFiles).toHaveLength(1);
    const beaconName = beaconFiles[0];
    expect(beaconName).toBeDefined();
    if (beaconName === undefined) {
      return;
    }
    const beacon = readFileSync(join(assetDir, beaconName), "utf8");
    const gzipBytes = gzipSync(Buffer.from(beacon, "utf8"), {
      level: 9,
    }).length;
    expect(gzipBytes).toBeLessThanOrEqual(
      limits.publicBeacon.maxScriptGzipBytes,
    );
    expect(limits.publicBeacon.maxScriptGzipBytes).toBe(1024);
    // No runtime dependencies or transitive chunks: the complete beacon is
    // one self-contained first-party module asset.
    expect(beacon).not.toMatch(/\bimport\s/u);
    expect(beacon).not.toMatch(/\brequire\s*\(/u);
    expect(beacon).not.toMatch(/https?:\/\//u);
    expect(beacon).not.toMatch(
      /\b(localStorage|sessionStorage|document\.cookie)\b/u,
    );
    expect(beacon).toContain("keepalive");
    expect(beacon).toMatch(/credentials:\s*[`"']omit[`"']/u);
    expect(beacon).toContain("visibilityState");
    expect(beacon).toContain("prerendering");
    expect(beacon).toContain("prerenderingchange");
    expect(beacon).toContain("pageshow");
    expect(html).toContain(`src="/_astro/${beaconName}"`);
    const emittedBeaconScripts = scriptSources.filter((attributes) =>
      attributes.includes(beaconName),
    );
    expect(emittedBeaconScripts).toHaveLength(1);
  });

  it("keeps the report control in the profile footer outside the creator surface", () => {
    const controlIndex = html.indexOf("data-report-control");
    const profileSurfaceIndex = html.indexOf('class="spr-page');
    expect(profileSurfaceIndex).toBeGreaterThan(-1);
    expect(controlIndex).toBeGreaterThan(profileSurfaceIndex);
    expect(html).toContain(`href="${routes.marketing.report("asha")}"`);
    expect(html).toContain("Report this page");
  });

  it("emits renderer CSS after the shared tokens so the split and theme seams work", () => {
    const cssFiles = readdirSync(join(FIXTURE_DIST, "_astro")).filter((name) =>
      name.endsWith(".css"),
    );
    expect(cssFiles.length).toBeGreaterThan(0);
    const css = cssFiles
      .map((name) => readFileSync(join(FIXTURE_DIST, "_astro", name), "utf8"))
      .join("\n");
    expect(css).toContain(".spr-page.spr-layout-split");
    expect(css).toContain("--spr-theme-bg");
    expect(css).toContain("--spr-theme-surface");
    expect(css).toContain("--color-bg:");
    const tokensIndex = css.indexOf("--color-bg:");
    const rendererIndex = css.indexOf(".spr-page.spr-layout-split");
    expect(tokensIndex).toBeGreaterThanOrEqual(0);
    expect(rendererIndex).toBeGreaterThan(tokensIndex);
  });

  it("measures the emitted self-hosted font subsets against the curated registry (T08.03)", () => {
    const assetDir = join(FIXTURE_DIST, "_astro");
    const css = readdirSync(assetDir)
      .filter((name) => name.endsWith(".css"))
      .map((name) => readFileSync(join(assetDir, name), "utf8"))
      .join("\n");
    expect(curatedFontFaces.length).toBeGreaterThan(0);
    for (const face of curatedFontFaces) {
      // The shipped files keep their subset naming: <family>-<subset>-wght-normal.<hash>.woff2
      const emitted = readdirSync(assetDir).filter((name) =>
        new RegExp(
          `^${face.family}-${face.subset}-wght-normal\\.[^.]+\\.woff2$`,
        ).test(name),
      );
      expect(
        emitted,
        `exactly one emitted ${face.family} ${face.subset} subset`,
      ).toHaveLength(1);
      const fileName = emitted[0];
      if (fileName === undefined) {
        continue;
      }
      // The measured delivered bytes must equal the registry value the
      // cold-load budget counts (D223), not an estimate.
      const measured = readFileSync(join(assetDir, fileName)).byteLength;
      expect(measured, `${fileName} bytes`).toBe(face.byteLength);
      // The @font-face rule that fetches the file registers it under the
      // family name the theme's font stacks reference.
      expect(css).toContain(`font-family:${face.familyName}`);
      expect(css).toContain(fileName);
      expect(css).not.toMatch(/https?:\/\/[^"']*\.woff2/u);
    }
    // The pairing's measured cold load stays inside D223's ceiling.
    const pairingBytes = curatedFontFaces
      .filter((face) => face.subset === "latin")
      .reduce((total, face) => total + face.byteLength, 0);
    expect(
      pairingBytes,
      "the platform pairing must fit the initial font ceiling",
    ).toBeLessThanOrEqual(limits.budgets.initialFontsKib * 1024);
  });

  it("serves every shipped family's licence record at its declared path (T08.03)", () => {
    expect(curatedFontLicenceId).toBe("OFL-1.1");
    for (const family of curatedFontFamilies) {
      const record = curatedFontLicenceRecords[family.key];
      expect(record.licenceId).toBe("OFL-1.1");
      if (!family.delivered) {
        // Records for families whose files have not shipped yet (O-S8-06)
        // must not claim a public licence document in this checkout.
        expect(() =>
          readFileSync(join(PUBLIC_ROOT, record.documentPath)),
        ).toThrow();
        continue;
      }
      const licence = readFileSync(
        join(PUBLIC_ROOT, record.documentPath),
        "utf8",
      );
      expect(licence).toContain("SIL Open Font License, Version 1.1");
      expect(licence).toContain(family.name);
      expect(record.documentPath.startsWith("/licenses/fonts/")).toBe(true);
    }
  });
});

describe("built visitor-local scene artifact (T08.02)", () => {
  let sceneHtml = "";

  beforeAll(() => {
    sceneHtml = readFileSync(
      join(FIXTURE_DIST, "@sunset", "index.html"),
      "utf8",
    );
  });

  it("declares the static Day fallback with both scene phase rules", () => {
    // Cached HTML is visitor-independent: the declared phase is always the
    // Day fallback, and both phase rules ship so the script only flips the
    // attribute.
    expect(sceneHtml).toContain('data-spr-scene="day"');
    expect(sceneHtml).toContain('data-spr-scene-timing="visitor-local"');
    expect(sceneHtml).toContain('data-spr-scene-day-start="6"');
    expect(sceneHtml).toContain('data-spr-scene-day-end="18"');
    expect(sceneHtml).toContain(
      '[data-spr-scene="day"]{--spr-theme-backdrop:#f0eff8}',
    );
    expect(sceneHtml).toContain(
      '[data-spr-scene="night"]{--spr-theme-backdrop:#0f0b1f}',
    );
    // The scene page carries no page-visibility window, and the asha page
    // stays scene-free.
    expect(html).not.toContain("data-spr-scene");
  });

  it("loads only same-origin external module scripts on the scene page", () => {
    const sceneScriptTags = [
      ...sceneHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gu),
    ].map((match) => match[1] ?? "");
    // The scene page carries the beacon, the embed activation and the scene
    // timing script — all processed external first-party modules.
    expect(sceneScriptTags.length).toBeGreaterThanOrEqual(3);
    for (const attributes of sceneScriptTags) {
      expect(attributes).not.toMatch(/\bis:inline\b/u);
      expect(attributes).toContain('type="module"');
      expect(attributes).toMatch(/src="\/_astro\/[^"]+\.js"/u);
      expect(attributes).not.toContain("http://");
      expect(attributes).not.toContain("https://");
    }
  });

  it("keeps the complete production scene script within the 1024 gzip budget", () => {
    const assetDir = join(FIXTURE_DIST, "_astro");
    const jsFiles = readdirSync(assetDir).filter((name) =>
      name.endsWith(".js"),
    );
    const sceneFiles = jsFiles.filter((name) =>
      readFileSync(join(assetDir, name), "utf8").includes("sprSceneTiming"),
    );
    expect(sceneFiles).toHaveLength(1);
    const sceneName = sceneFiles[0];
    expect(sceneName).toBeDefined();
    if (sceneName === undefined) {
      return;
    }
    const sceneScript = readFileSync(join(assetDir, sceneName), "utf8");
    const gzipBytes = gzipSync(Buffer.from(sceneScript, "utf8"), {
      level: 9,
    }).length;
    expect(gzipBytes).toBeLessThanOrEqual(
      limits.publicScene.maxScriptGzipBytes,
    );
    expect(limits.publicScene.maxScriptGzipBytes).toBe(1024);
    // No runtime dependencies, transitive chunks, requests or visitor storage:
    // the complete scene switcher is one self-contained first-party module.
    expect(sceneScript).not.toMatch(/\bimport\s/u);
    expect(sceneScript).not.toMatch(/\brequire\s*\(/u);
    expect(sceneScript).not.toMatch(/\bhttps?:\/\//u);
    expect(sceneScript).not.toMatch(/\bfetch\s*\(/u);
    expect(sceneScript).not.toMatch(/\bsendBeacon\b/u);
    expect(sceneScript).not.toMatch(
      /\b(localStorage|sessionStorage|document\.cookie)\b/u,
    );
    expect(sceneScript).toContain("visibilitychange");
    expect(sceneScript).toContain("focus");
    expect(sceneScript).toContain("pageshow");
    expect(sceneScript).toContain("sprSceneDayStart");
    expect(sceneScript).toContain("sprSceneDayEnd");
    expect(sceneHtml).toContain(`src="/_astro/${sceneName}"`);
  });
});
