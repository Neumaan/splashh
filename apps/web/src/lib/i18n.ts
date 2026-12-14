import {
  assertValidCatalog,
  createTranslator,
  type MessageCatalog,
  type MessageKey,
  type Translator,
  type TranslatorOptions,
} from "@saas/i18n";
import { createSurfaceI18n, type I18nProviderProps } from "@saas/i18n/react";
import {
  createContext,
  createElement,
  useContext,
  type ReactElement,
  type ReactNode,
} from "react";

import enCatalog from "../messages/en.json";

export type WebCatalog = typeof enCatalog;
export type WebMessageKey = MessageKey<WebCatalog>;
export type WebTranslator = Translator<WebCatalog>;

const webSurface = createSurfaceI18n<WebCatalog>();
const DEFAULT_WEB_TRANSLATOR: WebTranslator = createTranslator({
  englishCatalog: enCatalog,
});
const WebTranslatorContext = createContext<WebTranslator | null>(null);

function WebTranslatorBridge({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  const { translator } = webSurface.useI18n();
  return createElement(
    WebTranslatorContext.Provider,
    { value: translator },
    children,
  );
}

export type WebI18nProviderProps = Omit<
  I18nProviderProps<WebCatalog>,
  "englishCatalog"
> & {
  readonly englishCatalog?: WebCatalog | undefined;
};

/**
 * Provides the surface-owned `@saas/web` English JSON catalog and formatters.
 */
export function WebI18nProvider({
  englishCatalog = enCatalog,
  children,
  ...props
}: WebI18nProviderProps): ReactElement {
  return createElement(webSurface.Provider, {
    englishCatalog,
    ...props,
    children: createElement(WebTranslatorBridge, null, children),
  });
}

export const useWebI18n = webSurface.useI18n;
export const WebRichText = webSurface.RichText;

/**
 * Reads the active `WebI18nProvider` translator, or falls back to a stateless
 * English translator when a shared component is rendered standalone.
 */
export function useWebTranslator(): WebTranslator {
  return useContext(WebTranslatorContext) ?? DEFAULT_WEB_TRANSLATOR;
}

/**
 * Creates a stateless translator bound to the `@saas/web` English catalog.
 */
export function createWebTranslator(
  options?: Omit<TranslatorOptions<WebCatalog>, "englishCatalog">,
): WebTranslator {
  return createTranslator({
    englishCatalog: enCatalog,
    ...options,
  });
}

/**
 * Validates the `@saas/web` English JSON catalog and any additional catalogs.
 */
export function webCatalogValidator(
  catalogs?: Readonly<Record<string, MessageCatalog>>,
): void {
  assertValidCatalog(enCatalog, catalogs);
}

export { enCatalog as webEnglishCatalog };
