// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — `@saas/web` JSON i18n catalog & React setup:
 *
 * 1. `apps/web/src/messages/en.json` passes `validateCatalog` and `webCatalogValidator()`
 *    with zero issues (valid ICU syntax, non-empty strings, valid leaf types).
 * 2. Every `ErrorCode` from `@saas/errors` plus `rateLimitedWithRetry`,
 *    `quotaExceededDetails`, `validationSummary`, and `unknown` exist in `errors.*`.
 * 3. Required `feedback.*` keys and future-screen namespaces (`common`, `nav`,
 *    `shell`, `auth`, `consent`, `reactivate`, `onboarding`, `settings`, `home`,
 *    `editor`) exist without hardcoded product names, URLs, or numeric limits.
 * 4. `WebI18nProvider`, `useWebI18n`, `WebRichText`, and `createWebTranslator`
 *    format ICU messages and reject raw HTML interpolation.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { ERROR_CODES, type ErrorCode } from "@saas/errors";
import { createFormatters, isValidTimeZone, validateCatalog } from "@saas/i18n";
import { cleanup, render, screen } from "@testing-library/react";
import { createElement, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import { browserTimezone } from "../src/lib/client";
import { injectDocumentLanguage } from "../src/lib/document-shell";
import {
  WebI18nProvider,
  WebRichText,
  createWebTranslator,
  useWebI18n,
  webCatalogValidator,
} from "../src/lib/i18n";
import enCatalog from "../src/messages/en.json";
import mediaCatalog from "../src/messages/media.json";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.documentElement.lang = site.languages.default;
  document.documentElement.dir = site.languages.direction;
});

const REQUIRED_FEEDBACK_KEYS = [
  "dismissToast",
  "retry",
  "loading",
  "emptyTitle",
  "emptyDescription",
  "forbiddenTitle",
  "forbiddenDescription",
  "planLockedTitle",
  "planLockedDescription",
  "planLockedAction",
  "offlineTitle",
  "offlineDescription",
  "confirmAction",
  "cancelAction",
  "typedConfirmLabel",
  "typedConfirmHint",
  "typedConfirmPhrase",
  "dirtyTitle",
  "dirtyDescription",
  "keepEditing",
  "discardAndLeave",
  "savedToast",
] as const;

const REQUIRED_NAMESPACES = [
  "errors",
  "feedback",
  "common",
  "nav",
  "shell",
  "auth",
  "consent",
  "reactivate",
  "onboarding",
  "settings",
  "pwa",
  "home",
  "slug",
  "pages",
  "editor",
] as const;

describe("apps/web English JSON catalog", () => {
  it("passes validateCatalog and webCatalogValidator with zero issues", () => {
    const result = validateCatalog(enCatalog);
    expect(result).toStrictEqual({ valid: true, issues: [] });
    expect(validateCatalog(mediaCatalog)).toStrictEqual({
      valid: true,
      issues: [],
    });
    expect(() => webCatalogValidator()).not.toThrow();
  });

  it("includes all ErrorCode keys and required feedback and surface namespaces", () => {
    for (const ns of REQUIRED_NAMESPACES) {
      expect(Object.keys(enCatalog)).toContain(ns);
    }
    expect(Object.keys(mediaCatalog)).toContain("media");

    const errorCodes = Object.keys(ERROR_CODES).filter(
      (code): code is ErrorCode => Object.hasOwn(ERROR_CODES, code),
    );
    for (const code of errorCodes) {
      expect(typeof enCatalog.errors[code]).toBe("string");
      expect(enCatalog.errors[code].length).toBeGreaterThan(0);
    }
    expect(typeof enCatalog.errors.rateLimitedWithRetry).toBe("string");
    expect(typeof enCatalog.errors.quotaExceededDetails).toBe("string");
    expect(typeof enCatalog.errors.validationSummary).toBe("string");
    expect(typeof enCatalog.errors.unknown).toBe("string");

    for (const key of REQUIRED_FEEDBACK_KEYS) {
      expect(typeof enCatalog.feedback[key]).toBe("string");
      expect(enCatalog.feedback[key].length).toBeGreaterThan(0);
    }
  });

  it("does not hardcode product name, URLs, or numeric limits in JSON copy", () => {
    const serialized = JSON.stringify(enCatalog);
    expect(serialized).not.toContain(site.name);
    expect(serialized).not.toMatch(/https?:\/\//u);
    expect(serialized).not.toContain(String(limits.auth.passwordMinLength));
    expect(serialized).not.toContain(String(limits.auth.passwordMaxLength));
    expect(serialized).not.toContain(String(limits.deletionGraceDays));
    expect(serialized).not.toContain(String(limits.auth.slugCooldownDays));
  });

  it("formats ICU plurals and config-supplied placeholders via createWebTranslator", () => {
    const translator = createWebTranslator();
    expect(
      translator.format("errors.rateLimitedWithRetry", { seconds: 1 }),
    ).toContain("1 second");
    expect(
      translator.format("errors.rateLimitedWithRetry", { seconds: 12 }),
    ).toContain("12 seconds");
    expect(
      translator.format("errors.quotaExceededDetails", { used: 20, limit: 20 }),
    ).toContain("20");
    expect(
      translator.format("auth.signInTitle", { productName: site.name }),
    ).toBe(`Sign in to ${site.name}`);
  });
});

function Probe(): ReactElement {
  const {
    translator,
    formatters,
    locale,
    formattingLocale,
    direction,
    timeZone,
  } = useWebI18n();
  const sampleInstant = "2026-12-15T01:30:00.000Z";
  return createElement(
    "div",
    null,
    createElement("span", { "data-testid": "locale" }, locale),
    createElement(
      "span",
      { "data-testid": "formatting-locale" },
      formattingLocale,
    ),
    createElement("span", { "data-testid": "direction" }, direction),
    createElement("span", { "data-testid": "timezone" }, timeZone),
    createElement(
      "span",
      { "data-testid": "formatted-datetime" },
      formatters.formatDateTime(sampleInstant),
    ),
    createElement(
      "span",
      { "data-testid": "formatted-number" },
      formatters.formatNumber(12480),
    ),
    createElement(
      "span",
      { "data-testid": "formatted-plural" },
      formatters.formatPluralCategory(2),
    ),
    createElement(
      "span",
      { "data-testid": "title" },
      translator.format("feedback.savedToast"),
    ),
    createElement(
      "span",
      { "data-testid": "rich" },
      createElement(WebRichText, {
        id: "auth.signInTitle",
        values: { productName: "<script>alert(1)</script>" },
      }),
    ),
  );
}

describe("WebI18nProvider", () => {
  it("provides translator context, sets document lang/dir, and escapes interpolated strings", () => {
    document.documentElement.lang = "";
    document.documentElement.dir = "";

    render(createElement(WebI18nProvider, null, createElement(Probe)));

    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    expect(screen.getByTestId("locale")).toHaveTextContent("en");
    expect(screen.getByTestId("formatting-locale")).toHaveTextContent("en-US");
    expect(screen.getByTestId("direction")).toHaveTextContent("ltr");
    expect(screen.getByTestId("timezone")).toHaveTextContent("UTC");
    expect(screen.getByTestId("formatted-datetime")).toHaveTextContent(
      "Dec 15, 2026, 1:30 AM",
    );
    expect(screen.getByTestId("formatted-number")).toHaveTextContent("12,480");
    expect(screen.getByTestId("formatted-plural")).toHaveTextContent("other");
    expect(screen.getByTestId("title")).toHaveTextContent("Changes saved");
    expect(screen.getByTestId("rich")).toHaveTextContent(
      "Sign in to <script>alert(1)</script>",
    );
  });

  it("matches server Intl formatting across explicit IANA timezones in jsdom client", () => {
    const instant = "2026-12-15T01:30:00.000Z";
    const expectedKolkata = "Dec 15, 2026, 7:00 AM";
    const expectedNewYork = "Dec 14, 2026, 8:30 PM";

    expect(
      createFormatters({ timeZone: "Asia/Kolkata" }).formatDateTime(instant),
    ).toBe(expectedKolkata);
    expect(
      createFormatters({ timeZone: "America/New_York" }).formatDateTime(
        instant,
      ),
    ).toBe(expectedNewYork);

    const { rerender } = render(
      createElement(WebI18nProvider, {
        timeZone: "Asia/Kolkata",
        children: createElement(Probe),
      }),
    );
    expect(screen.getByTestId("timezone")).toHaveTextContent("Asia/Kolkata");
    expect(screen.getByTestId("formatted-datetime")).toHaveTextContent(
      expectedKolkata,
    );

    rerender(
      createElement(WebI18nProvider, {
        timeZone: "America/New_York",
        children: createElement(Probe),
      }),
    );
    expect(screen.getByTestId("timezone")).toHaveTextContent(
      "America/New_York",
    );
    expect(screen.getByTestId("formatted-datetime")).toHaveTextContent(
      expectedNewYork,
    );
  });
});

describe("T05.16 English-only config, document shell, and unprefixed routes parity", () => {
  it("keeps site.languages configured as en / en-US / ltr and routes unprefixed", () => {
    expect(site.languages).toStrictEqual({
      default: "en",
      supported: ["en"],
      formattingLocale: "en-US",
      direction: "ltr",
    });

    const appPaths = Object.values(routes.app).map((builder) => {
      if (builder.length === 0) {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- app route builders have mixed arities; zero-argument builders are selected by arity here
        return (builder as () => string)();
      }
      return builder("01950000-0000-7000-8000-000000000001");
    });
    for (const path of appPaths) {
      expect(path.startsWith("/")).toBe(true);
      expect(path).not.toMatch(/^\/en(?:\/|$|-)/u);
      expect(path).not.toMatch(/^\/[a-z]{2}-[A-Z]{2}(?:\/|$)/u);
    }
  });

  it("injects site.languages.default and direction into apps/web/index.html via Vite shell", () => {
    const viteConfigSource = readFileSync(
      resolve(import.meta.dirname, "../vite.config.ts"),
      "utf8",
    );
    const indexHtmlSource = readFileSync(
      resolve(import.meta.dirname, "../index.html"),
      "utf8",
    );

    expect(indexHtmlSource).toContain("<html>");
    expect(indexHtmlSource).not.toMatch(/<html[^>]*\b(?:lang|dir)=/iu);
    expect(viteConfigSource).toContain("injectDocumentLanguage");
    expect(injectDocumentLanguage(indexHtmlSource)).toContain(
      '<html lang="en" dir="ltr">',
    );
  });

  it("resolves browserTimezone() to a valid IANA zone and falls back to UTC on Intl error", () => {
    expect(isValidTimeZone(browserTimezone())).toBe(true);

    vi.spyOn(Intl, "DateTimeFormat").mockImplementationOnce(() => {
      throw new RangeError("Unsupported timezone");
    });
    expect(browserTimezone()).toBe("UTC");
  });
});
