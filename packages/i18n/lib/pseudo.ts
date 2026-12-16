import { site } from "@saas/config/site";
import { IntlMessageFormat } from "intl-messageformat";

import { I18nError, classifyIcuNode } from "./catalog.ts";
import type { MessageCatalog } from "./types.ts";

const ACCENT_MAP: Readonly<Record<string, string>> = {
  a: "á",
  b: "ƀ",
  c: "ç",
  d: "ð",
  e: "é",
  f: "ƒ",
  g: "ĝ",
  h: "ĥ",
  i: "ï",
  j: "ĵ",
  k: "ķ",
  l: "ļ",
  m: "ɱ",
  n: "ñ",
  o: "ö",
  p: "þ",
  q: "ǫ",
  r: "ř",
  s: "š",
  t: "ţ",
  u: "ü",
  v: "ṽ",
  w: "ŵ",
  x: "ẋ",
  y: "ý",
  z: "ž",
  A: "Å",
  B: "Ɓ",
  C: "Ç",
  D: "Ð",
  E: "É",
  F: "Ƒ",
  G: "Ĝ",
  H: "Ĥ",
  I: "Ï",
  J: "Ĵ",
  K: "Ķ",
  L: "Ļ",
  M: "Ḿ",
  N: "Ñ",
  O: "Ö",
  P: "Þ",
  Q: "Ǫ",
  R: "Ř",
  S: "Š",
  T: "Ţ",
  U: "Ü",
  V: "Ṽ",
  W: "Ŵ",
  X: "Ẋ",
  Y: "Ý",
  Z: "Ž",
};

const EXPANDED_VOWELS = new Set([
  "a",
  "e",
  "i",
  "o",
  "u",
  "A",
  "E",
  "I",
  "O",
  "U",
]);

interface LiteralSpan {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

function collectLiteralSpans(
  nodes: ReturnType<IntlMessageFormat["getAst"]>,
  spans: LiteralSpan[],
): void {
  for (const node of nodes) {
    const classified = classifyIcuNode(node);
    if (classified.kind === "literal") {
      if (classified.start !== undefined && classified.end !== undefined) {
        spans.push({
          start: classified.start,
          end: classified.end,
          text: classified.value,
        });
      }
      continue;
    }
    if (classified.kind === "select" || classified.kind === "plural") {
      for (const option of classified.branches) {
        collectLiteralSpans(option.value, spans);
      }
      continue;
    }
    if (classified.kind === "tag") {
      collectLiteralSpans(classified.children, spans);
    }
  }
}

function pseudoTransformLiteral(text: string): string {
  let out = "";
  for (const char of text) {
    const mapped = ACCENT_MAP[char];
    if (mapped === undefined) {
      out += escapeIcuChar(char);
      continue;
    }
    out += EXPANDED_VOWELS.has(char) ? `${mapped}${mapped}` : mapped;
  }
  return out;
}

function escapeIcuChar(char: string): string {
  if (char === "'") {
    return "''";
  }
  if (char === "{" || char === "}" || char === "<" || char === "#") {
    return `'${char}'`;
  }
  return char;
}

/**
 * Dev/test-only pseudo-locale transform that expands literal text with accented
 * characters and `[...]` markers while preserving ICU arguments, plurals, selects,
 * and `<tag>...</tag>` slots. Never enabled in production `site.languages.supported`.
 */
export function toPseudoLocale(message: string): string {
  let compiled: IntlMessageFormat;
  try {
    compiled = new IntlMessageFormat(
      message,
      site.languages.default,
      undefined,
      {
        captureLocation: true,
      },
    );
  } catch {
    throw new I18nError({
      code: "INVALID_ICU",
      key: "",
      locale: site.languages.default,
      message: "Cannot pseudo-localize an invalid ICU message.",
    });
  }

  const spans: LiteralSpan[] = [];
  collectLiteralSpans(compiled.getAst(), spans);
  spans.sort((a, b) => a.start - b.start);

  let cursor = 0;
  let result = "";
  for (const span of spans) {
    if (span.start < cursor || span.end < span.start) {
      continue;
    }
    result += message.slice(cursor, span.start);
    result += pseudoTransformLiteral(span.text);
    cursor = span.end;
  }
  result += message.slice(cursor);
  return `[${result}]`;
}

export type PseudoCatalog<Catalog extends MessageCatalog> = {
  readonly [K in keyof Catalog]: Catalog[K] extends string
    ? string
    : Catalog[K] extends MessageCatalog
      ? PseudoCatalog<Catalog[K]>
      : never;
};

/**
 * Dev/test-only helper that converts every leaf message in a nested catalog using
 * `toPseudoLocale` while keeping keys and ICU syntax intact.
 */
export function createPseudoCatalog<Catalog extends MessageCatalog>(
  catalog: Catalog,
): PseudoCatalog<Catalog>;
export function createPseudoCatalog(catalog: MessageCatalog): MessageCatalog {
  const transformed: Record<string, string | MessageCatalog> = {};
  for (const [key, value] of Object.entries(catalog)) {
    transformed[key] =
      typeof value === "string"
        ? toPseudoLocale(value)
        : createPseudoCatalog(value);
  }
  return transformed;
}
