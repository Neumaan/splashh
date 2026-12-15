/**
 * Behaviors under test — core ICU translator, fallback chain, and SSR isolation:
 *
 * 1. Language policy reads defaults (`en`, `en-US`, `ltr`) from `@saas/config/site`.
 * 2. Nested JSON catalogs flatten to dot-separated keys and format ICU interpolation,
 *    plurals (`=0`, `one`, `other`, `#`), and `select` branches accurately.
 * 3. Unsupported production locales safely fall back to configured English (`en`).
 * 4. Passing a second locale catalog + `supportedLocales` fixture enables that locale
 *    and resolves regional fallback (`es-MX` -> `es` -> `fallbackLocale` -> `en`)
 *    without modifying core package code.
 * 5. Missing keys, invalid ICU syntax, and missing/invalid arguments log a structured
 *    defect WITHOUT interpolation values or PII and return a safe English fallback
 *    (never the raw key).
 * 6. `formatStrict` throws `I18nError` loudly on missing keys, invalid ICU, or missing args.
 * 7. Concurrent calls with distinct locale translators stay completely isolated (no global state).
 * 8. `index.ts` loads in Node without React.
 */
import { describe, expect, it, vi } from "vitest";

import {
  I18nError,
  createTranslator,
  getLanguagePolicy,
  isSupportedLocale,
  normalizeTimeZone,
  resolveLocaleFallbackChain,
} from "../index";

const ENGLISH_CATALOG = {
  common: {
    appName: "Splashh",
    greeting: "Hello, {name}!",
  },
  dashboard: {
    subscribers:
      "{count, plural, =0 {No subscribers yet} one {# subscriber} other {# subscribers}}",
    roleLabel:
      "{role, select, creator {Creator account} admin {Platform admin} other {Member}}",
    statusBanner: "Welcome back, {name}. You have {count, number} links.",
  },
} as const;

describe("language policy and timezone helpers", () => {
  it("exposes English-only default policy from config", () => {
    expect(getLanguagePolicy()).toStrictEqual({
      defaultLocale: "en",
      supportedLocales: ["en"],
      formattingLocale: "en-US",
      direction: "ltr",
    });
  });

  it("checks supported locales against policy and never enables pseudo-locale by default", () => {
    expect(isSupportedLocale("en")).toBe(true);
    expect(isSupportedLocale("EN")).toBe(true);
    expect(isSupportedLocale("en-US")).toBe(false);
    expect(isSupportedLocale("es")).toBe(false);
    expect(isSupportedLocale("en-XA")).toBe(false);
    expect(isSupportedLocale("es", ["en", "es"])).toBe(true);
  });

  it("resolves deduplicated fallback chains from requested locale to English default", () => {
    expect(
      resolveLocaleFallbackChain({
        locale: "es-MX",
        fallbackLocale: "fr",
        supportedLocales: ["en", "es", "fr"],
      }),
    ).toStrictEqual(["es-MX", "es", "fr", "en"]);

    expect(
      resolveLocaleFallbackChain({
        locale: "es",
        supportedLocales: ["en"],
      }),
    ).toStrictEqual(["en"]);
  });

  it("normalizes valid IANA timezones and falls back to UTC on invalid ones", () => {
    expect(normalizeTimeZone("America/New_York")).toBe("America/New_York");
    expect(normalizeTimeZone("Asia/Kolkata")).toBe("Asia/Kolkata");
    expect(normalizeTimeZone("Mars/Olympus_Mons")).toBe("UTC");
    expect(normalizeTimeZone("")).toBe("UTC");
    expect(normalizeTimeZone(undefined, "America/Chicago")).toBe(
      "America/Chicago",
    );
  });
});

describe("ICU catalog formatting and fallback resolution", () => {
  it("formats nested keys, interpolation, plurals, and select branches", () => {
    const t = createTranslator({
      englishCatalog: ENGLISH_CATALOG,
    });

    expect(t.format("common.appName")).toBe("Splashh");
    expect(t.format("common.greeting", { name: "Meera" })).toBe(
      "Hello, Meera!",
    );
    expect(t.format("dashboard.subscribers", { count: 0 })).toBe(
      "No subscribers yet",
    );
    expect(t.format("dashboard.subscribers", { count: 1 })).toBe(
      "1 subscriber",
    );
    expect(t.format("dashboard.subscribers", { count: 412 })).toBe(
      "412 subscribers",
    );
    expect(t.format("dashboard.roleLabel", { role: "creator" })).toBe(
      "Creator account",
    );
    expect(t.format("dashboard.roleLabel", { role: "guest" })).toBe("Member");
    expect(
      t.format("dashboard.statusBanner", { name: "Asha", count: 1250 }),
    ).toBe("Welcome back, Asha. You have 1,250 links.");
  });

  it("enforces production English-only policy when unsupported locale is requested", () => {
    const esCatalog = {
      common: {
        appName: "Splashh",
        greeting: "¡Hola, {name}!",
      },
      dashboard: {
        subscribers:
          "{count, plural, =0 {Sin suscriptores} one {# suscriptor} other {# suscriptores}}",
        roleLabel:
          "{role, select, creator {Cuenta de creador} admin {Administrador} other {Miembro}}",
        statusBanner: "Hola de nuevo, {name}. Tienes {count, number} enlaces.",
      },
    };

    const t = createTranslator({
      englishCatalog: ENGLISH_CATALOG,
      catalogs: { es: esCatalog },
      locale: "es",
    });

    expect(t.locale).toBe("en");
    expect(t.format("common.greeting", { name: "Meera" })).toBe(
      "Hello, Meera!",
    );
  });

  it("supports a second language via config and catalog fixture without core code changes", () => {
    const esCatalog = {
      common: {
        appName: "Splashh",
        greeting: "¡Hola, {name}!",
      },
      dashboard: {
        subscribers:
          "{count, plural, =0 {Sin suscriptores} one {# suscriptor} other {# suscriptores}}",
        roleLabel:
          "{role, select, creator {Cuenta de creador} admin {Administrador} other {Miembro}}",
        statusBanner: "Hola de nuevo, {name}. Tienes {count, number} enlaces.",
      },
    };

    const partialFrCatalog = {
      common: {
        greeting: "Bonjour, {name} !",
      },
    };

    const spanish = createTranslator({
      englishCatalog: ENGLISH_CATALOG,
      catalogs: { es: esCatalog },
      locale: "es-MX",
      supportedLocales: ["en", "es"],
    });

    expect(spanish.locale).toBe("es");
    expect(spanish.format("common.greeting", { name: "Meera" })).toBe(
      "¡Hola, Meera!",
    );
    expect(spanish.format("dashboard.subscribers", { count: 3 })).toBe(
      "3 suscriptores",
    );

    const frenchWithFallback = createTranslator({
      englishCatalog: ENGLISH_CATALOG,
      catalogs: { es: esCatalog, fr: partialFrCatalog },
      locale: "fr",
      fallbackLocale: "es",
      supportedLocales: ["en", "es", "fr"],
    });

    expect(
      frenchWithFallback.format("common.greeting", { name: "Meera" }),
    ).toBe("Bonjour, Meera !");
    expect(
      frenchWithFallback.format("dashboard.roleLabel", { role: "admin" }),
    ).toBe("Administrador");
  });

  it("falls back to English when a translated entry has invalid ICU and logs metadata without PII", () => {
    const defects: unknown[] = [];
    const t = createTranslator({
      englishCatalog: ENGLISH_CATALOG,
      catalogs: {
        es: {
          common: {
            appName: "Splashh",
            greeting: "¡Hola, {name",
          },
        },
      },
      locale: "es",
      supportedLocales: ["en", "es"],
      onDefect: (defect) => defects.push(defect),
    });

    const result = t.format("common.greeting", {
      name: "secret-pii-meera@example.com",
    });

    expect(result).toBe("Hello, secret-pii-meera@example.com!");
    expect(defects).toStrictEqual([
      {
        code: "INVALID_ICU",
        key: "common.greeting",
        locale: "es",
      },
    ]);
    expect(JSON.stringify(defects)).not.toContain(
      "secret-pii-meera@example.com",
    );
  });

  it("never returns raw keys or logs PII when key is missing or arguments are missing/invalid", () => {
    const runtimeConsole = (
      globalThis as unknown as {
        readonly console: { warn: (...args: readonly unknown[]) => void };
      }
    ).console;
    const warnSpy = vi
      .spyOn(runtimeConsole, "warn")
      .mockImplementation(() => {});
    const brokenEnglish = {
      broken: {
        syntax: "Broken {name",
        badDate: "Updated on {when, date}",
        needsName: "Hello, {name}!",
      },
    };

    const t = createTranslator({
      englishCatalog: brokenEnglish,
      safeFallback: "Message unavailable.",
    });

    const missingKeyResult = t.format(
      "nonexistent.secretKey" as unknown as keyof typeof brokenEnglish & never,
    );
    expect(missingKeyResult).toBe("Message unavailable.");

    const brokenSyntaxResult = t.format("broken.syntax", {
      name: "sensitive@example.com",
    });
    expect(brokenSyntaxResult).toBe("Message unavailable.");

    const missingArgResult = t.format("broken.needsName");
    expect(missingArgResult).toBe("Message unavailable.");

    const invalidDateResult = t.format("broken.badDate", {
      when: "secret-user-input-pii",
    });
    expect(invalidDateResult).toBe("Message unavailable.");

    expect(warnSpy).toHaveBeenCalledTimes(4);
    const loggedText = warnSpy.mock.calls.flat().map(String).join(" ");
    expect(loggedText).not.toContain("sensitive@example.com");
    expect(loggedText).not.toContain("secret-user-input-pii");
    expect(loggedText).toContain("MISSING_KEY");
    expect(loggedText).toContain("INVALID_ICU");
    expect(loggedText).toContain("MISSING_ARGUMENT");
    expect(loggedText).toContain("FORMAT_ERROR");
  });

  it("throws I18nError in strict mode on missing key, invalid ICU, or missing argument", () => {
    const t = createTranslator({
      englishCatalog: {
        valid: "Hello, {name}!",
        invalid: "Unclosed {brace",
      },
    });

    expect(() => t.formatStrict("missing.key" as unknown as "valid")).toThrow(
      I18nError,
    );
    expect(() => t.formatStrict("invalid", { name: "Asha" })).toThrow(
      I18nError,
    );
    expect(() => t.formatStrict("valid")).toThrow(I18nError);
    expect(() =>
      t.formatStrict("valid", { name: undefined as unknown as string }),
    ).toThrow(I18nError);
  });

  it("keeps concurrent translators isolated with no global mutable locale", async () => {
    const esCatalog = {
      common: {
        appName: "Splashh",
        greeting: "¡Hola, {name}!",
      },
      dashboard: ENGLISH_CATALOG.dashboard,
    };
    const enTranslator = createTranslator({
      englishCatalog: ENGLISH_CATALOG,
      catalogs: { es: esCatalog },
      locale: "en",
      supportedLocales: ["en", "es"],
    });
    const esTranslator = createTranslator({
      englishCatalog: ENGLISH_CATALOG,
      catalogs: { es: esCatalog },
      locale: "es",
      supportedLocales: ["en", "es"],
    });

    const [enResult, esResult, enResultAfter] = await Promise.all([
      Promise.resolve(
        enTranslator.format("common.greeting", { name: "Meera" }),
      ),
      Promise.resolve(
        esTranslator.format("common.greeting", { name: "Meera" }),
      ),
      Promise.resolve(enTranslator.format("common.greeting", { name: "Asha" })),
    ]);

    expect(enResult).toBe("Hello, Meera!");
    expect(esResult).toBe("¡Hola, Meera!");
    expect(enResultAfter).toBe("Hello, Asha!");
  });
});
