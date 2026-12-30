// @vitest-environment node
import type { PageTheme } from "@saas/api-contract";
import { defaultThemePresetId, themePresets } from "@saas/config/themes";
import * as fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  defaultPageTheme,
  PageRenderer,
  resolveThemeAppearance,
  themeStylesheet,
  type RenderablePageDocument,
} from "../index";
import {
  PUBLISHED_BLOCKS,
  PUBLISHED_DOCUMENT,
  RENDERER_LABELS,
  RENDER_NOW,
} from "./fixtures.ts";

/**
 * The T08.01 theme seam: resolution precedence with provenance, the default
 * preset fallback and the generated CSS-variable stylesheet the editor
 * preview and the public host share.
 */

const PEACH = themePresets.find((preset) => preset.id === defaultThemePresetId);
const BLOCK_ID = "01980100-0000-7000-8000-000000000001";
const SECTION_ID = "01980100-0000-7000-8000-0000000000f1";

function baseTheme(): PageTheme {
  return defaultPageTheme();
}

function withTypeDefault(theme: PageTheme): PageTheme {
  return {
    ...theme,
    typeDefaults: { link: { controls: { linkStyle: "outline" } } },
  };
}

function withSectionOverride(theme: PageTheme): PageTheme {
  return {
    ...theme,
    overrides: {
      ...theme.overrides,
      sections: {
        ...theme.overrides?.sections,
        [SECTION_ID]: { controls: { shadow: "soft", linkStyle: "filled" } },
      },
    },
  };
}

function withBlockOverride(theme: PageTheme): PageTheme {
  return {
    ...theme,
    overrides: {
      ...theme.overrides,
      blocks: {
        ...theme.overrides?.blocks,
        [BLOCK_ID]: { controls: { linkStyle: "filled", corners: "square" } },
      },
    },
  };
}

describe("default page theme (T08.01)", () => {
  it("returns the complete Peach starter theme in fixed light", () => {
    const theme = defaultPageTheme();
    expect(theme.presetId).toBe("peach");
    expect(theme.mode).toBe("fixed-light");
    expect(theme.light).toStrictEqual(PEACH?.light);
    expect(theme.dark).toStrictEqual(PEACH?.dark);
    expect(theme.typeDefaults).toBeUndefined();
    expect(theme.overrides).toBeUndefined();
  });
});

describe("theme resolution with provenance (T08.01)", () => {
  it("falls back to the default preset when the document carries no theme", () => {
    const resolved = resolveThemeAppearance(undefined, "light");
    expect(resolved.values).toStrictEqual(PEACH?.light);
    expect(new Set(Object.values(resolved.provenance))).toEqual(
      new Set(["theme"]),
    );
  });

  it("resolves each property independently through theme -> type -> section -> block", () => {
    const theme = withBlockOverride(
      withSectionOverride(withTypeDefault(baseTheme())),
    );
    const resolved = resolveThemeAppearance(theme, "light", {
      blockType: "link",
      blockId: BLOCK_ID,
      sectionId: SECTION_ID,
    });
    expect(resolved.values.controls.linkStyle).toBe("filled");
    expect(resolved.provenance["controls.linkStyle"]).toBe("block");
    expect(resolved.values.controls.shadow).toBe("soft");
    expect(resolved.provenance["controls.shadow"]).toBe("section");
    expect(resolved.values.controls.corners).toBe("square");
    expect(resolved.provenance["controls.corners"]).toBe("block");
    expect(resolved.values.controls.entrance).toBe(
      PEACH?.light.controls.entrance,
    );
    expect(resolved.provenance["controls.entrance"]).toBe("theme");
    expect(resolved.values.palette).toStrictEqual(PEACH?.light.palette);
    expect(resolved.provenance["palette.page"]).toBe("theme");
  });

  it("resolves the type-level default for one type without touching others", () => {
    const theme = withTypeDefault(baseTheme());
    const link = resolveThemeAppearance(theme, "light", { blockType: "link" });
    expect(link.values.controls.linkStyle).toBe("outline");
    expect(link.provenance["controls.linkStyle"]).toBe("type");
    const header = resolveThemeAppearance(theme, "light", {
      blockType: "header",
    });
    expect(header.values.controls.linkStyle).toBe("filled");
    expect(header.provenance["controls.linkStyle"]).toBe("theme");
  });

  it("resolves both variants from their own value sets", () => {
    const theme = baseTheme();
    expect(resolveThemeAppearance(theme, "dark").values.palette).toStrictEqual(
      PEACH?.dark.palette,
    );
  });

  it("replaces the backdrop as a whole value", () => {
    const theme: PageTheme = {
      ...baseTheme(),
      overrides: {
        blocks: {
          [BLOCK_ID]: {
            backdrop: { kind: "solid", color: "#101010" },
          },
        },
      },
    };
    const resolved = resolveThemeAppearance(theme, "light", {
      blockId: BLOCK_ID,
    });
    expect(resolved.values.backdrop).toStrictEqual({
      kind: "solid",
      color: "#101010",
    });
    expect(resolved.provenance["backdrop"]).toBe("block");
  });
});

describe("theme stylesheet (T08.01)", () => {
  it("emits the light variant for fixed-light mode", () => {
    const css = themeStylesheet({
      theme: baseTheme(),
      blocks: [],
    });
    expect(css).toContain(`--spr-theme-bg:${PEACH?.light.palette.page}`);
    expect(css).not.toContain("prefers-color-scheme");
    expect(css).not.toContain(PEACH ? PEACH.dark.palette.page : "");
  });

  it("emits the dark variant for fixed-dark mode", () => {
    const theme = { ...baseTheme(), mode: "fixed-dark" as const };
    const css = themeStylesheet({ theme, blocks: [] });
    expect(css).toContain(`--spr-theme-bg:${PEACH?.dark.palette.page}`);
    expect(css).not.toContain("prefers-color-scheme");
  });

  it("emits both variants with a dark media query for visitor-system", () => {
    const theme = { ...baseTheme(), mode: "visitor-system" as const };
    const css = themeStylesheet({ theme, blocks: [] });
    expect(css).toContain(`--spr-theme-bg:${PEACH?.light.palette.page}`);
    expect(css).toContain("@media (prefers-color-scheme: dark)");
    expect(css).toContain(`--spr-theme-bg:${PEACH?.dark.palette.page}`);
  });

  it("maps the finite controls into CSS values", () => {
    const css = themeStylesheet({ theme: baseTheme(), blocks: [] });
    expect(css).toContain("--spr-theme-radius:9999px");
    expect(css).toContain("--spr-theme-button-height:52px");
    expect(css).toContain("--spr-theme-block-gap:12px");
    expect(css).toContain("--spr-theme-content-width:560px");
    expect(css).toContain("--spr-theme-body-size:16px");
    expect(css).toContain("--spr-theme-font-heading:var(--font-heading)");
    expect(css).toContain("--spr-theme-font-body:var(--font-sans)");
  });

  it("renders the confirmed backdrop kinds", () => {
    const solid = themeStylesheet({ theme: baseTheme(), blocks: [] });
    expect(solid).toContain(
      `--spr-theme-backdrop:${PEACH?.light.palette.page}`,
    );
    const gradient = themeStylesheet({
      theme: {
        ...baseTheme(),
        light: {
          ...baseTheme().light,
          backdrop: {
            kind: "gradient",
            angle: 155,
            from: "#191430",
            to: "#0f0b1f",
          },
        },
      },
      blocks: [],
    });
    expect(gradient).toContain(
      "--spr-theme-backdrop:linear-gradient(155deg,#191430,#0f0b1f)",
    );
    const dots = themeStylesheet({
      theme: {
        ...baseTheme(),
        light: {
          ...baseTheme().light,
          backdrop: {
            kind: "dot-grid",
            color: "#eef2ea",
            dotColor: "#c9d6c2",
          },
        },
      },
      blocks: [],
    });
    expect(dots).toContain("--spr-theme-backdrop:#eef2ea");
    expect(dots).toContain("--spr-theme-dot-color:#c9d6c2");
  });

  it("renders an image backdrop through the media seam with overlay and fallback", () => {
    const theme: PageTheme = {
      ...baseTheme(),
      light: {
        ...baseTheme().light,
        backdrop: {
          kind: "image",
          assetId: "01980300-0000-7000-8000-0000000000ff",
          fit: "cover",
          focalPoint: { x: 0.25, y: 0.75 },
          fallbackColor: "#fbeee4",
          overlayColor: "#221410",
          overlayOpacityPercent: 20,
        },
      },
    };
    const media = {
      imageSource: () => ({
        src: "https://media.example/variants/640.webp",
      }),
    };
    const css = themeStylesheet({ theme, media, blocks: [] });
    expect(css).toContain(
      "--spr-theme-backdrop:rgba(34,20,16,0.2),url(https://media.example/variants/640.webp)",
    );
    expect(css).toContain("background-size:cover");
    expect(css).toContain("background-position:25% 75%");
    expect(css).toContain("rgba(34,20,16,0.2)");
    expect(css).toContain("--spr-theme-backdrop-fallback:#fbeee4");
  });

  it("falls back to the solid color when the image asset is unresolved or unsafe", () => {
    const theme: PageTheme = {
      ...baseTheme(),
      light: {
        ...baseTheme().light,
        backdrop: {
          kind: "image",
          assetId: "01980300-0000-7000-8000-0000000000ff",
          fit: "cover",
          fallbackColor: "#fbeee4",
          overlayColor: "#221410",
          overlayOpacityPercent: 0,
        },
      },
    };
    const unresolved = themeStylesheet({
      theme,
      media: { imageSource: () => undefined },
      blocks: [],
    });
    expect(unresolved).toContain("--spr-theme-backdrop:#fbeee4");
    expect(unresolved).not.toContain("url(");
    const unsafe = themeStylesheet({
      theme,
      media: {
        imageSource: () => ({ src: 'https://x.example/a").png' }),
      },
      blocks: [],
    });
    expect(unsafe).toContain("--spr-theme-backdrop:#fbeee4");
    expect(unsafe).not.toContain("url(");
  });

  it("emits a variant-aware rule for a block carrying an override", () => {
    const theme: PageTheme = {
      ...withBlockOverride(baseTheme()),
      mode: "visitor-system",
    };
    const css = themeStylesheet({
      theme,
      blocks: [{ id: BLOCK_ID, type: "link" }],
    });
    expect(css).toContain(`[data-spr-block-id="${BLOCK_ID}"]`);
    const matches = css.match(
      new RegExp(`\\[data-spr-block-id="${BLOCK_ID}"\\]`, "g"),
    );
    expect(matches?.length).toBeGreaterThanOrEqual(2);
  });
});

function renderWithTheme(
  theme: PageTheme | undefined,
  document: RenderablePageDocument = PUBLISHED_DOCUMENT,
): string {
  const withTheme: RenderablePageDocument = {
    ...document,
    theme,
  };
  return renderToStaticMarkup(
    <PageRenderer
      document={withTheme}
      now={RENDER_NOW}
      labels={RENDERER_LABELS}
    />,
  );
}

describe("PageRenderer theme wiring (T08.01)", () => {
  it("renders the theme stylesheet and mode attribute from the document theme", () => {
    const markup = renderWithTheme(baseTheme());
    expect(markup).toContain("<style>");
    expect(markup).toContain("--spr-theme-bg:#fbeee4");
    expect(markup).toContain('data-spr-mode="fixed-light"');
  });

  it("falls back to the default preset stylesheet without a theme", () => {
    const markup = renderWithTheme(undefined);
    expect(markup).toContain("--spr-theme-bg:#fbeee4");
    expect(markup).toContain('data-spr-mode="fixed-light"');
  });

  it("adds enum-driven classes for link style, shadow and entrance", () => {
    const theme: PageTheme = {
      ...baseTheme(),
      light: {
        ...baseTheme().light,
        controls: {
          ...baseTheme().light.controls,
          linkStyle: "outline",
          shadow: "lifted",
          entrance: "rise",
        },
      },
      dark: {
        ...baseTheme().dark,
        controls: {
          ...baseTheme().dark.controls,
          linkStyle: "outline",
          shadow: "lifted",
          entrance: "rise",
        },
      },
    };
    const markup = renderWithTheme(theme);
    expect(markup).toContain("spr-link-outline");
    expect(markup).toContain("spr-shadow-lifted");
    expect(markup).toContain("spr-entrance-rise");
  });

  it("marks blocks that carry an override for per-block styling", () => {
    const publishedLink = PUBLISHED_DOCUMENT.blocks.find(
      (block) => block.type === "link",
    );
    expect(publishedLink).toBeDefined();
    if (publishedLink === undefined) {
      throw new Error("Expected published link block");
    }
    const publishedLinkId = publishedLink.id;
    const theme: PageTheme = {
      ...baseTheme(),
      overrides: {
        blocks: {
          [publishedLinkId]: { controls: { corners: "square" } },
        },
      },
    };
    const markup = renderWithTheme(theme);
    expect(markup).toContain(`data-spr-block-id="${publishedLinkId}"`);
  });
});

describe("block styling resolution per block (T08.05)", () => {
  const LINK_BLOCK = PUBLISHED_BLOCKS.find((block) => block.type === "link");
  const LINK_ID = LINK_BLOCK?.id ?? "";
  const TEXT_BLOCK = PUBLISHED_BLOCKS.find((block) => block.type === "text");
  const TEXT_ID = TEXT_BLOCK?.id ?? "";

  it("applies one block's override to that block only: styling values and classes", () => {
    const theme: PageTheme = {
      ...baseTheme(),
      overrides: {
        blocks: {
          [LINK_ID]: {
            controls: {
              buttonHeight: 60,
              linkStyle: "outline",
              shadow: "soft",
              entrance: "rise",
            },
          },
          [TEXT_ID]: { typography: { bodySize: 18 } },
        },
      },
    };
    const markup = renderWithTheme(theme);

    // The stylesheet emits the per-block CSS variables only for the two
    // overridden blocks, keyed by data-spr-block-id.
    expect(markup).toContain(
      `[data-spr-block-id="${LINK_ID}"]{--spr-theme-button-height:60px`,
    );
    expect(markup).toContain(
      `[data-spr-block-id="${TEXT_ID}"]{--spr-theme-body-size:18px`,
    );

    // Classes follow the same per-block resolution: the link's own block
    // entry drives its shadow/entrance/link treatment, other blocks keep the
    // theme's.
    function blockMarkup(blockId: string): string {
      // The stylesheet precedes the blocks, so the attribute's last occurrence
      // is the one on the block's own <li>.
      const attrPos = markup.lastIndexOf(`data-spr-block-id="${blockId}"`);
      const start = markup.lastIndexOf("<li", attrPos);
      const end = markup.indexOf("</li>", attrPos);
      return markup.slice(start, end);
    }

    const linkMarkup = blockMarkup(LINK_ID);
    expect(linkMarkup).toContain("spr-shadow-soft");
    expect(linkMarkup).toContain("spr-entrance-rise");
    expect(linkMarkup).toContain("spr-link-outline");

    // A block without an override keeps the theme values.
    const textMarkup = blockMarkup(TEXT_ID);
    expect(textMarkup).not.toContain("spr-shadow-soft");
    expect(textMarkup).not.toContain("spr-entrance-rise");
  });

  it("applies a block-type default to every block of that type, not others", () => {
    const theme: PageTheme = {
      ...baseTheme(),
      typeDefaults: { link: { controls: { corners: "square" } } },
    };
    const markup = renderWithTheme(theme);
    const header = PUBLISHED_BLOCKS.find((block) => block.type === "header");
    // Every link block carries the type-level radius override...
    expect(markup).toContain(
      '[data-spr-block-id="01980200-0000-7000-8000-000000000001"]{--spr-theme-radius:2px',
    );
    // ...while a header block keeps the theme radius (no rule is emitted).
    expect(markup).not.toContain(
      `[data-spr-block-id="${header?.id}"]{--spr-theme-radius`,
    );
  });

  it("resolves a block override deeper than its type default", () => {
    const theme: PageTheme = {
      ...baseTheme(),
      typeDefaults: { link: { controls: { corners: "square" } } },
      overrides: {
        blocks: {
          [LINK_ID]: { controls: { corners: "rounded" } },
        },
      },
    };
    const markup = renderWithTheme(theme);
    expect(markup).toContain(
      `[data-spr-block-id="${LINK_ID}"]{--spr-theme-radius:12px`,
    );
  });
});

function surfaceTheme(
  surface: Partial<PageTheme["light"]["surface"]>,
): PageTheme {
  return {
    ...baseTheme(),
    light: {
      ...baseTheme().light,
      surface: { ...baseTheme().light.surface, ...surface },
    },
    dark: {
      ...baseTheme().dark,
      surface: { ...baseTheme().dark.surface, ...surface },
    },
  };
}

describe("surface decorations and the flat look (T08.05)", () => {
  it("renders the combined paper, tape and hard-shadow treatment when opted in together", () => {
    const markup = renderWithTheme(
      surfaceTheme({ paper: true, tape: true, hardShadow: true }),
    );
    expect(markup).toContain("spr-surface-paper");
    expect(markup).toContain("spr-decoration-tape");
    expect(markup).toContain("spr-shadow-hard");
  });

  it("flat renders no decoration classes and leaves colors, fonts and layout untouched", () => {
    const flat = renderWithTheme(
      surfaceTheme({ paper: false, tape: false, hardShadow: false }),
    );
    expect(flat).not.toContain("spr-surface-paper");
    expect(flat).not.toContain("spr-decoration-tape");
    expect(flat).not.toContain("spr-shadow-hard");
    // Colors, fonts and layout come from the same validated values: the
    // palette variables, radius and content width still render.
    expect(flat).toContain("--spr-theme-bg:#fbeee4");
    expect(flat).toContain("--spr-theme-text:#43230f");
    expect(flat).toContain("--spr-theme-radius:9999px");
    expect(flat).toContain("--spr-theme-content-width:560px");
    // The starter look is flat by default: no decoration classes either.
    const starter = renderWithTheme(baseTheme());
    expect(starter).not.toContain("spr-surface-paper");
    expect(starter).not.toContain("spr-decoration-tape");
    expect(starter).not.toContain("spr-shadow-hard");
  });

  it("renders each decoration independently when only one is opted in", () => {
    expect(renderWithTheme(surfaceTheme({ tape: true }))).toContain(
      "spr-decoration-tape",
    );
    expect(renderWithTheme(surfaceTheme({ tape: true }))).not.toContain(
      "spr-surface-paper",
    );
    expect(renderWithTheme(surfaceTheme({ hardShadow: true }))).toContain(
      "spr-shadow-hard",
    );
    expect(renderWithTheme(surfaceTheme({ hardShadow: true }))).not.toContain(
      "spr-decoration-tape",
    );
  });
});

describe("resolution precedence property (T08.05)", () => {
  const CONTROL_CHOICES = {
    corners: ["square", "rounded", "pill"] as const,
    buttonHeight: [48, 52, 60] as const,
    linkStyle: ["filled", "outline"] as const,
    shadow: ["none", "soft", "lifted"] as const,
    entrance: ["none", "fade", "rise"] as const,
  } as const;
  type ControlKey = keyof typeof CONTROL_CHOICES;
  const CONTROL_KEYS: readonly ControlKey[] = [
    "corners",
    "buttonHeight",
    "linkStyle",
    "shadow",
    "entrance",
  ];

  /** A random partial controls patch over the confirmed finite choices. */
  const controlsPatch = fc
    .uniqueArray(fc.constantFrom(...CONTROL_KEYS))
    .chain((keys) =>
      fc.record(
        Object.fromEntries(
          keys.map((key) => [key, fc.constantFrom(...CONTROL_CHOICES[key])]),
        ) as Record<
          string,
          fc.Arbitrary<(typeof CONTROL_CHOICES)[ControlKey][number]>
        >,
      ),
    );

  const layerSpec = fc.record({
    typeDefault: fc.option(controlsPatch, { nil: undefined }),
    section: fc.option(controlsPatch, { nil: undefined }),
    block: fc.option(controlsPatch, { nil: undefined }),
  });

  it("every property resolves to the deepest layer that set it, independently", () => {
    fc.assert(
      fc.property(layerSpec, ({ typeDefault, section, block }) => {
        const theme: PageTheme = {
          ...baseTheme(),
          ...(typeDefault === undefined
            ? {}
            : { typeDefaults: { link: { controls: typeDefault } } }),
          overrides: {
            ...(section === undefined
              ? {}
              : { sections: { [SECTION_ID]: { controls: section } } }),
            ...(block === undefined
              ? {}
              : { blocks: { [BLOCK_ID]: { controls: block } } }),
          },
        };
        const resolved = resolveThemeAppearance(theme, "light", {
          blockType: "link",
          blockId: BLOCK_ID,
          sectionId: SECTION_ID,
        }).values.controls;
        for (const key of CONTROL_KEYS) {
          const winner = block?.[key] ?? section?.[key] ?? typeDefault?.[key];
          expect(resolved[key]).toBe(winner ?? PEACH?.light.controls[key]);
        }
      }),
      { numRuns: 200 },
    );
  });
});
