import { site } from "@saas/config/site";
import type { IntlMessageFormat } from "intl-messageformat";

import {
  I18nError,
  classifyIcuNode,
  indexCatalog,
  tryCompileMessage,
} from "./catalog.ts";
import type {
  CatalogIssue,
  CatalogValidationResult,
  ExtractedPlaceholders,
  MessageCatalog,
} from "./types.ts";

interface ExtractionSets {
  readonly variables: Set<string>;
  readonly tags: Set<string>;
  readonly plurals: Set<string>;
  readonly selects: Set<string>;
}

function walkAstForArguments(
  nodes: ReturnType<IntlMessageFormat["getAst"]>,
  sets: ExtractionSets,
): void {
  for (const node of nodes) {
    const classified = classifyIcuNode(node);
    if (classified.kind === "variable") {
      sets.variables.add(classified.value);
      continue;
    }
    if (classified.kind === "select") {
      sets.variables.add(classified.value);
      sets.selects.add(classified.value);
      walkOptionBranches(classified.branches, sets);
      continue;
    }
    if (classified.kind === "plural") {
      sets.variables.add(classified.value);
      sets.plurals.add(classified.value);
      walkOptionBranches(classified.branches, sets);
      continue;
    }
    if (classified.kind === "tag") {
      sets.tags.add(classified.value);
      walkAstForArguments(classified.children, sets);
    }
  }
}

function walkOptionBranches(
  options: readonly {
    readonly value: ReturnType<IntlMessageFormat["getAst"]>;
  }[],
  sets: ExtractionSets,
): void {
  for (const option of options) {
    walkAstForArguments(option.value, sets);
  }
}

function sortedArray(items: ReadonlySet<string>): readonly string[] {
  return [...items].toSorted();
}

/**
 * Extracts ICU argument names, rich-text tags, plural selectors, and select variables
 * from a message template. Throws `I18nError` on invalid ICU syntax.
 */
export function extractPlaceholders(
  message: string,
  locale: string = site.languages.default,
): ExtractedPlaceholders {
  const compiled = tryCompileMessage(message, locale);
  if (compiled === null) {
    throw new I18nError({
      code: "INVALID_ICU",
      key: "",
      locale,
      message: `Invalid ICU syntax in message for locale "${locale}".`,
    });
  }
  const sets: ExtractionSets = {
    variables: new Set<string>(),
    tags: new Set<string>(),
    plurals: new Set<string>(),
    selects: new Set<string>(),
  };
  walkAstForArguments(compiled.getAst(), sets);

  const combined = new Set<string>([...sets.variables, ...sets.tags]);
  return {
    variables: sortedArray(sets.variables),
    tags: sortedArray(sets.tags),
    plurals: sortedArray(sets.plurals),
    selects: sortedArray(sets.selects),
    all: sortedArray(combined),
  };
}

function sameStringList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  return a.every((value, index) => value === b[index]);
}

function validateSingleCatalog(
  catalog: MessageCatalog | Readonly<Record<string, unknown>>,
  locale: string,
): {
  readonly issues: CatalogIssue[];
  readonly parsed: ReadonlyMap<string, ExtractedPlaceholders>;
} {
  const { entries, invalidEntries } = indexCatalog(catalog);
  const issues: CatalogIssue[] = [];
  const parsed = new Map<string, ExtractedPlaceholders>();

  for (const [key, template] of entries) {
    if (template.trim().length === 0) {
      issues.push({
        locale,
        key,
        code: "EMPTY_MESSAGE",
        detail: "Message template must not be empty.",
      });
      continue;
    }
    try {
      parsed.set(key, extractPlaceholders(template, locale));
    } catch {
      issues.push({
        locale,
        key,
        code: "INVALID_ICU",
        detail: "Message template failed ICU syntax compilation.",
      });
    }
  }

  for (const invalid of invalidEntries) {
    issues.push({
      locale,
      key: invalid.key,
      code: "INVALID_VALUE_TYPE",
      detail: `Expected string or nested message catalog, received ${typeof invalid.value}.`,
    });
  }
  return { issues, parsed };
}

function compareTargetEntry(
  key: string,
  englishInfo: ExtractedPlaceholders,
  targetInfo: ExtractedPlaceholders | undefined,
  targetHasKey: boolean,
  targetLocale: string,
  issues: CatalogIssue[],
): void {
  if (!targetHasKey) {
    issues.push({
      locale: targetLocale,
      key,
      code: "MISSING_KEY",
      detail: `Key "${key}" is missing from "${targetLocale}" catalog.`,
    });
    return;
  }
  if (targetInfo === undefined) {
    return;
  }
  if (!sameStringList(englishInfo.variables, targetInfo.variables)) {
    issues.push({
      locale: targetLocale,
      key,
      code: "PLACEHOLDER_MISMATCH",
      detail: `ICU arguments for "${key}" in "${targetLocale}" do not match English.`,
    });
  }
  if (!sameStringList(englishInfo.tags, targetInfo.tags)) {
    issues.push({
      locale: targetLocale,
      key,
      code: "TAG_MISMATCH",
      detail: `Rich-text tags for "${key}" in "${targetLocale}" do not match English.`,
    });
  }
}

/**
 * Checks one target locale catalog against the English reference catalog for
 * ICU validity, completeness, argument parity, and rich-text tag parity.
 */
export function checkCatalogParity(
  englishCatalog: MessageCatalog | Readonly<Record<string, unknown>>,
  targetCatalog: MessageCatalog | Readonly<Record<string, unknown>>,
  targetLocale: string,
): readonly CatalogIssue[] {
  const englishIndex = indexCatalog(englishCatalog);
  const targetValidation = validateSingleCatalog(targetCatalog, targetLocale);
  const issues: CatalogIssue[] = [...targetValidation.issues];
  const targetKeys = indexCatalog(targetCatalog).entries;

  for (const [key, template] of englishIndex.entries) {
    const englishCompiled = tryCompileMessage(template, site.languages.default);
    if (englishCompiled === null) {
      continue;
    }
    const englishInfo = extractPlaceholders(template, site.languages.default);
    compareTargetEntry(
      key,
      englishInfo,
      targetValidation.parsed.get(key),
      targetKeys.has(key),
      targetLocale,
      issues,
    );
  }

  for (const key of targetKeys.keys()) {
    if (!englishIndex.entries.has(key)) {
      issues.push({
        locale: targetLocale,
        key,
        code: "EXTRA_KEY",
        detail: `Key "${key}" does not exist in the English catalog.`,
      });
    }
  }
  return issues;
}

/**
 * Validates the English catalog and any additional locale catalogs for ICU syntax,
 * completeness, and argument/tag parity.
 */
export function validateCatalog(
  englishCatalog: MessageCatalog | Readonly<Record<string, unknown>>,
  catalogs?: Readonly<
    Record<string, MessageCatalog | Readonly<Record<string, unknown>>>
  >,
): CatalogValidationResult {
  const defaultLocale = site.languages.default;
  const englishResult = validateSingleCatalog(englishCatalog, defaultLocale);
  const issues: CatalogIssue[] = [...englishResult.issues];

  if (catalogs !== undefined) {
    for (const [locale, catalog] of Object.entries(catalogs)) {
      if (locale === defaultLocale) {
        continue;
      }
      issues.push(...checkCatalogParity(englishCatalog, catalog, locale));
    }
  }
  return { valid: issues.length === 0, issues };
}

/**
 * Strict validation assertion that throws `I18nError` when any catalog issue is found.
 */
export function assertValidCatalog(
  englishCatalog: MessageCatalog | Readonly<Record<string, unknown>>,
  catalogs?: Readonly<
    Record<string, MessageCatalog | Readonly<Record<string, unknown>>>
  >,
): void {
  const result = validateCatalog(englishCatalog, catalogs);
  const first = result.issues[0];
  if (!result.valid && first !== undefined) {
    throw new I18nError({
      code: "INVALID_CATALOG",
      key: first.key,
      locale: first.locale,
      message: `Catalog validation failed with ${String(result.issues.length)} issue(s): ${first.code} at "${first.key}" (${first.locale}).`,
    });
  }
}
