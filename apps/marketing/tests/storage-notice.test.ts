import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * Behaviours under test (D224, T05.09, design-system.md §§3.10, 3.29):
 *
 * 1. `StorageNotice.astro` provides the accessible `<aside>` hook with title,
 *    14px (`text-control`) description, `rounded-lg`, `420px` max width, and
 *    action slot without hardcoding Spec 15 consent copy or categories.
 * 2. Marketing components never reference undefined typography tokens such as
 *    `text-section` — every heading/wordmark class resolves in `tokens.css`.
 */

const STORAGE_NOTICE_PATH = fileURLToPath(
  new URL("../src/components/StorageNotice.astro", import.meta.url),
);
const SITE_HEADER_PATH = fileURLToPath(
  new URL("../src/components/SiteHeader.astro", import.meta.url),
);
const SITE_FOOTER_PATH = fileURLToPath(
  new URL("../src/components/SiteFooter.astro", import.meta.url),
);
const TOKENS_CSS_PATH = fileURLToPath(
  new URL("../../../packages/ui/tokens.css", import.meta.url),
);

describe("StorageNotice presentation hook and typography tokens", () => {
  it("keeps StorageNotice as a prop-driven 420px hook with no hardcoded consent policy", () => {
    const source = readFileSync(STORAGE_NOTICE_PATH, "utf8");

    expect(source).toContain("<aside");
    expect(source).toContain("aria-label={title}");
    expect(source).toContain("z-[var(--z-toast)]");
    expect(source).toContain("w-[min(420px,calc(100vw-2rem))]");
    expect(source).toContain("rounded-lg");
    expect(source).toContain("text-h2");
    expect(source).toContain("text-control");
    expect(source).toContain("<slot />");
    expect(source).not.toMatch(/accept all|necessary cookies|analytics/iu);
  });

  it("uses defined @theme typography tokens across header, footer, and notice", () => {
    const tokens = readFileSync(TOKENS_CSS_PATH, "utf8");
    expect(tokens).toContain("--text-h2:");
    expect(tokens).not.toContain("--text-section:");

    for (const path of [
      SITE_HEADER_PATH,
      SITE_FOOTER_PATH,
      STORAGE_NOTICE_PATH,
    ]) {
      const component = readFileSync(path, "utf8");
      expect(component).not.toContain("text-section");
      expect(component).toContain("text-h2");
    }
  });
});
