/**
 * Public and internal contracts for `@saas/i18n`.
 */

/** Recursive JSON-compatible message dictionary owned by each consumer surface. */
export type MessageCatalog = {
  readonly [key: string]: string | MessageCatalog;
};

/** Primitive runtime values accepted by ICU interpolation arguments. */
export type MessagePrimitive = string | number | bigint | boolean | Date;

/** Untyped runtime interpolation map used when catalog strings are dynamic `string`. */
export type MessageValues = Readonly<Record<string, MessagePrimitive>>;

/** Semantic dot-separated key union derived from a nested or flat `MessageCatalog`. */
export type MessageKey<Catalog extends MessageCatalog> =
  string extends keyof Catalog
    ? string
    : {
        [K in Extract<keyof Catalog, string>]: Catalog[K] extends string
          ? K
          : Catalog[K] extends MessageCatalog
            ? `${K}.${MessageKey<Catalog[K]>}`
            : never;
      }[Extract<keyof Catalog, string>];

/** Looks up the leaf string type at a dot-separated key `K` inside `Catalog`. */
export type MessageValueAt<
  Catalog extends MessageCatalog,
  K extends string,
> = K extends keyof Catalog
  ? Catalog[K]
  : K extends `${infer Head}.${infer Tail}`
    ? Head extends keyof Catalog
      ? Catalog[Head] extends MessageCatalog
        ? MessageValueAt<Catalog[Head], Tail>
        : never
      : never
    : never;

type TrimLeft<S extends string> = S extends ` ${infer Rest}`
  ? TrimLeft<Rest>
  : S extends `\n${infer Rest}`
    ? TrimLeft<Rest>
    : S extends `\t${infer Rest}`
      ? TrimLeft<Rest>
      : S;

type TrimRight<S extends string> = S extends `${infer Rest} `
  ? TrimRight<Rest>
  : S extends `${infer Rest}\n`
    ? TrimRight<Rest>
    : S extends `${infer Rest}\t`
      ? TrimRight<Rest>
      : S;

type Trim<S extends string> = TrimLeft<TrimRight<S>>;

type NextBrace<S extends string> =
  S extends `${infer BeforeOpen}{${infer AfterOpen}`
    ? BeforeOpen extends `${infer BeforeClose}}${infer AfterClose}`
      ? {
          readonly kind: "close";
          readonly before: BeforeClose;
          readonly after: `${AfterClose}{${AfterOpen}`;
        }
      : {
          readonly kind: "open";
          readonly before: BeforeOpen;
          readonly after: AfterOpen;
        }
    : S extends `${infer BeforeClose}}${infer AfterClose}`
      ? {
          readonly kind: "close";
          readonly before: BeforeClose;
          readonly after: AfterClose;
        }
      : { readonly kind: "end" };

type SkipBalanced<S extends string, Depth extends readonly unknown[] = []> =
  NextBrace<S> extends infer Token
    ? Token extends {
        readonly kind: "open";
        readonly after: infer After extends string;
      }
      ? SkipBalanced<After, [...Depth, unknown]>
      : Token extends {
            readonly kind: "close";
            readonly after: infer After extends string;
          }
        ? Depth extends [unknown, ...infer Rest]
          ? SkipBalanced<After, Rest>
          : After
        : ""
    : "";

type ParseCommaArgument<
  RawName extends string,
  Rest extends string,
  Stack extends readonly ("text" | "options")[],
> =
  Trim<Rest> extends `plural${infer AfterType}`
    ? AfterType extends `,${infer OptionsBody}`
      ? {
          readonly arg: Trim<RawName>;
          readonly rest: OptionsBody;
          readonly stack: ["options", ...Stack];
        }
      : {
          readonly arg: Trim<RawName>;
          readonly rest: SkipBalanced<Rest>;
          readonly stack: Stack;
        }
    : Trim<Rest> extends `selectordinal${infer AfterType}`
      ? AfterType extends `,${infer OptionsBody}`
        ? {
            readonly arg: Trim<RawName>;
            readonly rest: OptionsBody;
            readonly stack: ["options", ...Stack];
          }
        : {
            readonly arg: Trim<RawName>;
            readonly rest: SkipBalanced<Rest>;
            readonly stack: Stack;
          }
      : Trim<Rest> extends `select${infer AfterType}`
        ? AfterType extends `,${infer OptionsBody}`
          ? {
              readonly arg: Trim<RawName>;
              readonly rest: OptionsBody;
              readonly stack: ["options", ...Stack];
            }
          : {
              readonly arg: Trim<RawName>;
              readonly rest: SkipBalanced<Rest>;
              readonly stack: Stack;
            }
        : {
            readonly arg: Trim<RawName>;
            readonly rest: SkipBalanced<Rest>;
            readonly stack: Stack;
          };

type ParseArgumentHeader<
  S extends string,
  Stack extends readonly ("text" | "options")[],
> = S extends `${infer BeforeComma},${infer AfterComma}`
  ? BeforeComma extends `${infer Name}}${infer AfterClose}`
    ? {
        readonly arg: Trim<Name>;
        readonly rest: `${AfterClose},${AfterComma}`;
        readonly stack: Stack;
      }
    : ParseCommaArgument<BeforeComma, AfterComma, Stack>
  : S extends `${infer RawName}}${infer Rest}`
    ? {
        readonly arg: Trim<RawName>;
        readonly rest: Rest;
        readonly stack: Stack;
      }
    : { readonly arg: never; readonly rest: ""; readonly stack: Stack };

type ScanIcuArgs<
  S extends string,
  Stack extends readonly ("text" | "options")[] = ["text"],
  Acc extends string = never,
> = Stack extends [
  infer Mode,
  ...infer RestStack extends readonly ("text" | "options")[],
]
  ? NextBrace<S> extends infer Token
    ? Mode extends "text"
      ? Token extends {
          readonly kind: "open";
          readonly after: infer After extends string;
        }
        ? ParseArgumentHeader<After, Stack> extends {
            readonly arg: infer Arg extends string;
            readonly rest: infer NextRest extends string;
            readonly stack: infer NextStack extends readonly (
              "text" | "options"
            )[];
          }
          ? ScanIcuArgs<NextRest, NextStack, Acc | Arg>
          : Acc
        : Token extends {
              readonly kind: "close";
              readonly after: infer After extends string;
            }
          ? ScanIcuArgs<After, RestStack, Acc>
          : Acc
      : Token extends {
            readonly kind: "open";
            readonly after: infer After extends string;
          }
        ? ScanIcuArgs<After, ["text", ...Stack], Acc>
        : Token extends {
              readonly kind: "close";
              readonly after: infer After extends string;
            }
          ? ScanIcuArgs<After, RestStack, Acc>
          : Acc
    : Acc
  : Acc;

/** Extracts ICU variable names when `S` is a string literal, or `string` for dynamic JSON strings. */
export type ExtractMessageArgs<S extends string> = string extends S
  ? string
  : ScanIcuArgs<S>;

/** Typed parameter tuple required for formatting message key `K` of `Catalog`. */
export type FormatArgsFor<
  Catalog extends MessageCatalog,
  K extends MessageKey<Catalog>,
> =
  MessageValueAt<Catalog, K> extends infer Msg extends string
    ? string extends Msg
      ? [values?: MessageValues]
      : [ExtractMessageArgs<Msg>] extends [never]
        ? [values?: Readonly<Record<string, never>>]
        : [
            values: {
              readonly [Arg in ExtractMessageArgs<Msg>]: MessagePrimitive;
            },
          ]
    : [values?: MessageValues];

/** Writing direction supported by `@saas/config/site`. */
export type TextDirection = "ltr" | "rtl";

/** Resolved platform language policy sourced from `@saas/config/site`. */
export interface LanguagePolicy {
  readonly defaultLocale: string;
  readonly supportedLocales: readonly string[];
  readonly formattingLocale: string;
  readonly direction: TextDirection;
}

/** Structured defect categories emitted when runtime message formatting hits a problem. */
export type TranslationDefectCode =
  "MISSING_KEY" | "INVALID_ICU" | "MISSING_ARGUMENT" | "FORMAT_ERROR";

/** Metadata-only translation defect payload (never carries interpolated values or PII). */
export interface TranslationDefect {
  readonly code: TranslationDefectCode;
  readonly key: string;
  readonly locale: string;
  readonly argName?: string;
}

/** Extracted ICU variables and named rich-text tags from a single message string. */
export interface ExtractedPlaceholders {
  readonly variables: readonly string[];
  readonly tags: readonly string[];
  readonly plurals: readonly string[];
  readonly selects: readonly string[];
  readonly all: readonly string[];
}

/** Validation failure codes returned by `validateCatalog` and `checkCatalogParity`. */
export type CatalogIssueCode =
  | "EMPTY_MESSAGE"
  | "INVALID_ICU"
  | "INVALID_VALUE_TYPE"
  | "MISSING_KEY"
  | "EXTRA_KEY"
  | "PLACEHOLDER_MISMATCH"
  | "TAG_MISMATCH";

/** Single catalog validation or cross-locale parity issue. */
export interface CatalogIssue {
  readonly locale: string;
  readonly key: string;
  readonly code: CatalogIssueCode;
  readonly detail: string;
}

/** Result returned by `validateCatalog`. */
export interface CatalogValidationResult {
  readonly valid: boolean;
  readonly issues: readonly CatalogIssue[];
}

/** Caller-supplied renderer for a named ICU tag slot such as `<terms>...</terms>`. */
export type RichTextRenderer<TNode> = (
  children: readonly (string | TNode)[],
) => TNode;

/** Map of named ICU tag renderers passed to `formatRichText` or `t.rich`. */
export type RichTextRenderers<TNode> = Readonly<
  Record<string, RichTextRenderer<TNode>>
>;

/** Options for constructing a surface-owned translator instance. */
export interface TranslatorOptions<Catalog extends MessageCatalog> {
  readonly englishCatalog: Catalog;
  readonly catalogs?: Readonly<Record<string, MessageCatalog>>;
  readonly locale?: string;
  readonly fallbackLocale?: string;
  readonly supportedLocales?: readonly string[];
  readonly defaultLocale?: string;
  readonly safeFallback?: string;
  readonly onDefect?: (defect: TranslationDefect) => void;
}

/** Translator instance scoped to one resolved locale with safe fallback and rich-text support. */
export interface Translator<Catalog extends MessageCatalog> {
  readonly locale: string;
  readonly fallbackChain: readonly string[];
  hasKey(key: string): key is MessageKey<Catalog>;
  format<K extends MessageKey<Catalog>>(
    key: K,
    ...args: FormatArgsFor<Catalog, K>
  ): string;
  formatStrict<K extends MessageKey<Catalog>>(
    key: K,
    ...args: FormatArgsFor<Catalog, K>
  ): string;
  rich<TNode, K extends MessageKey<Catalog>>(
    key: K,
    values: MessageValues | undefined,
    renderers: RichTextRenderers<TNode>,
  ): readonly (string | TNode)[];
}

/** Options for `createFormatters`. */
export interface FormattersOptions {
  readonly locale?: string;
  readonly timeZone?: string;
}

/** Options for `formatRelativeTime`. */
export interface RelativeTimeOptions {
  readonly baseDate?: Date | number | string;
  readonly style?: Intl.RelativeTimeFormatStyle;
  readonly numeric?: Intl.RelativeTimeFormatNumeric;
}

/** Date/time formatting options supporting per-call IANA timezone overrides. */
export type DateTimeFormatWithZoneOptions = Intl.DateTimeFormatOptions & {
  readonly timeZone?: string;
};

/** Shared locale- and timezone-explicit `Intl` + `date-fns` formatting helpers. */
export interface Formatters {
  readonly locale: string;
  readonly timeZone: string;
  formatNumber(
    value: number | bigint,
    options?: Intl.NumberFormatOptions,
  ): string;
  formatCurrency(
    value: number | bigint,
    currency?: string,
    options?: Intl.NumberFormatOptions,
  ): string;
  formatDate(
    value: Date | number | string,
    options?: DateTimeFormatWithZoneOptions,
  ): string;
  formatTime(
    value: Date | number | string,
    options?: DateTimeFormatWithZoneOptions,
  ): string;
  formatDateTime(
    value: Date | number | string,
    options?: DateTimeFormatWithZoneOptions,
  ): string;
  formatRelativeTime(
    value: Date | number | string,
    options?: RelativeTimeOptions,
  ): string;
  formatList(
    items: readonly string[],
    options?: Intl.ListFormatOptions,
  ): string;
  formatPluralCategory(
    value: number,
    options?: Intl.PluralRulesOptions,
  ): Intl.LDMLPluralRule;
  formatRegionName(
    regionCode: string,
    options?: Omit<Intl.DisplayNamesOptions, "type">,
  ): string | undefined;
  formatLanguageName(
    languageCode: string,
    options?: Omit<Intl.DisplayNamesOptions, "type">,
  ): string | undefined;
}

/** Literal UI copy detected by `scanSourceForLiteralCopy`. */
export interface LiteralCopyFinding {
  readonly line: number;
  readonly column: number;
  readonly kind: "text" | "attribute";
  readonly text: string;
  readonly attribute?: string;
  readonly filePath?: string;
}
