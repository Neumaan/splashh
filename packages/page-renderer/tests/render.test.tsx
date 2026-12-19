// @vitest-environment node
import type { BlockPublish } from "@saas/api-contract";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PageRenderer, type RenderablePageDocument } from "../index";
import {
  MEDIA_PRESENTATION,
  PUBLISHED_DOCUMENT,
  RENDERER_LABELS,
  RENDER_NOW,
  SAFE_DRAFT_DOCUMENT,
} from "./fixtures.ts";

/**
 * Behaviours under test — markup rendering (D230, D234, D236, T06.04):
 *
 * - The profile display name is the `h1` and a Header block is an `h2`;
 *   a draft without a display name renders no `h1`.
 * - Each of the eight M1 block types renders its distinctive markup inside
 *   the single `<ol>`.
 * - Inert links render anchors without `href`; enabled links render real
 *   anchors.
 * - Video and music render a local poster stand-in and a persistent
 *   provider link, never an iframe.
 * - Equal data, time and viewport produce equal markup; the width only
 *   changes the width class on the page wrapper.
 */

function renderMarkup(
  document: RenderablePageDocument,
  overrides: Partial<Parameters<typeof PageRenderer>[0]> = {},
): string {
  return renderToStaticMarkup(
    <PageRenderer
      document={document}
      now={RENDER_NOW}
      labels={RENDERER_LABELS}
      {...overrides}
    />,
  );
}

describe("PageRenderer — structure", () => {
  it("renders the profile h1 and the blocks in one ordered list", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    expect(markup).toContain('<h1 class="spr-profile-name">Asha Brown</h1>');
    expect(markup).toContain('<p class="spr-profile-bio">Sound designer.</p>');
    expect(markup).toContain('<ol class="spr-blocks">');
    expect(markup).toContain(
      '<li class="spr-block spr-block-link spr-align-center"',
    );
    expect(markup).toContain(
      '<li class="spr-block spr-block-header spr-align-left"',
    );
    expect(markup).toContain(
      '<li class="spr-block spr-block-image spr-align-right"',
    );
  });

  it("renders each of the eight block types (D229)", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    expect(markup).toContain('<a class="spr-link"');
    expect(markup).toContain('<h2 class="spr-header">Selected work</h2>');
    expect(markup).toContain('<p class="spr-paragraph">');
    expect(markup).toContain('class="spr-divider"');
    expect(markup).toContain('<img class="spr-image-img');
    expect(markup).toContain('<figcaption class="spr-image-caption">');
    expect(markup).toContain('<ul class="spr-socials">');
    expect(markup).toContain('class="spr-embed spr-embed-video"');
    expect(markup).toContain('class="spr-embed spr-embed-music"');
  });

  it("renders structured text runs, inline links and nested lists", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, { links: "enabled" });
    expect(markup).toContain("<strong");
    expect(markup).toContain('<em class="spr-run"> across seasons.</em>');
    expect(markup).toContain("field notes");
    expect(markup).toContain(
      '<ol class="spr-list spr-list-level-1 spr-list-ordered"',
    );
    expect(markup).toContain(
      '<ul class="spr-list spr-list-level-2 spr-list-unordered"',
    );
    expect(markup).toContain(
      '<ol class="spr-list spr-list-level-3 spr-list-ordered"',
    );
  });

  it("renders a draft with validated content only", () => {
    const markup = renderMarkup(SAFE_DRAFT_DOCUMENT);
    expect(markup).toContain('<h1 class="spr-profile-name">Asha Brown</h1>');
    expect(markup).toContain("Validated draft text.");
    expect(markup).not.toContain("Latest album");
    const documentWithoutName = {
      ...SAFE_DRAFT_DOCUMENT,
      profile: undefined,
    };
    expect(renderMarkup(documentWithoutName)).not.toContain("<h1");
  });
});

describe("PageRenderer — link modes (D230)", () => {
  it("renders anchors without href when links are inert", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    expect(markup).not.toContain("href=");
    expect(markup).toContain('<a class="spr-link"');
    expect(markup).toContain("Latest album");
  });

  it("renders real anchors when links are enabled", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      links: "enabled",
      media: MEDIA_PRESENTATION,
    });
    expect(markup).toContain('href="https://asha.example/album"');
    expect(markup).toContain('href="https://asha.example/field-notes"');
    expect(markup).toContain('href="https://asha.example/lapel"');
    expect(markup).toContain('href="https://instagram.com/asha"');
    expect(markup).toContain('href="mailto:hello@asha.example"');
    expect(markup).toContain('href="tel:+12345678901"');
    expect(markup).toContain('href="https://www.youtube.com/watch?v=01980200"');
    expect(markup).toContain('href="https://open.spotify.com/track/01980200"');
  });
});

describe("PageRenderer — provider embeds (D20, D236)", () => {
  it("renders placeholders with provider links and no iframes", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    expect(markup).toContain(
      '<p class="spr-embed-placeholder">Video placeholder</p>',
    );
    expect(markup).toContain(
      '<p class="spr-embed-placeholder">Music placeholder</p>',
    );
    expect(markup).toContain("https://www.youtube.com/watch?v=01980200");
    expect(markup).toContain("https://open.spotify.com/track/01980200");
    expect(markup).not.toContain("<iframe");
    expect(markup).not.toContain("embed?uri=");
  });
});

describe("PageRenderer — media presentation (D238)", () => {
  it("uses the host media seam for image sources", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    expect(markup).toContain('src="https://media.example/lapel-960.webp"');
    expect(markup).toContain(
      'srcSet="https://media.example/lapel-320.webp 320w',
    );
    expect(markup).toContain('sizes="(max-width: 480px) 320px, 960px"');
    expect(markup).toContain('width="960"');
    expect(markup).toContain('height="640"');
    expect(markup).toContain(
      'alt="A lapel microphone clipped to a canvas jacket"',
    );
  });

  it("renders the local fallback without a media seam", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT);
    expect(markup).toContain('class="spr-image-fallback');
    expect(markup).toContain('role="img"');
    expect(markup).toContain(
      'aria-label="A lapel microphone clipped to a canvas jacket"',
    );
    expect(markup).not.toContain("media.example");
  });
});

function documentWith(block: BlockPublish): RenderablePageDocument {
  return { ...PUBLISHED_DOCUMENT, blocks: [block] };
}

describe("PageRenderer — content blocks (D234, D235, D238)", () => {
  const baseEnvelope = {
    id: "01980200-0000-7000-8000-0000000000aa",
    placement: { alignment: "center" as const },
    visibility: { hidden: false, pinned: false },
  };

  it("renders Header as an h2 that inherits the block alignment", () => {
    const markup = renderMarkup(
      documentWith({
        ...baseEnvelope,
        placement: { alignment: "right" },
        type: "header",
        data: { text: "Section" },
      }),
    );
    expect(markup).toContain(
      '<li class="spr-block spr-block-header spr-align-right"',
    );
    expect(markup).toContain('<h2 class="spr-header">Section</h2>');
  });

  it("renders Divider as a base horizontal rule", () => {
    const markup = renderMarkup(
      documentWith({
        ...baseEnvelope,
        type: "divider",
        data: {},
      }),
    );
    expect(markup).toContain('<hr class="spr-divider"/>');
  });

  it("renders decorative images with empty alt and no fallback announcement", () => {
    const markup = renderMarkup(
      documentWith({
        ...baseEnvelope,
        type: "image",
        data: {
          assetId: "01980200-0000-7000-8000-0000000000ff",
          role: "decorative",
          alt: "",
        },
      }),
      { media: MEDIA_PRESENTATION },
    );
    expect(markup).toContain('alt=""');
    expect(markup).not.toContain("A lapel microphone");

    const fallbackMarkup = renderMarkup(
      documentWith({
        ...baseEnvelope,
        type: "image",
        data: {
          assetId: "01980200-0000-7000-8000-0000000000ff",
          role: "decorative",
          alt: "",
        },
      }),
    );
    expect(fallbackMarkup).toContain('class="spr-image-fallback"');
    expect(fallbackMarkup).toContain('aria-hidden="true"');
    expect(fallbackMarkup).not.toContain('role="img"');
  });

  it("applies the placement crop ratio and focal point to the image", () => {
    const markup = renderMarkup(
      documentWith({
        ...baseEnvelope,
        type: "image",
        data: {
          assetId: "01980200-0000-7000-8000-0000000000ff",
          role: "meaningful",
          alt: "A lapel microphone",
          crop: { ratio: "16:9", focalPoint: { x: 0.25, y: 0.75 } },
        },
      }),
      { media: MEDIA_PRESENTATION },
    );
    expect(markup).toContain("spr-image-crop-landscape");
    expect(markup).toContain("object-position:25% 75%");
  });

  it("wraps a linked image in an inert or enabled anchor", () => {
    const linked = documentWith({
      ...baseEnvelope,
      type: "image",
      data: {
        assetId: "01980200-0000-7000-8000-0000000000ff",
        role: "meaningful",
        alt: "A lapel microphone",
        destination: "https://asha.example/lapel",
      },
    });
    expect(renderMarkup(linked, { media: MEDIA_PRESENTATION })).not.toContain(
      "href=",
    );
    expect(
      renderMarkup(linked, { media: MEDIA_PRESENTATION, links: "enabled" }),
    ).toContain('href="https://asha.example/lapel"');
  });

  it("renders social icons with icons, accessible names and independent order", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
      links: "enabled",
    });
    expect(markup).toContain('aria-label="Instagram"');
    expect(markup).toContain("spr-social-label");
    expect(markup).toContain("Instagram");
    expect(markup).toContain("Phone");
    expect(markup).toContain('href="tel:+12345678901"');
    expect(markup).toContain('href="https://github.com/asha"');
    expect(markup).toContain("<svg");
    expect(markup.indexOf("Instagram")).toBeLessThan(markup.indexOf("Phone"));
  });
});

describe("PageRenderer — viewport and determinism (D230)", () => {
  it("produces equal markup for equal data, time and viewport", () => {
    const first = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    const second = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    expect(first).toBe(second);
  });

  it("changes only the width class between phone and desktop", () => {
    const phone = renderMarkup(PUBLISHED_DOCUMENT, {
      width: "phone",
      media: MEDIA_PRESENTATION,
    });
    const desktop = renderMarkup(PUBLISHED_DOCUMENT, {
      width: "desktop",
      media: MEDIA_PRESENTATION,
    });
    expect(phone).toContain("spr-width-phone");
    expect(desktop).toContain("spr-width-desktop");
    expect(phone.replace("spr-width-phone", "spr-width-desktop")).toBe(desktop);
  });

  it("defaults to a fluid width and inert links", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT);
    expect(markup).toContain("spr-width-fluid");
    expect(markup).not.toContain("href=");
  });

  it("changes with time when a window opens (D237)", () => {
    const before = renderMarkup(PUBLISHED_DOCUMENT, {
      now: new Date("2026-12-15T00:00:00Z"),
      media: MEDIA_PRESENTATION,
    });
    const during = renderMarkup(PUBLISHED_DOCUMENT, {
      now: RENDER_NOW,
      media: MEDIA_PRESENTATION,
    });
    expect(before).not.toBe(during);
    expect(before).not.toContain("youtube.com/watch");
    expect(during).toContain("youtube.com/watch");
  });
});
