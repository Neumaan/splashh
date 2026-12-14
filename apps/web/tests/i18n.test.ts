// @vitest-environment jsdom
/**
 * Behaviors under test — `@saas/web` JSON i18n catalog & React setup:
 *
 * 1. `apps/web/src/messages/en.json` passes `validateCatalog` and `webCatalogValidator()`
 *    with zero issues (valid ICU syntax, non-empty strings, valid leaf types).
 * 2. Every `ErrorCode` from `@saas/errors` plus `rateLimitedWithRetry`,
 *    `quotaExceededDetails`, `validationSummary`, and `unknown` exist in `errors.*`.
 * 3. Required `feedback.*` keys and future-screen namespaces (`common`, `nav`,
 *    `shell`, `auth`, `consent`, `reactivate`, `onboarding`, `settings`, `home`)
 *    exist without hardcoded product names, URLs, or numeric limits.
 * 4. `WebI18nProvider`, `useWebI18n`, `WebRichText`, and `createWebTranslator`
 *    format ICU messages and reject raw HTML interpolation.
 */
import "@testing-library/jest-dom/vitest";
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import { ERROR_CODES, type ErrorCode } from "@saas/errors";
import { validateCatalog } from "@saas/i18n";
import { cleanup, render, screen } from "@testing-library/react";
import { createElement, type ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";

import {
  WebI18nProvider,
  WebRichText,
  createWebTranslator,
  useWebI18n,
  webCatalogValidator,
} from "../src/lib/i18n";
import enCatalog from "../src/messages/en.json";

afterEach(() => {
  cleanup();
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
  "home",
] as const;

describe("apps/web English JSON catalog", () => {
  it("passes validateCatalog and webCatalogValidator with zero issues", () => {
    const result = validateCatalog(enCatalog);
    expect(result).toStrictEqual({ valid: true, issues: [] });
    expect(() => webCatalogValidator()).not.toThrow();
  });

  it("includes all ErrorCode keys and required feedback and surface namespaces", () => {
    for (const ns of REQUIRED_NAMESPACES) {
      expect(Object.keys(enCatalog)).toContain(ns);
    }

    const errorCodes = Object.keys(ERROR_CODES) as ErrorCode[];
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
  const { translator, locale } = useWebI18n();
  return createElement(
    "div",
    null,
    createElement("span", { "data-testid": "locale" }, locale),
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
  it("provides translator context and escapes interpolated strings", () => {
    render(
      createElement(WebI18nProvider, null, createElement(Probe)),
    );

    expect(screen.getByTestId("locale")).toHaveTextContent("en");
    expect(screen.getByTestId("title")).toHaveTextContent("Changes saved");
    expect(screen.getByTestId("rich")).toHaveTextContent(
      "Sign in to <script>alert(1)</script>",
    );
  });
});
