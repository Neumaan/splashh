/**
 * Behaviors under test — ICU extraction, catalog validation, and locale parity:
 *
 * 1. Argument extraction gathers sorted variables, tags, plurals, selects, and combined
 *    identifiers from valid ICU messages, and throws `I18nError` on invalid ICU syntax.
 * 2. `validateCatalog` detects empty strings, non-string leaf values, and invalid ICU in English.
 * 3. `checkCatalogParity` and `validateCatalog` detect missing keys, extra unknown keys,
 *    variable mismatches, and tag mismatches across locale catalogs.
 * 4. `assertValidCatalog` succeeds on valid aligned catalogs and throws `I18nError` on issues.
 */
import { describe, expect, it } from "vitest";

import {
  I18nError,
  assertValidCatalog,
  checkCatalogParity,
  extractPlaceholders,
  validateCatalog,
} from "../index";

describe("extractPlaceholders", () => {
  it("extracts variables, tags, plurals, and selects cleanly", () => {
    const extracted = extractPlaceholders(
      "Hello {name}, you have {count, plural, one {# item in <link>{folder}</link>} other {# items in <link>{folder}</link>}} ({role, select, admin {Admin} other {User}}).",
    );

    expect(extracted).toStrictEqual({
      variables: ["count", "folder", "name", "role"],
      tags: ["link"],
      plurals: ["count"],
      selects: ["role"],
      all: ["count", "folder", "link", "name", "role"],
    });
  });

  it("returns empty arrays for literal-only strings", () => {
    expect(extractPlaceholders("Welcome to Splashh.")).toStrictEqual({
      variables: [],
      tags: [],
      plurals: [],
      selects: [],
      all: [],
    });
  });

  it("throws I18nError on invalid ICU syntax", () => {
    expect(() => extractPlaceholders("Broken {unclosed")).toThrow(I18nError);
  });
});

describe("validateCatalog and checkCatalogParity", () => {
  it("accepts complete English and aligned translation catalogs", () => {
    const english = {
      common: {
        title: "Welcome, {name}",
        legal: "Read <terms>Terms</terms> and <privacy>Privacy</privacy>",
      },
      count: "{total, plural, one {# page} other {# pages}}",
    };
    const spanish = {
      common: {
        title: "Bienvenido, {name}",
        legal:
          "Lee los <terms>Términos</terms> y <privacy>Privacidad</privacy>",
      },
      count: "{total, plural, one {# página} other {# páginas}}",
    };

    const result = validateCatalog(english, { es: spanish });
    expect(result).toStrictEqual({ valid: true, issues: [] });
    expect(() => assertValidCatalog(english, { es: spanish })).not.toThrow();
  });

  it("rejects empty messages, invalid leaf types, and invalid ICU in English", () => {
    const invalidEnglish = {
      ok: "Valid",
      empty: "   ",
      badIcu: "Broken {count, plural, one {#}}",
      badType: 42 as unknown as string,
    };

    const result = validateCatalog(invalidEnglish);
    expect(result.valid).toBe(false);
    expect(result.issues).toHaveLength(3);
    expect(result.issues.map((issue) => issue.code)).toStrictEqual([
      "EMPTY_MESSAGE",
      "INVALID_ICU",
      "INVALID_VALUE_TYPE",
    ]);
    expect(() => assertValidCatalog(invalidEnglish)).toThrow(I18nError);
  });

  it("detects missing keys, extra keys, variable mismatches, and tag mismatches across locales", () => {
    const english = {
      greeting: "Hello, {name}",
      legal: "Accept <terms>Terms</terms>",
      footer: "Copyright",
    };
    const brokenSpanish = {
      greeting: "Hola, {userName}",
      legal: "Aceptar <policy>Términos</policy>",
      extraKey: "Sobran cosas",
    };

    const issues = checkCatalogParity(english, brokenSpanish, "es");
    expect(
      issues.map((issue) => ({ code: issue.code, key: issue.key })),
    ).toStrictEqual([
      { code: "PLACEHOLDER_MISMATCH", key: "greeting" },
      { code: "TAG_MISMATCH", key: "legal" },
      { code: "MISSING_KEY", key: "footer" },
      { code: "EXTRA_KEY", key: "extraKey" },
    ]);
  });
});
