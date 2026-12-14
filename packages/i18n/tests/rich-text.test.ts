/**
 * Behaviors under test — framework-agnostic rich-text ICU slots and core isolation:
 *
 * 1. `formatRichText` and `t.rich` split ICU `<tag>...</tag>` slots into structured segments
 *    rendered via caller-supplied callbacks, preserving surrounding literal text and order.
 * 2. Interpolated values containing `<script>` or HTML markup remain literal text segments,
 *    never parsed as tags or concatenated into raw HTML.
 * 3. Missing tag renderers or missing arguments log a metadata-only defect (without values/PII)
 *    and return a safe fallback segment without crashing.
 * 4. `@saas/i18n` core (`index.ts`) loads and executes in Node SSR without React.
 */
import { describe, expect, it } from "vitest";

import {
  type RichTextRenderers,
  createTranslator,
  formatRichText,
} from "../index";

interface TestNode {
  readonly tag: string;
  readonly children: readonly (string | TestNode)[];
}

const CATALOG = {
  legal: {
    accept:
      "I accept the <terms>Terms for {appName}</terms> and <privacy>Privacy Policy</privacy>.",
    greeting: "Hi <bold>{name}</bold>, welcome!",
  },
} as const;

describe("formatRichText and t.rich", () => {
  it("renders named ICU slots via caller-supplied callbacks without HTML concatenation", () => {
    const renderers: RichTextRenderers<TestNode> = {
      terms: (children) => ({ tag: "a:terms", children }),
      privacy: (children) => ({ tag: "a:privacy", children }),
    };
    const segments = formatRichText(
      CATALOG,
      "legal.accept",
      { appName: "Splashh" },
      renderers,
    );

    expect(segments).toStrictEqual([
      "I accept the ",
      { tag: "a:terms", children: ["Terms for Splashh"] },
      " and ",
      { tag: "a:privacy", children: ["Privacy Policy"] },
      ".",
    ]);
  });

  it("keeps script-like interpolated strings as escaped literal text rather than tags", () => {
    const t = createTranslator({ englishCatalog: CATALOG });
    const malicious = '<script>alert("xss")</script>';
    const renderers: RichTextRenderers<TestNode> = {
      bold: (children) => ({ tag: "strong", children }),
    };

    const segments = t.rich("legal.greeting", { name: malicious }, renderers);

    expect(segments).toStrictEqual([
      "Hi ",
      { tag: "strong", children: [malicious] },
      ", welcome!",
    ]);
  });

  it("logs a metadata-only defect and returns safe fallback when a tag renderer is missing", () => {
    const defects: unknown[] = [];
    const t = createTranslator({
      englishCatalog: CATALOG,
      safeFallback: "Legal copy unavailable.",
      onDefect: (defect) => defects.push(defect),
    });

    const segments = t.rich(
      "legal.greeting",
      { name: "secret-pii-name" },
      {},
    );

    expect(segments).toStrictEqual(["Legal copy unavailable."]);
    expect(defects).toStrictEqual([
      {
        code: "MISSING_ARGUMENT",
        key: "legal.greeting",
        locale: "en",
        argName: "bold",
      },
    ]);
    expect(JSON.stringify(defects)).not.toContain("secret-pii-name");
  });

  it("executes core entry point in Node SSR without React", async () => {
    const core = await import("../index");
    const translator = core.createTranslator({ englishCatalog: CATALOG });
    expect(
      translator.rich(
        "legal.greeting",
        { name: "Meera" },
        { bold: (children) => `**${children.join("")}**` },
      ),
    ).toStrictEqual(["Hi **Meera**, welcome!"]);
  });
});
