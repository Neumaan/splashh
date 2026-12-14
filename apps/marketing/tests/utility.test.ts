import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import enCatalog from "../src/messages/en.json";
import { marketingTranslator } from "../src/lib/i18n";
import {
  isUtilityState,
  UTILITY_STATE_COPY,
  UTILITY_STATES,
  UTILITY_TONE_TEXT_CLASSES,
  utilityToneTextClass,
  type UtilityState,
  type UtilityTone,
} from "../src/lib/utility";

/**
 * Behaviours under test — neutral public utility template (T05.08, D218, D221):
 *
 * 1. The five source-ticket result states (`success`, `expired`, `used`,
 *    `error`, `rateLimited`) each map to distinct, non-empty catalog copy, and
 *    the state guard accepts only those values.
 * 2. Each state selects an intentional tone whose class references a shared
 *    `@theme` token, never a literal colour.
 * 3. `UtilityLayout.astro` is a lightweight standalone shell: it binds config
 *    language/direction, owns one `<main>`, ships **zero client JavaScript**,
 *    and imports neither the marketing shell nor the creator theme/branding
 *    (D218).
 * 4. `UtilityState.astro` renders catalog copy and token tone classes with no
 *    literal colour and no client JavaScript.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Real-device/zoom and rendered axe coverage belong to the consuming flows
 *   (Specs 9–12), which add the page and its Playwright flow; the Astro build
 *   cannot run on this AVX-only host (recorded in the Spec 5 environment note).
 */

const UTILITY_LAYOUT_PATH = fileURLToPath(
  new URL("../src/layouts/UtilityLayout.astro", import.meta.url),
);
const UTILITY_STATE_PATH = fileURLToPath(
  new URL("../src/components/UtilityState.astro", import.meta.url),
);

const HEX_PATTERN = /#[0-9a-fA-F]{3,8}\b/u;

describe("utility states and catalog copy", () => {
  it("recognizes only the five supported result states", () => {
    for (const state of UTILITY_STATES) {
      expect(isUtilityState(state)).toBe(true);
    }
    expect(isUtilityState("successful")).toBe(false);
    expect(isUtilityState("expired-link")).toBe(false);
    expect(isUtilityState("")).toBe(false);
    expect(UTILITY_STATES).toHaveLength(5);
  });

  it("points every state at its own catalog keys", () => {
    for (const state of UTILITY_STATES) {
      const copy = UTILITY_STATE_COPY[state];
      expect(copy.labelKey).toBe(`utility.states.${state}.label`);
      expect(copy.titleKey).toBe(`utility.states.${state}.title`);
      expect(copy.descriptionKey).toBe(`utility.states.${state}.description`);
    }
  });

  it("has distinct, non-empty label/title/description copy per state", () => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const state of UTILITY_STATES) {
      const entry = enCatalog.utility.states[state];
      expect(entry.label.trim()).not.toBe("");
      expect(entry.title.trim()).not.toBe("");
      expect(entry.description.trim()).not.toBe("");
      titles.add(entry.title);
      descriptions.add(entry.description);
    }
    expect(titles.size).toBe(UTILITY_STATES.length);
    expect(descriptions.size).toBe(UTILITY_STATES.length);
  });

  it("resolves through the shared translator for concrete keys", () => {
    expect(marketingTranslator.format("utility.states.expired.title")).toBe(
      "This link has expired",
    );
    expect(marketingTranslator.format("utility.actions.returnHome")).toBe(
      "Back to home",
    );
    expect(marketingTranslator.format("utility.footer.reportLabel")).toBe(
      "Report this page",
    );
  });
});

describe("utility tones", () => {
  const expectedTone: Readonly<Record<UtilityState, UtilityTone>> = {
    success: "good",
    expired: "warn",
    used: "neutral",
    error: "danger",
    rateLimited: "caution",
  };

  it("maps each state to its intended tone", () => {
    for (const state of UTILITY_STATES) {
      expect(UTILITY_STATE_COPY[state].tone).toBe(expectedTone[state]);
    }
  });

  it("uses token-backed text classes and no literal colour", () => {
    for (const tone of Object.keys(UTILITY_TONE_TEXT_CLASSES) as UtilityTone[]) {
      const className = UTILITY_TONE_TEXT_CLASSES[tone];
      expect(className.startsWith("text-")).toBe(true);
      expect(className).not.toMatch(HEX_PATTERN);
    }
    for (const state of UTILITY_STATES) {
      expect(utilityToneTextClass(state)).not.toMatch(HEX_PATTERN);
    }
  });
});

describe("utility layout source contract", () => {
  const layout = readFileSync(UTILITY_LAYOUT_PATH, "utf8");

  it("binds document language and direction from config", () => {
    expect(layout).toContain("site.languages.default");
    expect(layout).toContain("site.languages.direction");
  });

  it("ships zero client JavaScript and no creator/marketing theme", () => {
    expect(layout).not.toContain("<script");
    expect(layout).not.toContain("@saas/ui/theme");
    expect(layout).not.toContain("data-theme");
    expect(layout).not.toContain("BaseLayout");
    expect(layout).not.toContain("site.assets");
    expect(layout).not.toContain("site.theme");
  });

  it("owns one main landmark, a skip link and the shared styles", () => {
    expect(layout).toContain('id="main-content"');
    expect(layout).toContain('href="#main-content"');
    expect(layout).toContain("../styles/global.css");
  });

  it("renders legal/report links only from supplied slots, never a literal URL", () => {
    expect(layout).toContain("legalLinks.map");
    expect(layout).toContain("reportHref");
    expect(layout).not.toMatch(/href="https?:/u);
  });
});

describe("utility state component source contract", () => {
  const component = readFileSync(UTILITY_STATE_PATH, "utf8");

  it("renders catalog copy and token tone classes with no literal colour", () => {
    expect(component).toContain("UTILITY_STATE_COPY");
    expect(component).toContain("utilityToneTextClass");
    expect(component).not.toMatch(HEX_PATTERN);
  });

  it("adds no client JavaScript", () => {
    expect(component).not.toContain("<script");
  });
});