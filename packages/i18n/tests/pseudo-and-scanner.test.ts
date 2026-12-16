/**
 * Behaviors under test — dev/test pseudo-locale transform and literal-copy source scanner:
 *
 * 1. `toPseudoLocale` expands and accents literal message text inside `[...]` brackets
 *    while preserving ICU `{arguments}`, `plural`/`select` selectors, `#`, and `<tag>...</tag>`.
 * 2. `createPseudoCatalog` transforms nested catalogs while preserving structure and
 *    passing `validateCatalog(english, { "en-XA": pseudo })`.
 * 3. `scanSourceForLiteralCopy` flags hardcoded JSX/Astro text children and UI attributes
 *    (hint/title/alt/aria-label/label), while passing clean localized
 *    components that read from `t(...)`, expressions, or `i18n-ignore` comments.
 */
import { describe, expect, it } from "vitest";

import {
  I18nError,
  createPseudoCatalog,
  createTranslator,
  extractPlaceholders,
  scanSourceForLiteralCopy,
  toPseudoLocale,
  validateCatalog,
} from "../index";

describe("toPseudoLocale and createPseudoCatalog", () => {
  it("expands literal text with accents and brackets while preserving ICU arguments and tags", () => {
    const source =
      "Hello {name}, read <terms>Terms & {count, plural, one {# rule} other {# rules}}</terms>.";
    const pseudo = toPseudoLocale(source);

    expect(pseudo.startsWith("[")).toBe(true);
    expect(pseudo.endsWith("]")).toBe(true);
    expect(pseudo.length).toBeGreaterThan(source.length);
    expect(pseudo).toContain("{name}");
    expect(pseudo).toContain("{count, plural,");
    expect(pseudo).toContain("<terms>");
    expect(pseudo).toContain("</terms>");
    expect(extractPlaceholders(pseudo)).toStrictEqual(
      extractPlaceholders(source),
    );

    const formatted = createTranslator({
      englishCatalog: { msg: source },
      catalogs: { "en-XA": { msg: pseudo } },
      locale: "en-XA",
      supportedLocales: ["en", "en-XA"],
    }).rich(
      "msg",
      { name: "Meera", count: 2 },
      { terms: (children) => `[link:${children.join("")}]` },
    );

    const rendered = formatted.join("");
    expect(rendered).toContain("Meera");
    expect(rendered).toContain("2");
    expect(rendered).toContain("[link:");
  });

  it("rejects invalid ICU strings with I18nError", () => {
    expect(() => toPseudoLocale("Invalid {unclosed")).toThrow(I18nError);
  });

  it("transforms nested catalogs and passes validateCatalog parity", () => {
    const english = {
      common: {
        save: "Save changes",
        greeting: "Welcome, {name}",
      },
      legal: {
        accept: "Accept <terms>Terms</terms>",
      },
    } as const;

    const pseudo = createPseudoCatalog(english);
    expect(pseudo.common.save.startsWith("[")).toBe(true);
    expect(pseudo.common.greeting).toContain("{name}");
    expect(pseudo.legal.accept).toContain("<terms>");
    expect(pseudo.legal.accept).toContain("</terms>");

    expect(validateCatalog(english, { "en-XA": pseudo })).toStrictEqual({
      valid: true,
      issues: [],
    });
  });
});

describe("scanSourceForLiteralCopy", () => {
  it("detects hardcoded JSX/Astro visible copy and UI attributes", () => {
    const dirtyTsx = [
      'import type { ReactNode } from "react";',
      "",
      "export function DirtySignIn(): ReactNode {",
      "  return (",
      "    <main>",
      "      <h1>Sign in to Splashh</h1>",
      '      <input placeholder="Email address" aria-label="Email" />',
      '      <button type="submit">Continue</button>',
      "    </main>",
      "  );",
      "}",
    ].join("\n");

    const findings = scanSourceForLiteralCopy(dirtyTsx, "SignIn.tsx");
    expect(findings.map((f) => ({ kind: f.kind, text: f.text }))).toStrictEqual(
      [
        { kind: "text", text: "Sign in to Splashh" },
        { kind: "attribute", text: "Email address" },
        { kind: "attribute", text: "Email" },
        { kind: "text", text: "Continue" },
      ],
    );
  });

  it("allows localized JSX/Astro code, expressions, TS generics, and style/script tags", () => {
    const cleanSource = [
      "---",
      'import { createTranslator } from "@saas/i18n";',
      "const items: Array<string> = [];",
      "const helper = (x: number): string => String(x);",
      "---",
      "<style>body { color: red; }</style>",
      "<main>",
      "  <h1>{t('auth.signInTitle')}</h1>",
      "  <input placeholder={t('auth.emailLabel')} aria-label={t('auth.emailLabel')} />",
      "  <span>•</span>",
      "  {/* i18n-ignore */}",
      "  <span>Splashh</span>",
      "</main>",
    ].join("\n");

    expect(scanSourceForLiteralCopy(cleanSource, "SignIn.astro")).toStrictEqual(
      [],
    );
  });
});
