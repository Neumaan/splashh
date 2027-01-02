// @vitest-environment node
import type {
  PageScene,
  PageTheme,
  ThemeAppearanceValues,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { defaultThemePresetId, themePresets } from "@saas/config/themes";
import * as fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  curatedFontFamilyKeys,
  isCuratedFontFamilyDelivered,
} from "@saas/config/fonts";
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
    expect(css).toContain(
      '--spr-theme-font-heading:"Bricolage Grotesque Variable","Bricolage Grotesque","Noto Sans Devanagari",system-ui,sans-serif',
    );
    expect(css).toContain(
      '--spr-theme-font-body:"DM Sans Variable","DM Sans","Noto Sans Devanagari",system-ui,sans-serif',
    );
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
    expect(dots).toContain(
      "--spr-theme-backdrop:radial-gradient(circle,#c9d6c2 1px,transparent 1px) 0 0/16px 16px,#eef2ea",
    );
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
    // The complete background value in one variable: the overlay rides a
    // same-color gradient layer above the positioned, fitted image layer,
    // with the solid fallback color as the final layer.
    expect(css).toContain(
      "--spr-theme-backdrop:linear-gradient(rgba(34,20,16,0.2),rgba(34,20,16,0.2)),url(https://media.example/variants/640.webp) 25% 75%/cover,#fbeee4",
    );
    expect(css).toContain("--spr-theme-backdrop-fallback:#fbeee4");
  });

  it("supports the contain fit alongside cover for image backdrop crops", () => {
    const theme: PageTheme = {
      ...baseTheme(),
      light: {
        ...baseTheme().light,
        backdrop: {
          kind: "image",
          assetId: "01980300-0000-7000-8000-0000000000ff",
          fit: "contain",
          fallbackColor: "#fbeee4",
          overlayColor: "#221410",
          overlayOpacityPercent: 0,
        },
      },
    };
    const css = themeStylesheet({
      theme,
      media: {
        imageSource: () => ({ src: "https://media.example/variants/640.webp" }),
      },
      blocks: [],
    });
    expect(css).toContain(
      "url(https://media.example/variants/640.webp) 50% 50%/contain,#fbeee4",
    );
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

describe("theme font stacks (T08.03)", () => {
  const FONT_ASSET_ID = "01980100-0000-7000-8000-0000000000fa";
  const OTHER_FONT_ASSET_ID = "01980100-0000-7000-8000-0000000000fb";

  it("emits each curated family's stack with the Noto Devanagari fallback", () => {
    for (const family of curatedFontFamilyKeys) {
      const theme = baseTheme();
      const light = {
        ...theme.light,
        typography: { ...theme.light.typography, headingFont: family },
      };
      const css = themeStylesheet({
        theme: { ...theme, light },
        blocks: [],
      });
      expect(css).toContain(`--spr-theme-font-heading:"`);
      expect(css).toContain("Noto Sans Devanagari");
      // The delivered platform families name their shipped subset family.
      if (family === "bricolage-grotesque") {
        expect(css).toContain("Bricolage Grotesque Variable");
      }
      if (family === "dm-sans") {
        expect(css).toContain("DM Sans Variable");
      }
    }
  });

  it("rides an uploaded font asset over the curated fallback stack", () => {
    const theme = baseTheme();
    const light = {
      ...theme.light,
      typography: {
        ...theme.light.typography,
        headingFontAssetId: FONT_ASSET_ID,
      },
    };
    const css = themeStylesheet({ theme: { ...theme, light }, blocks: [] });
    expect(css).toContain(
      `--spr-theme-font-heading:"spr-font-${FONT_ASSET_ID}","Bricolage Grotesque Variable"`,
    );
  });

  it("emits @font-face rules only for uploaded fonts the host media seam resolves", () => {
    const theme = baseTheme();
    const light = {
      ...theme.light,
      typography: {
        ...theme.light.typography,
        headingFontAssetId: FONT_ASSET_ID,
        bodyFontAssetId: OTHER_FONT_ASSET_ID,
      },
    };
    const withSeam = themeStylesheet({
      theme: { ...theme, light },
      blocks: [],
      media: {
        imageSource: () => undefined,
        fontSource: (assetId: string) =>
          assetId === FONT_ASSET_ID
            ? { src: "https://media.test/sanitized/font.woff2" }
            : undefined,
      },
    });
    expect(withSeam).toContain(
      `@font-face{font-family:"spr-font-${FONT_ASSET_ID}";src:url(https://media.test/sanitized/font.woff2) format("woff2");font-display:swap}`,
    );
    // The unresolved body asset emits no @font-face rule: the browser cannot
    // find its family, so the stack falls through to the curated fallback.
    expect(withSeam.match(/@font-face/gu)).toHaveLength(1);
    expect(withSeam).not.toContain(
      `@font-face{font-family:"spr-font-${OTHER_FONT_ASSET_ID}"`,
    );

    const withoutSeam = themeStylesheet({
      theme: { ...theme, light },
      blocks: [],
    });
    expect(withoutSeam).not.toContain("@font-face");
    expect(withoutSeam).toContain(`"spr-font-${FONT_ASSET_ID}"`);
  });

  it("ignores an uploaded asset id outside the validated uuid shape", () => {
    const theme = baseTheme();
    const light = {
      ...theme.light,
      typography: {
        ...theme.light.typography,
        // Defense in depth: the contract validates uuids; a crafted document
        // must not smuggle arbitrary text into the stylesheet.
        headingFontAssetId: "evil'); } body { display:none",
      } as typeof theme.light.typography,
    };
    const css = themeStylesheet({ theme: { ...theme, light }, blocks: [] });
    expect(css).not.toContain("evil");
    expect(css).toContain('--spr-theme-font-heading:"Bricolage');
  });

  it("emits a block-level declaration when an override changes only the uploaded asset", () => {
    const theme = baseTheme();
    const withOverride = {
      ...theme,
      overrides: {
        blocks: {
          [BLOCK_ID]: {
            typography: { headingFontAssetId: FONT_ASSET_ID },
          },
        },
      },
    };
    const css = themeStylesheet({
      theme: withOverride,
      blocks: [{ id: BLOCK_ID, type: "link" }],
    });
    expect(css).toContain(
      `[data-spr-block-id="${BLOCK_ID}"]{--spr-theme-font-heading:"spr-font-${FONT_ASSET_ID}",`,
    );
  });

  it("keeps every delivered family's stack free of a third-party host", () => {
    for (const family of curatedFontFamilyKeys) {
      if (!isCuratedFontFamilyDelivered(family)) {
        continue;
      }
      const theme = baseTheme();
      const light = {
        ...theme.light,
        typography: { ...theme.light.typography, headingFont: family },
      };
      const css = themeStylesheet({ theme: { ...theme, light }, blocks: [] });
      expect(css).not.toContain("fonts.googleapis");
      expect(css).not.toContain("https://");
    }
  });
});
const SCENE_ASSET_ID = "01980300-0000-7000-8000-0000000000fe";
const NIGHT_BACKDROP = { kind: "solid", color: "#0f0b1f" } as const;

/** The heaviest backdrop value: a positioned image behind a half-strength overlay. */
function heaviestImageBackdrop(
  color: string,
): Extract<ThemeAppearanceValues["backdrop"], { kind: "image" }> {
  return {
    kind: "image",
    assetId: SCENE_ASSET_ID,
    fit: "cover",
    focalPoint: { x: 0.37, y: 0.61 },
    fallbackColor: color,
    overlayColor: "#221410",
    overlayOpacityPercent: 45,
  };
}

describe("theme stylesheet scene rules (T08.02)", () => {
  it("emits both phase rules after every other rule when a scene exists", () => {
    const theme: PageTheme = {
      ...baseTheme(),
      mode: "visitor-system",
      dark: { ...baseTheme().dark, backdrop: NIGHT_BACKDROP },
    };
    const css = themeStylesheet({
      theme,
      blocks: [{ id: BLOCK_ID, type: "link" }],
      scene: { timing: "visitor-local" },
    });
    const dayRule = `.spr-page[data-spr-scene="day"]{--spr-theme-backdrop:#fbeee4}`;
    const nightRule = `.spr-page[data-spr-scene="night"]{--spr-theme-backdrop:#0f0b1f}`;
    expect(css).toContain(dayRule);
    expect(css).toContain(nightRule);
    // Scene rules follow the visitor-system dark media query, so the phase
    // backdrop outranks the dark-variant backdrop at equal specificity.
    expect(css.indexOf("@media (prefers-color-scheme: dark)")).toBeLessThan(
      css.indexOf(dayRule),
    );
    expect(css.indexOf(dayRule)).toBeLessThan(css.indexOf(nightRule));
  });

  it("emits no scene rules without a scene", () => {
    const css = themeStylesheet({ theme: baseTheme(), blocks: [] });
    expect(css).not.toContain("data-spr-scene");
  });

  it("supports image backdrops independently per phase", () => {
    const theme: PageTheme = {
      ...baseTheme(),
      light: {
        ...baseTheme().light,
        backdrop: {
          kind: "image",
          assetId: SCENE_ASSET_ID,
          fit: "cover",
          focalPoint: { x: 0, y: 1 },
          fallbackColor: "#fbeee4",
          overlayColor: "#221410",
          overlayOpacityPercent: 15,
        },
      },
      dark: { ...baseTheme().dark, backdrop: NIGHT_BACKDROP },
    };
    const css = themeStylesheet({
      theme,
      blocks: [],
      scene: { timing: "visitor-local" },
      media: {
        imageSource: (assetId: string) =>
          assetId === SCENE_ASSET_ID
            ? { src: "https://media.example/variants/1280.webp" }
            : undefined,
      },
    });
    expect(css).toContain(
      `[data-spr-scene="day"]{--spr-theme-backdrop-fallback:#fbeee4;--spr-theme-backdrop:linear-gradient(rgba(34,20,16,0.15),rgba(34,20,16,0.15)),url(https://media.example/variants/1280.webp) 0% 100%/cover,#fbeee4}`,
    );
    expect(css).toContain(
      `[data-spr-scene="night"]{--spr-theme-backdrop:#0f0b1f`,
    );
  });

  it("renders every appearance mode and scene timing combination", () => {
    const modes = ["fixed-light", "fixed-dark", "visitor-system"] as const;
    const scenes = [
      { timing: "locked", phase: "day" },
      { timing: "locked", phase: "night" },
      { timing: "visitor-local" },
    ] as const;
    for (const mode of modes) {
      for (const scene of scenes) {
        const theme: PageTheme = { ...baseTheme(), mode };
        const css = themeStylesheet({ theme, blocks: [], scene });
        // The base palette still follows the mode...
        const baseBg =
          mode === "fixed-dark"
            ? baseTheme().dark.palette.page
            : baseTheme().light.palette.page;
        expect(css, `${mode}/${scene.timing}`).toContain(
          `--spr-theme-bg:${baseBg}`,
        );
        // ...while both scene phase rules are always present.
        expect(css, `${mode}/${scene.timing}`).toContain(
          `[data-spr-scene="day"]`,
        );
        expect(css, `${mode}/${scene.timing}`).toContain(
          `[data-spr-scene="night"]`,
        );
      }
    }
  });
});

function renderWithScene(
  scene: PageScene,
  scenePhase?: "day" | "night",
  now: Date | string = RENDER_NOW,
): string {
  const document: RenderablePageDocument = {
    ...PUBLISHED_DOCUMENT,
    scene,
  };
  return renderToStaticMarkup(
    <PageRenderer
      document={document}
      now={now}
      labels={RENDERER_LABELS}
      {...(scenePhase === undefined ? {} : { scenePhase })}
    />,
  );
}

describe("PageRenderer scene wiring (T08.02)", () => {
  it("renders the locked phase as the static scene state", () => {
    const markup = renderWithScene({ timing: "locked", phase: "night" });
    expect(markup).toContain('data-spr-scene="night"');
    expect(markup).toContain('data-spr-scene-timing="locked"');
    expect(markup).not.toContain("data-spr-scene-day-start");
  });

  it("declares the static Day fallback for visitor-local scenes", () => {
    const markup = renderWithScene({ timing: "visitor-local" });
    expect(markup).toContain('data-spr-scene="day"');
    expect(markup).toContain('data-spr-scene-timing="visitor-local"');
    expect(markup).toContain('data-spr-scene-day-start="6"');
    expect(markup).toContain('data-spr-scene-day-end="18"');
  });

  it("lets a host render the current visitor-local phase", () => {
    const markup = renderWithScene({ timing: "visitor-local" }, "night");
    expect(markup).toContain('data-spr-scene="night"');
    expect(markup).toContain('data-spr-scene-timing="visitor-local"');
  });

  it("keeps rendered scene markup independent of the render instant", () => {
    const morning = renderWithScene(
      { timing: "visitor-local" },
      undefined,
      "2026-12-28T22:15:00.000Z",
    );
    const evening = renderWithScene(
      { timing: "visitor-local" },
      undefined,
      "2026-12-28T09:45:00.000Z",
    );
    expect(morning).toBe(evening);
    expect(morning).toContain('data-spr-scene="day"');
  });

  it("renders no scene attributes without a scene", () => {
    const markup = renderToStaticMarkup(
      <PageRenderer
        document={PUBLISHED_DOCUMENT}
        now={RENDER_NOW}
        labels={RENDERER_LABELS}
      />,
    );
    expect(markup).not.toContain("data-spr-scene");
  });
});

describe("heaviest background performance (T08.02)", () => {
  it("keeps the heaviest complete stylesheet inside the document budget", () => {
    const imageBackdrop = heaviestImageBackdrop;
    const theme: PageTheme = {
      ...baseTheme(),
      mode: "visitor-system",
      light: {
        ...baseTheme().light,
        backdrop: imageBackdrop("#fbeee4"),
      },
      dark: {
        ...baseTheme().dark,
        backdrop: imageBackdrop("#221410"),
      },
      overrides: {
        blocks: Object.fromEntries(
          Array.from({ length: 100 }, (_, index) => [
            `01980300-0000-7000-8000-${String(index).padStart(12, "0")}`,
            {
              palette: { page: "#101010", text: "#f0f0f0" },
              controls: { corners: "square", shadow: "lifted" },
            },
          ]),
        ),
      },
    };
    const blocks = Array.from(
      { length: 100 },
      (_, index): { id: string; type: "link" } => ({
        id: `01980300-0000-7000-8000-${String(index).padStart(12, "0")}`,
        type: "link",
      }),
    );
    const css = themeStylesheet({
      theme,
      blocks,
      scene: { timing: "visitor-local" },
      media: {
        imageSource: () => ({
          src: "https://media.example/variants/2560.webp",
        }),
      },
    });
    expect(css.length).toBeGreaterThan(0);
    expect(css.length).toBeLessThan(
      limits.content.documentJsonKib * limits.budgets.kibBytes,
    );
    expect(css).toContain('[data-spr-scene="night"]');
  });
});
