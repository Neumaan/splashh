// @vitest-environment node
import type { BlockPublish, PageDocumentV1Publish } from "@saas/api-contract";
import {
  sectionColumnCounts,
  sectionColumnGapPx,
  sectionColumnMinimumPx,
} from "@saas/config/sections";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  PageRenderer,
  fitSectionColumns,
  sectionColumnsWidth,
} from "../index";
import { MEDIA_PRESENTATION, RENDERER_LABELS, RENDER_NOW } from "./fixtures";

/**
 * T08.04 layout-kind rendering (CUS-04): grid/cards/columns markup, the
 * banner single child, the no-script CSS scroll-snap carousel with named
 * keyboard-operable Previous/Next and position information, one saved
 * reading/keyboard order for every kind, and the pure column-fit arithmetic
 * including the binding 560/624 px container behaviour.
 */

const SECTION_ID = "01980600-0000-7000-8000-0000000000e1";
const LINK_ID_1 = "01980600-0000-7000-8000-0000000000b1";
const LINK_ID_2 = "01980600-0000-7000-8000-0000000000b2";
const LINK_ID_3 = "01980600-0000-7000-8000-0000000000b3";
const TEXT_ID = "01980600-0000-7000-8000-0000000000b4";

function linkBlock(id: string, title: string): BlockPublish {
  return {
    id,
    placement: {},
    visibility: { hidden: false, pinned: false },
    type: "link",
    data: {
      title,
      destination: "https://asha.example",
      highlight: false,
      openInNewTab: false,
    },
  };
}

function textBlock(id: string): BlockPublish {
  return {
    id,
    placement: {},
    visibility: { hidden: false, pinned: false },
    type: "text",
    data: {
      nodes: [
        {
          type: "paragraph",
          children: [{ type: "text", value: "Season one" }],
        },
      ],
    },
  };
}

interface SectionInput {
  readonly layout?: "list" | "grid" | "cards" | "carousel" | "banner";
  readonly columns?: number | undefined;
  readonly blocks?: readonly BlockPublish[];
}

function section(input: SectionInput = {}): Record<string, unknown> {
  return {
    id: SECTION_ID,
    type: "section",
    name: "Work",
    visibility: { hidden: false, pinned: false },
    ...(input.layout === undefined ? {} : { layout: input.layout }),
    ...(input.columns === undefined ? {} : { columns: input.columns }),
    blocks: [...(input.blocks ?? [linkBlock(LINK_ID_1, "Album")])],
  };
}

function documentWith(items: readonly unknown[]): PageDocumentV1Publish {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test-built section records are validated by the schemas under test below
  const blocks = items as PageDocumentV1Publish["blocks"];
  return {
    schemaVersion: 1,
    profile: { displayName: "Asha Brown" },
    blocks: [...blocks],
  };
}

function renderMarkup(
  document: PageDocumentV1Publish,
  overrides: Partial<Parameters<typeof PageRenderer>[0]> = {},
): string {
  return renderToStaticMarkup(
    <PageRenderer
      document={document}
      now={RENDER_NOW}
      labels={RENDERER_LABELS}
      media={MEDIA_PRESENTATION}
      {...overrides}
    />,
  );
}

const CAROUSEL_LABELS = {
  ...RENDERER_LABELS,
  carouselGroup: "Work links",
  carouselPrevious: "Previous",
  carouselNext: "Next",
  carouselPosition: "Item {position} of {count}",
};

describe("grid and cards markup (T08.04)", () => {
  it("emits the grid layout with the column count and saved order", () => {
    const markup = renderMarkup(
      documentWith([
        section({
          layout: "grid",
          columns: sectionColumnCounts.grid.default,
          blocks: [
            linkBlock(LINK_ID_1, "Album"),
            linkBlock(LINK_ID_2, "Single"),
            linkBlock(LINK_ID_3, "Film"),
          ],
        }),
      ]),
    );
    expect(markup).toContain('data-spr-layout="grid"');
    expect(markup).toContain(`data-spr-columns="2"`);
    // Saved reading order: 1, 2, 3 in DOM order.
    const order = [
      markup.indexOf("Album"),
      markup.indexOf("Single"),
      markup.indexOf("Film"),
    ];
    expect(order).toStrictEqual([...order].toSorted((a, b) => a - b));
  });

  it("emits the cards layout with its own class", () => {
    const markup = renderMarkup(documentWith([section({ layout: "cards" })]));
    expect(markup).toContain('data-spr-layout="cards"');
    expect(markup).toContain("Album");
  });

  it("defaults grid and cards columns to the config default when absent", () => {
    const markup = renderMarkup(documentWith([section({ layout: "grid" })]));
    expect(markup).toContain(
      `data-spr-columns="${String(sectionColumnCounts.grid.default)}"`,
    );
  });
});

describe("banner markup (T08.04)", () => {
  it("renders one full-width child without columns", () => {
    const markup = renderMarkup(
      documentWith([
        section({ layout: "banner", blocks: [textBlock(TEXT_ID)] }),
      ]),
    );
    expect(markup).toContain('data-spr-layout="banner"');
    expect(markup).not.toContain("data-spr-columns");
    expect(markup).toContain("Season one");
  });
});

describe("carousel markup (T08.04)", () => {
  it("renders named Previous/Next controls with position information", () => {
    const markup = renderMarkup(
      documentWith([
        section({
          layout: "carousel",
          blocks: [
            linkBlock(LINK_ID_1, "Album"),
            linkBlock(LINK_ID_2, "Single"),
            linkBlock(LINK_ID_3, "Film"),
          ],
        }),
      ]),
      { labels: CAROUSEL_LABELS },
    );
    expect(markup).toContain('data-spr-layout="carousel"');
    expect(markup).toContain("Previous");
    expect(markup).toContain("Next");
    // Position information for each slide.
    expect(markup).toContain("Item 1 of 3");
    expect(markup).toContain("Item 2 of 3");
    expect(markup).toContain("Item 3 of 3");
    // The region is named so screen readers announce it.
    expect(markup).toContain("Work links");
  });

  it("keeps the saved reading order inside the carousel track", () => {
    const markup = renderMarkup(
      documentWith([
        section({
          layout: "carousel",
          blocks: [
            linkBlock(LINK_ID_1, "Album"),
            linkBlock(LINK_ID_2, "Single"),
          ],
        }),
      ]),
      { labels: CAROUSEL_LABELS },
    );
    const order = [markup.indexOf("Album"), markup.indexOf("Single")];
    expect(order).toStrictEqual([...order].toSorted((a, b) => a - b));
  });
});

describe("one saved reading order across kinds (T08.04)", () => {
  it("emits DOM order equal to the saved order for every layout kind", () => {
    const blocks = [
      linkBlock(LINK_ID_1, "Album"),
      linkBlock(LINK_ID_2, "Single"),
    ];
    for (const layout of ["list", "grid", "cards"] as const) {
      const markup = renderMarkup(documentWith([section({ layout, blocks })]), {
        labels: CAROUSEL_LABELS,
      });
      expect(markup.indexOf("Album")).toBeLessThan(markup.indexOf("Single"));
    }
    const carousel = renderMarkup(
      documentWith([section({ layout: "carousel", blocks })]),
      { labels: CAROUSEL_LABELS },
    );
    expect(carousel.indexOf("Album")).toBeLessThan(carousel.indexOf("Single"));
  });
});

describe("fitSectionColumns arithmetic (T08.04)", () => {
  it("fits the requested columns when the container is wide enough", () => {
    const wide = sectionColumnMinimumPx * 3 + sectionColumnGapPx * 2;
    expect(fitSectionColumns(3, wide)).toBe(3);
    expect(fitSectionColumns(2, wide)).toBe(2);
  });

  it("derives the binding 624 px and 560 px container behaviour", () => {
    // Three minimum 200 px tracks at the configured gap need exactly
    // 3 * 200 + 2 * gap px; 560 px therefore fits two columns, not three.
    const neededForThree = sectionColumnMinimumPx * 3 + sectionColumnGapPx * 2;
    expect(neededForThree).toBe(624);
    expect(fitSectionColumns(3, 624)).toBe(3);
    expect(fitSectionColumns(3, 623)).toBe(2);
    expect(fitSectionColumns(3, 560)).toBe(2);
    expect(fitSectionColumns(2, 560)).toBe(2);
  });

  it("shrinks to a single column on narrow containers", () => {
    expect(fitSectionColumns(2, 300)).toBe(1);
    expect(fitSectionColumns(3, 199)).toBe(1);
    expect(fitSectionColumns(2, 0)).toBe(1);
  });

  it("never returns more than the requested columns nor fewer than one", () => {
    expect(fitSectionColumns(1, 100_000)).toBe(1);
    expect(fitSectionColumns(3, sectionColumnMinimumPx)).toBe(1);
  });
});

describe("the stylesheet renders every layout kind from config alone", () => {
  it("keeps list rendering unchanged for sections without a layout slot", () => {
    const markup = renderMarkup(documentWith([section()]));
    expect(markup).toContain('data-spr-layout="list"');
    expect(markup).toContain('<ol class="spr-section-blocks"');
  });
});

describe("renderer snapshots at three widths (T08.04 acceptance)", () => {
  const gridDocument = documentWith([
    section({
      layout: "grid",
      columns: sectionColumnCounts.grid.max,
      blocks: [
        linkBlock(LINK_ID_1, "Album"),
        linkBlock(LINK_ID_2, "Single"),
        linkBlock(LINK_ID_3, "Film"),
      ],
    }),
  ]);

  it("phone: equal data produces the grid tracks inside the 390 px frame", () => {
    const markup = renderMarkup(gridDocument, { width: "phone" });
    expect(markup).toContain("spr-width-phone");
    expect(markup).toContain('data-spr-layout="grid"');
    expect(markup).toContain(`data-spr-columns="3"`);
    expect(markup).toContain("Album");
    expect(markup).toContain("Film");
  });

  it("desktop: equal data produces the same section markup inside the 720 px frame", () => {
    const markup = renderMarkup(gridDocument, { width: "desktop" });
    expect(markup).toContain("spr-width-desktop");
    expect(markup).toContain('data-spr-layout="grid"');
    expect(markup).toContain(`data-spr-columns="3"`);
    expect(markup).toContain("Album");
    expect(markup).toContain("Film");
  });

  it("fluid: equal data produces the same section markup for the host container", () => {
    const markup = renderMarkup(gridDocument, { width: "fluid" });
    expect(markup).toContain("spr-width-fluid");
    expect(markup).toContain('data-spr-layout="grid"');
    expect(markup).toContain(`data-spr-columns="3"`);
    expect(markup).toContain("Album");
    expect(markup).toContain("Film");
  });
});

describe("container-width behaviour (T08.04 binding text)", () => {
  const threeColumnDocument = documentWith([
    section({
      layout: "grid",
      columns: sectionColumnCounts.grid.max,
      blocks: [
        linkBlock(LINK_ID_1, "Album"),
        linkBlock(LINK_ID_2, "Single"),
        linkBlock(LINK_ID_3, "Film"),
      ],
    }),
  ]);

  it("requests three columns and never more than the configured max", () => {
    const markup = renderMarkup(threeColumnDocument);
    expect(markup).toContain(
      `data-spr-columns="${String(sectionColumnCounts.grid.max)}"`,
    );
  });

  it("computes the 624 px and 560 px breakpoints from config", () => {
    // The binding numbers: three minimum tracks at the configured gap need
    // 624 px; a 560 px container fits two columns, not three.
    expect(sectionColumnsWidth(3)).toBe(624);
    expect(fitSectionColumns(3, 560)).toBe(2);
    expect(fitSectionColumns(2, 560)).toBe(2);
    // The stylesheet's minmax floor is the same 200 px minimum.
    expect(sectionColumnMinimumPx).toBe(200);
  });
});
