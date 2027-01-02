import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  bannerBlockKinds,
  cardsBlockKinds,
  carouselBlockKinds,
  gridBlockKinds,
  sectionColumnCounts,
  sectionLayoutBlockKinds,
  type SectionBlockKind,
  type SectionLayoutKind,
} from "@saas/config/sections";

import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  pageDocumentV1DraftSchema,
  pageDocumentV1PublishSchema,
  type BlockPublish,
} from "../index";

/**
 * T08.04 layout-kind contract coverage (CUS-04): which blocks each layout
 * accepts, banner's exactly-one child rule, the grid/cards column slot, and
 * the property-checked invariant that a compatible child is always accepted
 * while an incompatible one is always refused in both draft and publish —
 * refusal, never content loss, because the invalid document never reaches a
 * store while the editor keeps the last valid copy.
 */

const SECTION_ID = "01980500-0000-7000-8000-0000000000e1";
const BLOCK_ID_1 = "01980500-0000-7000-8000-0000000000b1";
const BLOCK_ID_2 = "01980500-0000-7000-8000-0000000000b2";

const PUBLISH_DATA: Record<
  SectionBlockKind,
  Record<string, unknown> | undefined
> = {
  link: {
    title: "Site",
    destination: "https://example.com",
    highlight: false,
    openInNewTab: false,
  },
  header: { text: "Work" },
  text: {
    nodes: [{ type: "paragraph", children: [{ type: "text", value: "Bio" }] }],
  },
  divider: {},
  image: { assetId: "01980500-0000-7000-8000-0000000000aa", alt: "A photo" },
  "social-icons": {
    items: [{ network: "website", url: "https://example.com" }],
  },
  video: { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
  music: { url: "https://open.spotify.com/track/0198020012345678901234" },
};

function blockOf(kind: SectionBlockKind, id: string): Record<string, unknown> {
  return {
    id,
    placement: {},
    visibility: {},
    type: kind,
    data: PUBLISH_DATA[kind],
  };
}

function sectionWith(
  layout: SectionLayoutKind,
  children: readonly Record<string, unknown>[],
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: SECTION_ID,
    type: "section",
    name: "Work",
    visibility: {},
    layout,
    blocks: [...children],
    ...extra,
  };
}

function draftDocument(items: readonly unknown[]): Record<string, unknown> {
  return { schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION, blocks: [...items] };
}

function publishDocument(items: readonly unknown[]): Record<string, unknown> {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    profile: { displayName: "Asha Brown" },
    blocks: [...items],
  };
}

const LAYOUTS_WITH_COLUMNS = ["grid", "cards"] as const;

describe("layout-kind compatibility (T08.04)", () => {
  it("accepts every shipped block kind in a list section", () => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Object.keys returns string[]; the literal record keys are exactly the block kinds
    const kinds = Object.keys(PUBLISH_DATA) as SectionBlockKind[];
    for (const kind of kinds) {
      const accepted = pageDocumentV1PublishSchema.safeParse(
        publishDocument([sectionWith("list", [blockOf(kind, BLOCK_ID_1)])]),
      );
      expect(accepted.success, `list accepts ${kind}`).toBe(true);
    }
  });

  it("refuses an incompatible child in draft and publish, without losing it", () => {
    // Drafts refuse the incompatible document too: refusal, not silent content
    // loss — the editor's last valid copy is what stays saved.
    const refused = sectionWith("grid", [blockOf("header", BLOCK_ID_1)]);
    expect(
      pageDocumentV1DraftSchema.safeParse(draftDocument([refused])).success,
    ).toBe(false);
    expect(
      pageDocumentV1PublishSchema.safeParse(publishDocument([refused])).success,
    ).toBe(false);
  });

  it("keeps a compatible document renderable after the layout change", () => {
    const accepted = sectionWith("cards", [
      blockOf("link", BLOCK_ID_1),
      blockOf("image", BLOCK_ID_2),
    ]);
    expect(
      pageDocumentV1PublishSchema.safeParse(publishDocument([accepted]))
        .success,
    ).toBe(true);
  });

  it("accepts every configured compatible kind for each non-list layout", () => {
    const nonListLayouts =
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Object.keys returns string[]; the record keys are exactly the layout kinds
      (Object.keys(sectionLayoutBlockKinds) as SectionLayoutKind[]).filter(
        (layout) => layout !== "list",
      );
    for (const layout of nonListLayouts) {
      for (const kind of sectionLayoutBlockKinds[layout]) {
        const children =
          layout === "banner"
            ? [blockOf(kind, BLOCK_ID_1)]
            : [blockOf(kind, BLOCK_ID_1)];
        const parsed = pageDocumentV1PublishSchema.safeParse(
          publishDocument([sectionWith(layout, children)]),
        );
        expect(parsed.success, `${layout} accepts ${kind}`).toBe(true);
      }
    }
  });

  it("refuses every configured incompatible kind for each layout", () => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Object.keys returns string[]; the literal record keys are exactly the block kinds
    const allKinds = Object.keys(PUBLISH_DATA) as SectionBlockKind[];
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Object.keys returns string[]; the record keys are exactly the layout kinds
    const layouts = Object.keys(sectionLayoutBlockKinds) as SectionLayoutKind[];
    for (const layout of layouts) {
      const allowed = new Set<string>(sectionLayoutBlockKinds[layout]);
      for (const kind of allKinds) {
        if (allowed.has(kind)) {
          continue;
        }
        const parsed = pageDocumentV1PublishSchema.safeParse(
          publishDocument([sectionWith(layout, [blockOf(kind, BLOCK_ID_1)])]),
        );
        expect(parsed.success, `${layout} refuses ${kind}`).toBe(false);
      }
    }
  });

  it("banner contains exactly one child, and it is Image or Text", () => {
    expect(bannerBlockKinds).toStrictEqual(["image", "text"]);
    const twoChildren = sectionWith("banner", [
      blockOf("image", BLOCK_ID_1),
      blockOf("text", BLOCK_ID_2),
    ]);
    expect(
      pageDocumentV1PublishSchema.safeParse(publishDocument([twoChildren]))
        .success,
    ).toBe(false);
    const zeroChildren = sectionWith("banner", []);
    expect(
      pageDocumentV1DraftSchema.safeParse(draftDocument([zeroChildren]))
        .success,
    ).toBe(false);
  });

  it("grid and cards share the Link-and-Image-only vocabulary", () => {
    expect(gridBlockKinds).toStrictEqual(["link", "image"]);
    expect(cardsBlockKinds).toStrictEqual(["link", "image"]);
    expect(carouselBlockKinds).toStrictEqual(["link", "image"]);
  });
});

describe("grid and cards column slot (T08.04)", () => {
  it("accepts the default and maximum column counts from config", () => {
    for (const layout of LAYOUTS_WITH_COLUMNS) {
      const counts = sectionColumnCounts[layout];
      for (const columns of [counts.default, counts.max]) {
        const parsed = pageDocumentV1PublishSchema.safeParse(
          publishDocument([
            sectionWith(layout, [blockOf("link", BLOCK_ID_1)], {
              columns,
            }),
          ]),
        );
        expect(parsed.success, `${layout} accepts ${columns} columns`).toBe(
          true,
        );
      }
    }
  });

  it("refuses a column count outside the configured bounds", () => {
    for (const layout of LAYOUTS_WITH_COLUMNS) {
      const counts = sectionColumnCounts[layout];
      for (const columns of [counts.max + 1, counts.default - 1, 0]) {
        const parsed = pageDocumentV1DraftSchema.safeParse(
          draftDocument([
            sectionWith(layout, [blockOf("link", BLOCK_ID_1)], {
              columns,
            }),
          ]),
        );
        expect(parsed.success, `${layout} refuses ${columns} columns`).toBe(
          false,
        );
      }
    }
  });

  it("carries columns only on grid and cards, never on other layouts", () => {
    const withColumns = sectionWith("carousel", [blockOf("link", BLOCK_ID_1)], {
      columns: sectionColumnCounts.grid.default,
    });
    expect(
      pageDocumentV1DraftSchema.safeParse(draftDocument([withColumns])).success,
    ).toBe(false);
    const listWithColumns = sectionWith("list", [blockOf("link", BLOCK_ID_1)], {
      columns: 2,
    });
    expect(
      pageDocumentV1DraftSchema.safeParse(draftDocument([listWithColumns]))
        .success,
    ).toBe(false);
    const bannerWithColumns = sectionWith(
      "banner",
      [blockOf("text", BLOCK_ID_1)],
      {
        columns: 2,
      },
    );
    expect(
      pageDocumentV1DraftSchema.safeParse(draftDocument([bannerWithColumns]))
        .success,
    ).toBe(false);
  });
});

describe("layout compatibility under fast-check (T08.04)", () => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Object.keys returns string[]; the literal record keys are exactly the layout kinds
  const layouts = Object.keys(sectionLayoutBlockKinds) as SectionLayoutKind[];
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Object.keys returns string[]; the literal record keys are exactly the block kinds
  const kinds = Object.keys(PUBLISH_DATA) as SectionBlockKind[];

  it("accepts exactly the compatible (layout, kind) pairs and refuses the rest", () => {
    const compatiblePair = fc
      .record({
        layout: fc.constantFrom(...layouts),
        kind: fc.constantFrom(...kinds),
        childCount: fc.integer({ min: 1, max: 4 }),
      })
      .filter((case_) => sectionLayoutBlockKinds[case_.layout].length > 0)
      .chain((case_) => {
        const allowed = sectionLayoutBlockKinds[case_.layout];
        return fc.constantFrom(...allowed).map((kind) => ({ ...case_, kind }));
      });

    fc.assert(
      fc.property(compatiblePair, (case_) => {
        const children = Array.from(
          { length: case_.layout === "banner" ? 1 : case_.childCount },
          (_, index) =>
            blockOf(
              case_.kind,
              `01980500-0000-7000-8000-${String(index + 1).padStart(12, "0")}`,
            ),
        );
        const parsed = pageDocumentV1PublishSchema.safeParse(
          publishDocument([sectionWith(case_.layout, children)]),
        );
        expect(parsed.success).toBe(true);
      }),
    );

    const incompatiblePair = fc
      .record({
        layout: fc.constantFrom(...layouts),
        kind: fc.constantFrom(...kinds),
      })
      .filter(
        (case_) =>
          !(
            sectionLayoutBlockKinds[case_.layout] as readonly string[]
          ).includes(case_.kind),
      );
    fc.assert(
      fc.property(incompatiblePair, (case_) => {
        const parsed = pageDocumentV1PublishSchema.safeParse(
          publishDocument([
            sectionWith(case_.layout, [blockOf(case_.kind, BLOCK_ID_1)]),
          ]),
        );
        expect(parsed.success).toBe(false);
      }),
    );
  });
});

describe("the saved reading order survives layout choice (T08.04)", () => {
  it("keeps section children in their saved order regardless of layout kind", () => {
    const children = [
      blockOf("link", BLOCK_ID_1),
      blockOf("image", BLOCK_ID_2),
    ];
    for (const layout of ["list", "grid", "cards", "carousel"] as const) {
      const parsed = pageDocumentV1PublishSchema.safeParse(
        publishDocument([sectionWith(layout, children)]),
      );
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        const item = parsed.data.blocks[0];
        if (item?.type === "section") {
          expect(item.blocks.map((child: BlockPublish) => child.id)).toEqual([
            BLOCK_ID_1,
            BLOCK_ID_2,
          ]);
        }
      }
    }
  });
});
