import {
  Fragment,
  type ReactElement,
  type ReactNode,
  createContext,
  createElement,
  useContext,
  useMemo,
} from "react";

import {
  type Formatters,
  type MessageCatalog,
  type MessageKey,
  type MessageValues,
  type RichTextRenderers,
  type TextDirection,
  type TranslationDefect,
  type Translator,
  createFormatters,
  createTranslator,
  getLanguagePolicy,
} from "./index.ts";

/** Caller-supplied map of `<slot>` renderers returning React nodes. */
export type RichTextComponentMap = Readonly<
  Record<string, (children: ReactNode) => ReactNode>
>;

/** Context value exposed by `I18nProvider` and `useI18n`. */
export interface I18nContextValue<
  Catalog extends MessageCatalog = MessageCatalog,
> {
  readonly translator: Translator<Catalog>;
  readonly formatters: Formatters;
  readonly locale: string;
  readonly formattingLocale: string;
  readonly timeZone: string;
  readonly direction: TextDirection;
}

/** Props accepted by `I18nProvider` and surface `Provider` components. */
export interface I18nProviderProps<
  Catalog extends MessageCatalog = MessageCatalog,
> {
  readonly translator?: Translator<Catalog> | undefined;
  readonly englishCatalog?: Catalog | undefined;
  readonly catalogs?: Readonly<Record<string, MessageCatalog>> | undefined;
  readonly locale?: string | undefined;
  readonly fallbackLocale?: string | undefined;
  readonly supportedLocales?: readonly string[] | undefined;
  readonly formattingLocale?: string | undefined;
  readonly direction?: TextDirection | undefined;
  readonly timeZone?: string | undefined;
  readonly safeFallback?: string | undefined;
  readonly onDefect?: ((defect: TranslationDefect) => void) | undefined;
  readonly children: ReactNode;
}

/** Props accepted by `RichText` components. */
export interface RichTextProps<
  Catalog extends MessageCatalog = MessageCatalog,
  K extends MessageKey<Catalog> = MessageKey<Catalog>,
> {
  readonly id: K;
  readonly values?: MessageValues | undefined;
  readonly components?: RichTextComponentMap | undefined;
  readonly translator?: Translator<Catalog> | undefined;
}

/** Surface-scoped React i18n bindings returned by `createSurfaceI18n`. */
export interface SurfaceI18n<Catalog extends MessageCatalog> {
  readonly Provider: (props: I18nProviderProps<Catalog>) => ReactElement;
  readonly useI18n: () => I18nContextValue<Catalog>;
  readonly RichText: <K extends MessageKey<Catalog>>(
    props: RichTextProps<Catalog, K>,
  ) => ReactElement;
}

function resolveSurfaceTranslator<Catalog extends MessageCatalog>(
  props: I18nProviderProps<Catalog>,
): Translator<Catalog> {
  if (props.translator !== undefined) {
    return props.translator;
  }
  if (props.englishCatalog === undefined) {
    throw new Error(
      "I18nProvider requires either a `translator` or `englishCatalog` prop.",
    );
  }
  return createTranslator({
    englishCatalog: props.englishCatalog,
    ...(props.catalogs !== undefined ? { catalogs: props.catalogs } : {}),
    ...(props.locale !== undefined ? { locale: props.locale } : {}),
    ...(props.fallbackLocale !== undefined
      ? { fallbackLocale: props.fallbackLocale }
      : {}),
    ...(props.supportedLocales !== undefined
      ? { supportedLocales: props.supportedLocales }
      : {}),
    ...(props.safeFallback !== undefined
      ? { safeFallback: props.safeFallback }
      : {}),
    ...(props.onDefect !== undefined ? { onDefect: props.onDefect } : {}),
  });
}

function renderRichSegments<
  Catalog extends MessageCatalog,
  K extends MessageKey<Catalog>,
>(
  translator: Translator<Catalog>,
  id: K,
  values: MessageValues | undefined,
  components: RichTextComponentMap | undefined,
): ReactElement {
  const renderers: RichTextRenderers<ReactNode> = {};
  const mutableRenderers = renderers as Record<
    string,
    (children: readonly (string | ReactNode)[]) => ReactNode
  >;
  if (components !== undefined) {
    for (const [slotName, renderSlot] of Object.entries(components)) {
      mutableRenderers[slotName] = (children) => {
        const node =
          children.length === 1
            ? children[0]
            : createElement(Fragment, null, ...children);
        return renderSlot(node);
      };
    }
  }
  const segments = translator.rich(id, values, renderers);
  return createElement(Fragment, null, ...segments);
}

function createSurfaceProvider<Catalog extends MessageCatalog>(
  Context: ReturnType<typeof createContext<I18nContextValue<Catalog> | null>>,
): (props: I18nProviderProps<Catalog>) => ReactElement {
  return function Provider(props: I18nProviderProps<Catalog>): ReactElement {
    const policy = getLanguagePolicy();
    const translator = useMemo(
      () => resolveSurfaceTranslator(props),
      [
        props.translator,
        props.englishCatalog,
        props.catalogs,
        props.locale,
        props.fallbackLocale,
        props.supportedLocales,
        props.safeFallback,
        props.onDefect,
      ],
    );
    const formatters = useMemo(
      () =>
        createFormatters({
          locale: props.formattingLocale ?? policy.formattingLocale,
          ...(props.timeZone !== undefined ? { timeZone: props.timeZone } : {}),
        }),
      [props.formattingLocale, policy.formattingLocale, props.timeZone],
    );
    const direction = props.direction ?? policy.direction;
    const value = useMemo<I18nContextValue<Catalog>>(
      () => ({
        translator,
        formatters,
        locale: translator.locale,
        formattingLocale: formatters.locale,
        timeZone: formatters.timeZone,
        direction,
      }),
      [translator, formatters, direction],
    );
    return createElement(Context.Provider, { value }, props.children);
  };
}

function createSurfaceRichText<Catalog extends MessageCatalog>(
  useSurfaceI18n: () => I18nContextValue<Catalog>,
): <K extends MessageKey<Catalog>>(
  props: RichTextProps<Catalog, K>,
) => ReactElement {
  function ContextRichText<K extends MessageKey<Catalog>>(
    props: Omit<RichTextProps<Catalog, K>, "translator">,
  ): ReactElement {
    const { translator } = useSurfaceI18n();
    return renderRichSegments(
      translator,
      props.id,
      props.values,
      props.components,
    );
  }

  return function SurfaceRichText<K extends MessageKey<Catalog>>(
    props: RichTextProps<Catalog, K>,
  ): ReactElement {
    if (props.translator !== undefined) {
      return renderRichSegments(
        props.translator,
        props.id,
        props.values,
        props.components,
      );
    }
    return createElement(ContextRichText, {
      id: props.id,
      values: props.values,
      components: props.components,
    });
  };
}

/**
 * Creates strongly typed, isolated React i18n bindings (`Provider`, `useI18n`, `RichText`)
 * for a single consumer surface without global mutable locale state.
 */
export function createSurfaceI18n<
  Catalog extends MessageCatalog = MessageCatalog,
>(): SurfaceI18n<Catalog> {
  const Context = createContext<I18nContextValue<Catalog> | null>(null);

  function useSurfaceI18n(): I18nContextValue<Catalog> {
    const context = useContext(Context);
    if (context === null) {
      throw new Error("useI18n must be used within an I18nProvider.");
    }
    return context;
  }

  return {
    Provider: createSurfaceProvider(Context),
    useI18n: useSurfaceI18n,
    RichText: createSurfaceRichText(useSurfaceI18n),
  };
}

const defaultSurface = createSurfaceI18n<MessageCatalog>();

/** Generic React provider for `@saas/i18n/react`. */
export const I18nProvider = defaultSurface.Provider;

/** Generic React hook reading the nearest `I18nProvider`. */
export const useI18n = defaultSurface.useI18n;

/** Renders named ICU `<slot>...</slot>` segments via caller-supplied React callbacks. */
export function RichText<
  Catalog extends MessageCatalog = MessageCatalog,
  K extends MessageKey<Catalog> = MessageKey<Catalog>,
>(props: RichTextProps<Catalog, K>): ReactElement {
  if (props.translator !== undefined) {
    return renderRichSegments(
      props.translator,
      props.id,
      props.values,
      props.components,
    );
  }
  return createElement(defaultSurface.RichText, {
    id: props.id as string,
    values: props.values,
    components: props.components,
  });
}
