import { site } from "@saas/config/site";
import { FormatError, type IntlMessageFormat } from "intl-messageformat";

import {
  ICU_AST_TYPE,
  I18nError,
  indexCatalog,
  tryCompileMessage,
} from "./catalog.ts";
import { resolveLocaleFallbackChain } from "./locale.ts";
import type {
  FormatArgsFor,
  MessageCatalog,
  MessageKey,
  MessageValues,
  RichTextRenderers,
  TranslationDefect,
  Translator,
  TranslatorOptions,
} from "./types.ts";

const DEFAULT_SAFE_FALLBACK = "Information is currently unavailable.";

interface ConsoleLike {
  readonly warn?: (...args: readonly unknown[]) => void;
}

function defaultDefectLogger(defect: TranslationDefect): void {
  // Emit metadata only; never log interpolation values or raw user strings.
  const logger = (globalThis as { readonly console?: ConsoleLike }).console;
  logger?.warn?.("[i18n]", JSON.stringify(defect));
}

interface CatalogResolution {
  readonly locale: string;
  readonly template: string;
}

function resolveCatalogEntries(
  chain: readonly string[],
  englishCatalog: MessageCatalog,
  catalogs: Readonly<Record<string, MessageCatalog>> | undefined,
  defaultLocale: string,
): readonly {
  readonly locale: string;
  readonly entries: ReadonlyMap<string, string>;
}[] {
  const englishEntries = indexCatalog(englishCatalog).entries;
  const resolved: Array<{
    readonly locale: string;
    readonly entries: ReadonlyMap<string, string>;
  }> = [];

  for (const locale of chain) {
    const matchingCatalog =
      locale === defaultLocale ? englishCatalog : catalogs?.[locale];
    if (matchingCatalog !== undefined) {
      resolved.push({ locale, entries: indexCatalog(matchingCatalog).entries });
    }
  }
  if (!chain.includes(defaultLocale)) {
    resolved.push({ locale: defaultLocale, entries: englishEntries });
  }
  return resolved;
}

function collectRequiredArgsFromAst(
  nodes: ReturnType<IntlMessageFormat["getAst"]>,
  variables: Set<string>,
  tags: Set<string>,
): void {
  for (const node of nodes) {
    if (
      node.type === ICU_AST_TYPE.argument ||
      node.type === ICU_AST_TYPE.number ||
      node.type === ICU_AST_TYPE.date ||
      node.type === ICU_AST_TYPE.time
    ) {
      variables.add(node.value);
      continue;
    }
    if (
      node.type === ICU_AST_TYPE.select ||
      node.type === ICU_AST_TYPE.plural
    ) {
      variables.add(node.value);
      for (const option of Object.values(node.options)) {
        collectRequiredArgsFromAst(option.value, variables, tags);
      }
      continue;
    }
    if (node.type === ICU_AST_TYPE.tag) {
      tags.add(node.value);
      collectRequiredArgsFromAst(node.children, variables, tags);
    }
  }
}

function findMissingArgument(
  compiled: IntlMessageFormat,
  values: MessageValues | undefined,
): string | undefined {
  const variables = new Set<string>();
  const tags = new Set<string>();
  collectRequiredArgsFromAst(compiled.getAst(), variables, tags);

  for (const varName of variables) {
    const val = values?.[varName];
    if (val === undefined || val === null) {
      return varName;
    }
  }
  return undefined;
}

function findMissingTagRenderer<TNode>(
  compiled: IntlMessageFormat,
  renderers: RichTextRenderers<TNode>,
): string | undefined {
  const variables = new Set<string>();
  const tags = new Set<string>();
  collectRequiredArgsFromAst(compiled.getAst(), variables, tags);

  for (const tagName of tags) {
    if (typeof renderers[tagName] !== "function") {
      return tagName;
    }
  }
  return undefined;
}

function tryFormatCompiled(
  compiled: IntlMessageFormat,
  key: string,
  locale: string,
  values: MessageValues | undefined,
):
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly defect: TranslationDefect } {
  const missingArg = findMissingArgument(compiled, values);
  if (missingArg !== undefined) {
    return {
      ok: false,
      defect: { code: "MISSING_ARGUMENT", key, locale, argName: missingArg },
    };
  }
  try {
    const formatted = compiled.format(values);
    return { ok: true, text: String(formatted) };
  } catch (error) {
    if (error instanceof FormatError && error.code === "MISSING_VALUE") {
      return {
        ok: false,
        defect: { code: "MISSING_ARGUMENT", key, locale },
      };
    }
    return {
      ok: false,
      defect: { code: "FORMAT_ERROR", key, locale },
    };
  }
}

function tryFormatRichCompiled<TNode>(
  compiled: IntlMessageFormat,
  key: string,
  locale: string,
  values: MessageValues | undefined,
  renderers: RichTextRenderers<TNode>,
):
  | { readonly ok: true; readonly segments: readonly (string | TNode)[] }
  | { readonly ok: false; readonly defect: TranslationDefect } {
  const missingArg = findMissingArgument(compiled, values);
  if (missingArg !== undefined) {
    return {
      ok: false,
      defect: { code: "MISSING_ARGUMENT", key, locale, argName: missingArg },
    };
  }
  const missingTag = findMissingTagRenderer(compiled, renderers);
  if (missingTag !== undefined) {
    return {
      ok: false,
      defect: { code: "MISSING_ARGUMENT", key, locale, argName: missingTag },
    };
  }
  try {
    const mergedValues = buildRichValueMap(values, renderers);
    const parts = compiled.formatToParts<TNode>(mergedValues);
    const segments: (string | TNode)[] = parts.map((part) => part.value);
    return { ok: true, segments };
  } catch {
    return {
      ok: false,
      defect: { code: "FORMAT_ERROR", key, locale },
    };
  }
}

function buildRichValueMap<TNode>(
  values: MessageValues | undefined,
  renderers: RichTextRenderers<TNode>,
): Record<
  string,
  MessageValues[string] | ((parts: Array<string | TNode>) => TNode)
> {
  const merged: Record<
    string,
    MessageValues[string] | ((parts: Array<string | TNode>) => TNode)
  > = {};
  if (values !== undefined) {
    for (const [argKey, argVal] of Object.entries(values)) {
      merged[argKey] = argVal;
    }
  }
  for (const [tagName, renderer] of Object.entries(renderers)) {
    merged[tagName] = (parts) => renderer(parts);
  }
  return merged;
}

function findTemplatesInOrder(
  key: string,
  resolvedCatalogs: readonly {
    readonly locale: string;
    readonly entries: ReadonlyMap<string, string>;
  }[],
): readonly CatalogResolution[] {
  const matches: CatalogResolution[] = [];
  for (const catalog of resolvedCatalogs) {
    const template = catalog.entries.get(key);
    if (template !== undefined && template.length > 0) {
      matches.push({ locale: catalog.locale, template });
    }
  }
  return matches;
}

type FormatOutcome<TResult> =
  | { readonly ok: true; readonly value: TResult }
  | { readonly ok: false; readonly defect: TranslationDefect };

function resolveAndRender<TResult>(options: {
  readonly key: string;
  readonly primaryLocale: string;
  readonly resolvedCatalogs: readonly {
    readonly locale: string;
    readonly entries: ReadonlyMap<string, string>;
  }[];
  readonly compiledCache: Map<string, IntlMessageFormat | null>;
  readonly onDefect: (defect: TranslationDefect) => void;
  readonly fallbackValue: TResult;
  readonly render: (
    compiled: IntlMessageFormat,
    locale: string,
  ) => FormatOutcome<TResult>;
}): TResult {
  const candidates = findTemplatesInOrder(
    options.key,
    options.resolvedCatalogs,
  );
  if (candidates.length === 0) {
    options.onDefect({
      code: "MISSING_KEY",
      key: options.key,
      locale: options.primaryLocale,
    });
    return options.fallbackValue;
  }

  for (const candidate of candidates) {
    const compiled = getOrCompile(
      options.compiledCache,
      candidate.locale,
      options.key,
      candidate.template,
    );
    if (compiled === null) {
      options.onDefect({
        code: "INVALID_ICU",
        key: options.key,
        locale: candidate.locale,
      });
      continue;
    }
    const outcome = options.render(compiled, candidate.locale);
    if (outcome.ok) {
      return outcome.value;
    }
    options.onDefect(outcome.defect);
  }
  return options.fallbackValue;
}

function getOrCompile(
  cache: Map<string, IntlMessageFormat | null>,
  locale: string,
  key: string,
  template: string,
): IntlMessageFormat | null {
  const cacheKey = `${locale}\0${key}`;
  if (cache.has(cacheKey)) {
    return cache.get(cacheKey) ?? null;
  }
  const compiled = tryCompileMessage(template, locale);
  cache.set(cacheKey, compiled);
  return compiled;
}

function formatStrictSingle(options: {
  readonly key: string;
  readonly primaryLocale: string;
  readonly resolvedCatalogs: readonly {
    readonly locale: string;
    readonly entries: ReadonlyMap<string, string>;
  }[];
  readonly compiledCache: Map<string, IntlMessageFormat | null>;
  readonly values: MessageValues | undefined;
}): string {
  const primary = options.resolvedCatalogs[0];
  const template = primary?.entries.get(options.key);
  const locale = primary?.locale ?? options.primaryLocale;

  if (template === undefined || template.length === 0) {
    throw new I18nError({
      code: "MISSING_KEY",
      key: options.key,
      locale,
      message: `Missing translation key "${options.key}" for locale "${locale}".`,
    });
  }

  const compiled = getOrCompile(
    options.compiledCache,
    locale,
    options.key,
    template,
  );
  if (compiled === null) {
    throw new I18nError({
      code: "INVALID_ICU",
      key: options.key,
      locale,
      message: `Invalid ICU message for key "${options.key}" in locale "${locale}".`,
    });
  }

  const result = tryFormatCompiled(
    compiled,
    options.key,
    locale,
    options.values,
  );
  if (!result.ok) {
    throw new I18nError({
      code: result.defect.code,
      key: result.defect.key,
      locale: result.defect.locale,
      ...(result.defect.argName !== undefined
        ? { argName: result.defect.argName }
        : {}),
      message: `Failed formatting key "${options.key}" in locale "${locale}" (${result.defect.code}).`,
    });
  }
  return result.text;
}

function formatWithFallback(options: {
  readonly key: string;
  readonly primaryLocale: string;
  readonly resolvedCatalogs: readonly {
    readonly locale: string;
    readonly entries: ReadonlyMap<string, string>;
  }[];
  readonly compiledCache: Map<string, IntlMessageFormat | null>;
  readonly values: MessageValues | undefined;
  readonly safeFallback: string;
  readonly onDefect: (defect: TranslationDefect) => void;
}): string {
  return resolveAndRender({
    key: options.key,
    primaryLocale: options.primaryLocale,
    resolvedCatalogs: options.resolvedCatalogs,
    compiledCache: options.compiledCache,
    onDefect: options.onDefect,
    fallbackValue: options.safeFallback,
    render(compiled, locale) {
      const result = tryFormatCompiled(
        compiled,
        options.key,
        locale,
        options.values,
      );
      return result.ok
        ? { ok: true, value: result.text }
        : { ok: false, defect: result.defect };
    },
  });
}

function formatRichWithFallback<TNode>(options: {
  readonly key: string;
  readonly primaryLocale: string;
  readonly resolvedCatalogs: readonly {
    readonly locale: string;
    readonly entries: ReadonlyMap<string, string>;
  }[];
  readonly compiledCache: Map<string, IntlMessageFormat | null>;
  readonly values: MessageValues | undefined;
  readonly renderers: RichTextRenderers<TNode>;
  readonly safeFallback: string;
  readonly onDefect: (defect: TranslationDefect) => void;
}): readonly (string | TNode)[] {
  return resolveAndRender<readonly (string | TNode)[]>({
    key: options.key,
    primaryLocale: options.primaryLocale,
    resolvedCatalogs: options.resolvedCatalogs,
    compiledCache: options.compiledCache,
    onDefect: options.onDefect,
    fallbackValue: [options.safeFallback],
    render(compiled, locale) {
      const result = tryFormatRichCompiled(
        compiled,
        options.key,
        locale,
        options.values,
        options.renderers,
      );
      return result.ok
        ? { ok: true, value: result.segments }
        : { ok: false, defect: result.defect };
    },
  });
}

function buildTranslatorRuntime<Catalog extends MessageCatalog>(
  options: TranslatorOptions<Catalog>,
) {
  const defaultLocale = options.defaultLocale ?? site.languages.default;
  const fallbackChain = resolveLocaleFallbackChain({
    ...(options.locale !== undefined ? { locale: options.locale } : {}),
    ...(options.fallbackLocale !== undefined
      ? { fallbackLocale: options.fallbackLocale }
      : {}),
    ...(options.supportedLocales !== undefined
      ? { supportedLocales: options.supportedLocales }
      : {}),
    defaultLocale,
  });
  const resolvedCatalogs = resolveCatalogEntries(
    fallbackChain,
    options.englishCatalog,
    options.catalogs,
    defaultLocale,
  );
  return {
    fallbackChain,
    resolvedCatalogs,
    primaryLocale:
      resolvedCatalogs[0]?.locale ?? fallbackChain[0] ?? defaultLocale,
    compiledCache: new Map<string, IntlMessageFormat | null>(),
    safeFallback: options.safeFallback ?? DEFAULT_SAFE_FALLBACK,
    onDefect: options.onDefect ?? defaultDefectLogger,
  };
}

/**
 * Creates a stateless, surface-scoped ICU translator with safe fallback resolution.
 * Never stores global mutable request locale state.
 */
export function createTranslator<Catalog extends MessageCatalog>(
  options: TranslatorOptions<Catalog>,
): Translator<Catalog> {
  const runtime = buildTranslatorRuntime(options);

  return {
    locale: runtime.primaryLocale,
    fallbackChain: runtime.fallbackChain,
    hasKey(key: string): key is MessageKey<Catalog> {
      return runtime.resolvedCatalogs.some((entry) => entry.entries.has(key));
    },
    format<K extends MessageKey<Catalog>>(
      key: K,
      ...args: FormatArgsFor<Catalog, K>
    ): string {
      return formatWithFallback({
        key,
        primaryLocale: runtime.primaryLocale,
        resolvedCatalogs: runtime.resolvedCatalogs,
        compiledCache: runtime.compiledCache,
        values: args[0] as MessageValues | undefined,
        safeFallback: runtime.safeFallback,
        onDefect: runtime.onDefect,
      });
    },
    formatStrict<K extends MessageKey<Catalog>>(
      key: K,
      ...args: FormatArgsFor<Catalog, K>
    ): string {
      return formatStrictSingle({
        key,
        primaryLocale: runtime.primaryLocale,
        resolvedCatalogs: runtime.resolvedCatalogs,
        compiledCache: runtime.compiledCache,
        values: args[0] as MessageValues | undefined,
      });
    },
    rich<TNode, K extends MessageKey<Catalog>>(
      key: K,
      values: MessageValues | undefined,
      renderers: RichTextRenderers<TNode>,
    ): readonly (string | TNode)[] {
      return formatRichWithFallback({
        key,
        primaryLocale: runtime.primaryLocale,
        resolvedCatalogs: runtime.resolvedCatalogs,
        compiledCache: runtime.compiledCache,
        values,
        renderers,
        safeFallback: runtime.safeFallback,
        onDefect: runtime.onDefect,
      });
    },
  };
}

/**
 * Formats an ICU message with named `<slot>...</slot>` tags using caller-supplied renderers.
 * Never constructs raw HTML or uses `dangerouslySetInnerHTML`.
 */
export function formatRichText<
  Catalog extends MessageCatalog,
  TNode,
  K extends MessageKey<Catalog>,
>(
  catalog: Catalog,
  key: K,
  values: MessageValues | undefined,
  renderers: RichTextRenderers<TNode>,
  options?: Omit<TranslatorOptions<Catalog>, "englishCatalog">,
): readonly (string | TNode)[] {
  const translator = createTranslator({
    englishCatalog: catalog,
    ...options,
  });
  return translator.rich(key, values, renderers);
}
