import { Html, Link, Text, render } from "@react-email/components";
import {
  type Formatters,
  type Translator,
  createFormatters,
  createTranslator,
} from "@saas/i18n";
import { Fragment, type ReactNode } from "react";
import { describe, expect, it } from "vitest";

import messages from "./fixtures/en.json";

/**
 * Behaviours under test - test-only localization seam for `@saas/email` (T05.15):
 *
 * 1. The React Email surface consumes the package-root `@saas/i18n` API
 *    (`createTranslator`, `createFormatters`) with an email-owned fixture
 *    catalog under `tests/fixtures`, without `@saas/i18n/react` or production
 *    templates/exports.
 * 2. Rendered email HTML includes ICU interpolation, plural branches, rich-text
 *    slots rendered as caller elements, and explicit `Intl` formatting output.
 * 3. Script-like interpolated values stay escaped text in rendered HTML.
 */

type EmailCatalog = typeof messages;

interface FixtureEmailProps {
  readonly translator: Translator<EmailCatalog>;
  readonly formatters: Formatters;
  readonly name: string;
  readonly count: number;
  readonly productName: string;
}

function FixtureEmail({
  translator,
  formatters,
  name,
  count,
  productName,
}: FixtureEmailProps) {
  const consent = translator.rich<ReactNode>(
    "fixture.consent",
    { productName },
    {
      terms: (children) => (
        <Link href="/fixture-terms">
          {children.map((child, index) => (
            <Fragment key={index}>{child}</Fragment>
          ))}
        </Link>
      ),
    },
  );

  return (
    <Html lang={translator.locale}>
      <Text>{translator.format("fixture.heading", { name })}</Text>
      <Text>{translator.format("fixture.updates", { count })}</Text>
      <Text>{consent}</Text>
      <Text>{formatters.formatNumber(12480)}</Text>
      <Text>
        {formatters.formatDate("2026-12-15T01:30:00.000Z", {
          timeZone: "UTC",
        })}
      </Text>
    </Html>
  );
}

const translator = createTranslator({ englishCatalog: messages });
const formatters = createFormatters({ timeZone: "UTC" });

async function renderFixtureEmail(
  overrides: Partial<
    Pick<FixtureEmailProps, "name" | "count" | "productName">
  > = {},
): Promise<string> {
  const props: FixtureEmailProps = {
    translator,
    formatters,
    name: "Meera",
    count: 2,
    productName: "Fixture Product",
    ...overrides,
  };
  return render(<FixtureEmail {...props} />, { pretty: false });
}

describe("test-only @saas/email localization seam", () => {
  it("renders surface-owned ICU copy, rich text, and Intl formatting through root @saas/i18n", async () => {
    const html = await renderFixtureEmail();

    expect(html).toContain("Fixture email for Meera");
    expect(html).toContain("2 fixture updates");
    expect(html).toContain("12,480");
    expect(html).toContain("Dec 15, 2026");
    expect(html).toMatch(
      /<a[^>]*href="\/fixture-terms"[^>]*>fixture terms<\/a>/u,
    );
    expect(html).toContain("for Fixture Product.");
  });

  it("renders the singular plural branch from the shared catalog", async () => {
    const html = await renderFixtureEmail({ count: 1 });

    expect(html).toContain("1 fixture update");
    expect(html).not.toContain("1 fixture updates");
  });

  it("escapes script-like interpolated values in rendered email HTML", async () => {
    const scriptLike = '<script>alert("fixture")</script>';
    const html = await renderFixtureEmail({ productName: scriptLike });

    expect(html).not.toContain(scriptLike);
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain('<a href="/fixture-terms"');
  });
});
