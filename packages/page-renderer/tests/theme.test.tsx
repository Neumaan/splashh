// @vitest-environment node
import type { PageTheme } from "@saas/api-contract";
import { defaultThemePresetId, themePresets } from "@saas/config/themes";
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
import { PUBLISHED_DOCUMENT, RENDERER_LABELS, RENDER_NOW } from "./fixtures.ts";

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
