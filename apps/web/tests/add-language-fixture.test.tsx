// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — T05.16 React I18nProvider add-a-language RTL fixture:
 *
 * 1. Rendering `@saas/i18n/react` `I18nProvider` with a local second RTL locale (`ar`,
 *    `dir: "rtl"`, formatting locale `ar-EG`, and saved IANA `timeZone: "Asia/Kolkata"`)
 *    exposes `dir`, `lang`, translated plurals, rich-text slots, and `ar-EG` `Intl` numbers
 *    without mutating runtime `site.languages`.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Database, API authorization, and network concurrency checks do not apply to static
 *   i18n provider rendering.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { site } from "@saas/config/site";
import { type LanguagePolicy, type MessageCatalog } from "@saas/i18n";
import { I18nProvider, RichText, useI18n } from "@saas/i18n/react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

expect.extend(jestDomMatchers);

afterEach(() => {
  cleanup();
});

const ENGLISH_FIXTURE = {
  common: {
    brand: "Splashh",
    legal: "Accept <terms>Terms</terms> for {productName}.",
  },
  counts: {
    subscribers:
      "{count, plural, zero {No subscribers} one {# subscriber} two {# subscribers} few {# subscribers} many {# subscribers} other {# subscribers}}",
  },
} as const satisfies MessageCatalog;

const ARABIC_FIXTURE = {
  common: {
    brand: "سبلاش",
    legal: "وافق على <terms>الشروط</terms> لـ {productName}.",
  },
  counts: {
    subscribers:
      "{count, plural, zero {لا يوجد مشتركون} one {مشترك واحد} two {مشتركان} few {# مشتركين} many {# مشتركًا} other {# مشترك}}",
  },
} as const satisfies MessageCatalog;

function buildRtlLanguageFixture(): LanguagePolicy {
  return {
    defaultLocale: site.languages.default,
    supportedLocales: [...site.languages.supported, "ar"],
    formattingLocale: "ar-EG",
    direction: "rtl",
  };
}

function FixtureProbe({ productName }: { readonly productName: string }) {
  const {
    locale,
    formattingLocale,
    direction,
    timeZone,
    translator,
    formatters,
  } = useI18n();

  return (
    <div data-testid="probe" dir={direction} lang={locale}>
      <span data-testid="meta">
        {`${locale}|${formattingLocale}|${direction}|${timeZone}`}
      </span>
      <span data-testid="plural">
        {translator.format("counts.subscribers", { count: 2 })}
      </span>
      <span data-testid="date">
        {formatters.formatDate("2026-12-15T01:30:00.000Z")}
      </span>
      <span data-testid="number">{formatters.formatNumber(12480)}</span>
      <span data-testid="rich">
        <RichText
          id="common.legal"
          values={{ productName }}
          components={{
            terms: (children) => <strong>{children}</strong>,
          }}
        />
      </span>
    </div>
  );
}

describe("T05.16 React I18nProvider RTL fixture", () => {
  it("renders React I18nProvider with RTL direction, ar-EG formattingLocale, and saved timezone", () => {
    const fixturePolicy = buildRtlLanguageFixture();
    render(
      <I18nProvider
        englishCatalog={ENGLISH_FIXTURE}
        catalogs={{ ar: ARABIC_FIXTURE }}
        locale="ar"
        supportedLocales={fixturePolicy.supportedLocales}
        formattingLocale={fixturePolicy.formattingLocale}
        direction={fixturePolicy.direction}
        timeZone="Asia/Kolkata"
      >
        <FixtureProbe productName={site.name} />
      </I18nProvider>,
    );

    const probe = screen.getByTestId("probe");
    expect(probe).toHaveAttribute("dir", "rtl");
    expect(probe).toHaveAttribute("lang", "ar");
    expect(screen.getByTestId("meta")).toHaveTextContent(
      "ar|ar-EG|rtl|Asia/Kolkata",
    );
    expect(screen.getByTestId("plural")).toHaveTextContent("مشتركان");
    expect(screen.getByTestId("number")).toHaveTextContent("١٢٬٤٨٠");
    expect(screen.getByTestId("rich")).toHaveTextContent(
      `وافق على الشروط لـ ${site.name}.`,
    );
  });
});
