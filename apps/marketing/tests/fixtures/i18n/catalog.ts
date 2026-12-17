import {
  createPseudoCatalog,
  createTranslator,
  type Translator,
} from "@saas/i18n";

import messages from "./messages.json";

/**
 * Test-only fixture catalog and translator factories for the T05.15 minimal
 * Astro rendering proof. None of this copy, pseudo-locale configuration, or
 * routing enters production; runtime `site.languages` stays English-only.
 */
export const FIXTURE_I18N_CATALOG = messages;
export type FixtureI18nCatalog = typeof FIXTURE_I18N_CATALOG;

export const FIXTURE_PRODUCT_NAME = "Fixture Product";
export const FIXTURE_SCRIPT_LIKE_PRODUCT_NAME =
  '<script>alert("fixture")</script>';
export const FIXTURE_SUPPORTED_LOCALES = ["en", "en-XA"] as const;
export const FIXTURE_PSEUDO_LOCALE = "en-XA";

export function createFixtureEnglishTranslator(): Translator<FixtureI18nCatalog> {
  return createTranslator({ englishCatalog: FIXTURE_I18N_CATALOG });
}

export function createFixturePseudoTranslator(): Translator<FixtureI18nCatalog> {
  return createTranslator({
    englishCatalog: FIXTURE_I18N_CATALOG,
    catalogs: {
      [FIXTURE_PSEUDO_LOCALE]: createPseudoCatalog(FIXTURE_I18N_CATALOG),
    },
    locale: FIXTURE_PSEUDO_LOCALE,
    supportedLocales: FIXTURE_SUPPORTED_LOCALES,
  });
}
