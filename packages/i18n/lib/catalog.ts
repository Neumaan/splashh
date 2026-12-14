import { IntlMessageFormat } from "intl-messageformat";

import type { MessageCatalog, TranslationDefectCode } from "./types.ts";

/** ICU AST node type discriminators from FormatJS `intl-messageformat`. */
export const ICU_AST_TYPE = {
  literal: 0,
  argument: 1,
  number: 2,
  date: 3,
  time: 4,
  select: 5,
  plural: 6,
  pound: 7,
  tag: 8,
} as const;

export type IcuAstNode = ReturnType<IntlMessageFormat["getAst"]>[number];

/**
 * Structured error thrown by strict i18n formatting and catalog assertion APIs.
 * Never embeds interpolated user values in `message`.
 */
export class I18nError extends Error {
  readonly code: TranslationDefectCode | "INVALID_CATALOG";
  readonly key: string;
  readonly locale: string;
  readonly argName?: string;

  constructor(options: {
    readonly code: TranslationDefectCode | "INVALID_CATALOG";
    readonly key: string;
    readonly locale: string;
    readonly message: string;
    readonly argName?: string;
  }) {
    super(options.message);
    this.name = "I18nError";
    this.code = options.code;
    this.key = options.key;
    this.locale = options.locale;
    if (options.argName !== undefined) {
      this.argName = options.argName;
    }
  }
}

export interface FlattenedEntry {
  readonly key: string;
  readonly value: unknown;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function collectCatalogEntries(
  node: Record<string, unknown>,
  prefix: string,
  output: Map<string, string>,
  invalidEntries: FlattenedEntry[],
): void {
  for (const [segment, value] of Object.entries(node)) {
    const fullKey = prefix.length === 0 ? segment : `${prefix}.${segment}`;
    if (segment.length === 0) {
      invalidEntries.push({ key: fullKey, value });
      continue;
    }
    if (typeof value === "string") {
      output.set(fullKey, value);
      continue;
    }
    if (isPlainRecord(value)) {
      collectCatalogEntries(value, fullKey, output, invalidEntries);
      continue;
    }
    invalidEntries.push({ key: fullKey, value });
  }
}

/**
 * Flattens a nested JSON catalog into dot-separated keys while tracking any non-string leaves.
 */
export function indexCatalog(catalog: MessageCatalog): {
  readonly entries: ReadonlyMap<string, string>;
  readonly invalidEntries: readonly FlattenedEntry[];
} {
  const entries = new Map<string, string>();
  const invalidEntries: FlattenedEntry[] = [];
  if (!isPlainRecord(catalog)) {
    invalidEntries.push({ key: "", value: catalog });
    return { entries, invalidEntries };
  }
  collectCatalogEntries(catalog, "", entries, invalidEntries);
  return { entries, invalidEntries };
}

/**
 * Compiles one ICU message for `locale`. Returns `null` when syntax is invalid.
 */
export function tryCompileMessage(
  template: string,
  locale: string,
): IntlMessageFormat | null {
  try {
    return new IntlMessageFormat(template, locale);
  } catch {
    return null;
  }
}
