import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { site } from "@saas/config/site";
import { build } from "astro";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Behaviours under test - minimal Astro rendering through `@saas/i18n` (T05.15):
 *
 * 1. An isolated fixture Astro application (test-only pages/copy under
 *    `tests/fixtures/i18n`) compiles the package-root `@saas/i18n` API and
 *    renders ICU interpolation, plurals, rich-text slots, and config-driven
 *    `Intl` formatting to static HTML.
 * 2. Script-like interpolated values stay escaped text in Astro markup, and
 *    rich-text slots render caller-supplied elements without raw HTML sinks.
 * 3. Two independent translators with different fixture locales render side by
 *    side in one page without a global mutable request locale; a fresh English
 *    translator rendered after the pseudo translator still resolves English,
 *    while runtime `site.languages` stays English-only.
 * 4. The fixture never adds production routes under `apps/marketing/src/pages`,
 *    including nested files or route directories.
 */

const FIXTURE_ROOT = fileURLToPath(
  new URL("./fixtures/i18n/", import.meta.url),
);
const FIXTURE_DIST = new URL("./fixtures/i18n/dist/", import.meta.url);
const FIXTURE_INDEX = fileURLToPath(new URL("index.html", FIXTURE_DIST));
const PRODUCTION_PAGES = fileURLToPath(
  new URL("../src/pages/", import.meta.url),
);

const BUILD_TIMEOUT_MS = 120_000;

let fixtureHtml = "";

interface ExtractedElement {
  readonly html: string;
  readonly content: string;
}

function findElement(
  source: string,
  tag: string,
  attribute: string,
  value: string,
): ExtractedElement {
  const pattern = new RegExp(
    `<${tag}[^>]*${attribute}="${value}"[^>]*>([\\s\\S]*?)</${tag}>`,
    "u",
  );
  const match = pattern.exec(source);
  if (match?.[0] === undefined || match[1] === undefined) {
    throw new Error(`Missing rendered ${tag} with ${attribute}="${value}".`);
  }
  return { html: match[0], content: match[1] };
}

function extractBlock(variant: string): string {
  return findElement(fixtureHtml, "article", "data-fixture-message", variant)
    .html;
}

function extractMessage(block: string, message: string): string {
  return findElement(block, "p", "data-message", message).content;
}

function extractFormatter(name: string): string {
  return findElement(fixtureHtml, "p", "data-formatter", name).content.trim();
}

function listProductionPagePaths(root: string, prefix = ""): string[] {
  const directory = prefix === "" ? root : join(root, prefix);
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const relativePath = prefix === "" ? entry.name : join(prefix, entry.name);
    const normalizedPath = relativePath.replaceAll("\\", "/");
    return entry.isDirectory()
      ? [`${normalizedPath}/`, ...listProductionPagePaths(root, relativePath)]
      : [normalizedPath];
  });
}

beforeAll(async () => {
  await build({ root: FIXTURE_ROOT, logLevel: "silent" });
  fixtureHtml = readFileSync(FIXTURE_INDEX, "utf8");
}, BUILD_TIMEOUT_MS);

describe("minimal Astro rendering through @saas/i18n", () => {
  it("renders fixture-owned ICU messages, rich slots, and Intl formatting", () => {
    const english = extractBlock("english-plural");
    expect(english).toContain('data-locale="en"');
    expect(extractMessage(english, "greeting").trim()).toBe(
      "Fixture greeting for Meera.",
    );
    expect(extractMessage(english, "subscribers").trim()).toBe(
      "2 fixture subscribers",
    );
    const consent = extractMessage(english, "consent");
    expect(consent).toContain("Accept the");
    expect(consent).toContain('<a href="/fixture-terms">fixture terms</a>');
    expect(consent).toContain("for Fixture Product.");
  });

  it("escapes script-like values while keeping rich-text slots as caller elements", () => {
    const escaped = extractBlock("english-escaped");

    expect(extractMessage(escaped, "subscribers").trim()).toBe(
      "1 fixture subscriber",
    );
    const consent = extractMessage(escaped, "consent");
    expect(consent).not.toContain('<script>alert("fixture")</script>');
    expect(consent).toContain("&lt;script&gt;");
    expect(consent).toContain('<a href="/fixture-terms">fixture terms</a>');
  });

  it("renders independent translators side by side without global request locale state", () => {
    const englishBeforePseudo = extractBlock("english-plural");
    const pseudo = extractBlock("pseudo");
    const englishAfterPseudo = extractBlock("english-after-pseudo");

    expect(englishBeforePseudo).toContain('data-locale="en"');
    expect(pseudo).toContain('data-locale="en-XA"');
    expect(englishAfterPseudo).toContain('data-locale="en"');
    expect(fixtureHtml.indexOf('data-fixture-message="pseudo"')).toBeLessThan(
      fixtureHtml.indexOf('data-fixture-message="english-after-pseudo"'),
    );

    expect(extractMessage(englishBeforePseudo, "greeting").trim()).toBe(
      "Fixture greeting for Meera.",
    );
    const pseudoGreeting = extractMessage(pseudo, "greeting").trim();
    expect(pseudoGreeting.startsWith("[")).toBe(true);
    expect(pseudoGreeting).not.toBe("Fixture greeting for Meera.");
    expect(pseudoGreeting).toContain("Meera");
    expect(extractMessage(pseudo, "subscribers").trim()).not.toBe(
      "2 fixture subscribers",
    );
    expect(extractMessage(pseudo, "consent")).toContain(
      '<a href="/fixture-terms">',
    );

    // A fresh English translator rendered after the pseudo translator still
    // resolves English without any global mutable request locale.
    expect(extractMessage(englishAfterPseudo, "greeting").trim()).toBe(
      "Fixture greeting for Meera.",
    );
    expect(extractMessage(englishAfterPseudo, "subscribers").trim()).toBe(
      "2 fixture subscribers",
    );
    expect(extractMessage(englishAfterPseudo, "consent")).toContain(
      '<a href="/fixture-terms">fixture terms</a>',
    );
  });

  it("matches explicit en-US Intl formatting in Astro output", () => {
    expect(extractFormatter("number")).toBe("12,480");
    expect(extractFormatter("date")).toBe("Dec 15, 2026");
    expect(extractFormatter("plural")).toBe("other");
  });

  it("keeps runtime language policy English-only and production routes untouched", () => {
    expect(site.languages).toStrictEqual({
      default: "en",
      supported: ["en"],
      formattingLocale: "en-US",
      direction: "ltr",
    });
    expect(fixtureHtml).toContain(
      `<html lang="${site.languages.default}" dir="${site.languages.direction}">`,
    );
    expect(listProductionPagePaths(PRODUCTION_PAGES).toSorted()).toStrictEqual([
      "404.astro",
      "500.astro",
      "@[slug].astro",
      "index.astro",
      "report.astro",
    ]);
  });
});
