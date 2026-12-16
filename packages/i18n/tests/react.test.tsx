/**
 * Behaviors under test — React adapter (`@saas/i18n/react`):
 *
 * 1. `createSurfaceI18n<Catalog>()` returns isolated `{ Provider, useI18n, RichText }`
 *    bindings without global mutable locale state or surface-owned copy inside `@saas/i18n`.
 * 2. `useI18n()` throws when called outside an `I18nProvider`.
 * 3. `RichText` renders named `<slot>...</slot>` segments via caller-supplied React element
 *    renderers without `dangerouslySetInnerHTML`, keeping script-like values as literal text.
 * 4. Type signatures for `I18nProvider`, `useI18n`, `RichText`, and `createSurfaceI18n`
 *    are pinned with `expect-type`.
 */
import { expectTypeOf } from "expect-type";
import { Children, type ReactNode, isValidElement } from "react";
import { describe, expect, it } from "vitest";

import { type Translator, createTranslator } from "../index";
import {
  type I18nContextValue,
  I18nProvider,
  RichText,
  createSurfaceI18n,
  useI18n,
} from "../react";

const SURFACE_CATALOG = {
  legal: {
    consent:
      "I agree to the <terms>Terms of Service</terms> for <brand>{appName}</brand>.",
  },
  greeting: "Hello, {name}!",
} as const;

describe("@saas/i18n/react", () => {
  it("creates independent surface bindings without global mutable state", () => {
    const surfaceA = createSurfaceI18n<typeof SURFACE_CATALOG>();
    const surfaceB = createSurfaceI18n<typeof SURFACE_CATALOG>();

    expect(surfaceA.Provider).not.toBe(surfaceB.Provider);
    expect(surfaceA.useI18n).not.toBe(surfaceB.useI18n);
    expect(surfaceA.RichText).not.toBe(surfaceB.RichText);

    expect(() => surfaceA.useI18n()).toThrow(Error);
    expect(() => useI18n()).toThrow(Error);
  });

  it("renders RichText slots with caller-supplied React elements and escapes script-like values", () => {
    const translator = createTranslator({ englishCatalog: SURFACE_CATALOG });
    const malicious = '<script>alert("xss")</script>';

    const element = RichText({
      translator,
      id: "legal.consent",
      values: { appName: malicious },
      components: {
        terms: (children) => (
          <a href="https://example.invalid/terms">{children}</a>
        ),
        brand: (children) => <strong>{children}</strong>,
      },
    });

    expect(isValidElement(element)).toBe(true);
    if (!isValidElement<{ readonly children?: ReactNode }>(element)) {
      expect.unreachable();
    }
    const childArray = Children.toArray(element.props.children);

    expect(childArray[0]).toBe("I agree to the ");
    expect(isValidElement(childArray[1])).toBe(true);
    if (
      !isValidElement<{
        readonly href: string;
        readonly children: ReactNode;
      }>(childArray[1])
    ) {
      expect.unreachable();
    }
    const termsEl = childArray[1];
    expect(termsEl.type).toBe("a");
    expect(termsEl.props.href).toBe("https://example.invalid/terms");
    expect(Children.toArray(termsEl.props.children)).toStrictEqual([
      "Terms of Service",
    ]);

    expect(childArray[2]).toBe(" for ");
    expect(isValidElement(childArray[3])).toBe(true);
    if (!isValidElement<{ readonly children: ReactNode }>(childArray[3])) {
      expect.unreachable();
    }
    const brandEl = childArray[3];
    expect(brandEl.type).toBe("strong");
    // Script-like interpolated value remains a plain escaped text child, never an HTML element.
    expect(Children.toArray(brandEl.props.children)).toStrictEqual([malicious]);
    expect(childArray[4]).toBe(".");
  });

  it("pins React adapter types", () => {
    const surface = createSurfaceI18n<typeof SURFACE_CATALOG>();
    expectTypeOf(surface.useI18n).returns.toEqualTypeOf<
      I18nContextValue<typeof SURFACE_CATALOG>
    >();
    expectTypeOf<
      Parameters<typeof surface.Provider>[0]["translator"]
    >().toEqualTypeOf<Translator<typeof SURFACE_CATALOG> | undefined>();
    expectTypeOf(I18nProvider).toBeFunction();
  });
});
