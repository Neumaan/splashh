import { site } from "@saas/config/site";
import {
  assertValidCatalog,
  createFormatters,
  createTranslator,
  type Formatters,
  type MessageKey,
  type Translator,
} from "@saas/i18n";

import enCatalog from "../messages/en.json";

export type MarketingCatalog = typeof enCatalog;
export type MarketingMessageKey = MessageKey<MarketingCatalog>;
export type MarketingTranslator = Translator<MarketingCatalog>;

assertValidCatalog(enCatalog);

/**
 * The marketing surface owns this English catalog (D207, D226). The site is
 * static, so one module-scoped translator is enough: there is no request
 * locale and no client-side language switcher while only `en` ships.
 */
export const marketingTranslator: MarketingTranslator = createTranslator({
  englishCatalog: enCatalog,
  locale: site.languages.default,
  defaultLocale: site.languages.default,
  supportedLocales: site.languages.supported,
});

/** Explicit `en-US` Intl formatters for the static marketing surface. */
export const marketingFormatters: Formatters = createFormatters({
  locale: site.languages.formattingLocale,
});

/** Formats a page title through the one catalog-owned title pattern. */
export function formatDocumentTitle(pageTitle: string): string {
  return marketingTranslator.format("seo.titlePattern", {
    pageTitle,
    productName: site.name,
  });
}
