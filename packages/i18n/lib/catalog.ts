import { IntlMessageFormat } from "intl-messageformat";

import type { TranslationDefectCode } from "./types.ts";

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
export type IcuAstBranch = readonly { readonly value: IcuAstNode[] }[];

export type ClassifiedIcuNode =
  | {
      readonly kind: "literal";
      readonly value: string;
      readonly start: number | undefined;
      readonly end: number | undefined;
    }
  | { readonly kind: "variable"; readonly value: string }
  | {
      readonly kind: "select";
      readonly value: string;
      readonly branches: IcuAstBranch;
    }
  | {
      readonly kind: "plural";
      readonly value: string;
      readonly branches: IcuAstBranch;
    }
  | {
      readonly kind: "tag";
      readonly value: string;
      readonly children: IcuAstNode[];
    }
  | { readonly kind: "other" };

/** Classifies a FormatJS AST node without unsafe enum comparisons. */
export function classifyIcuNode(node: IcuAstNode): ClassifiedIcuNode {
  const kind: number = node.type;
  if (kind === ICU_AST_TYPE.literal && "value" in node) {
    const loc = "location" in node ? node.location : undefined;
    return {
      kind: "literal",
      value: node.value,
      start: loc?.start.offset,
      end: loc?.end.offset,
    };
  }
  if ("options" in node && "pluralType" in node) {
    return {
      kind: "plural",
      value: node.value,
      branches: Object.values(node.options),
    };
  }
  if ("options" in node) {
    return {
      kind: "select",
      value: node.value,
      branches: Object.values(node.options),
    };
  }
  if ("children" in node) {
    return {
      kind: "tag",
      value: node.value,
      children: node.children,
    };
  }
  if (
    "value" in node &&
    (kind === ICU_AST_TYPE.argument ||
      kind === ICU_AST_TYPE.number ||
      kind === ICU_AST_TYPE.date ||
      kind === ICU_AST_TYPE.time)
  ) {
    return { kind: "variable", value: node.value };
  }
  return { kind: "other" };
}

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
export function indexCatalog(catalog: unknown): {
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
