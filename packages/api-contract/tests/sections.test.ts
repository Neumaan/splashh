import * as fc from "fast-check";
import { describe, expect, expectTypeOf, it } from "vitest";
import { limits } from "@saas/config/limits";
import {
  defaultSectionLayout,
  sectionLayoutKinds,
  sectionNameMaxChars,
  sectionsMax,
  sectionNavLabelMaxChars,
} from "@saas/config/sections";

import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  pageDocumentV1DraftSchema,
  pageDocumentV1PublishSchema,
  type BlockDraft,
  type BlockPublish,
  type DocumentItemDraft,
  type DocumentItemPublish,
  type SectionDraft,
  type SectionPublish,
} from "../index";

/**
 * Section container contract coverage (T08.06, CUS-06): one level of named
 * top-level sections in the v1 page document, optional ungrouped blocks, the
 * 20-section cap, containers and every child counting toward the existing
 * block cap, no nested sections, no pinned children (pins are a shared
 * top-level budget), the layout slot with the confirmed `list` default, and
 * the optional navigation entry with its label. Draft allows the incomplete
 * states publish refuses (D233).
 */

const SECTION_ID = "01980400-0000-7000-8000-0000000000e1";
const OTHER_SECTION_ID = "01980400-0000-7000-8000-0000000000e2";
const BLOCK_ID_1 = "01980400-0000-7000-8000-0000000000b1";
const BLOCK_ID_2 = "01980400-0000-7000-8000-0000000000b2";

function dividerBlock(id: string): Record<string, unknown> {
  return { id, placement: {}, visibility: {}, type: "divider", data: {} };
}

function section(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: SECTION_ID,
    type: "section",
    name: "Work",
    visibility: {},
    blocks: [dividerBlock(BLOCK_ID_1)],
    ...overrides,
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

function linkPublishBlock(id: string): Record<string, unknown> {
  return {
    id,
    placement: {},
    visibility: {},
    type: "link",
    data: {
      title: "Site",
      destination: "https://example.com",
      highlight: false,
      openInNewTab: false,
    },
  };
}

describe("section items in the v1 document (T08.06)", () => {
  it("accepts a complete section with children next to ungrouped blocks", () => {
    const draft = draftDocument([linkPublishBlock(BLOCK_ID_1), section()]);
    const draftParsed = pageDocumentV1DraftSchema.safeParse(draft);
    expect(draftParsed.success).toBe(true);
    if (draftParsed.success) {
      const items = draftParsed.data.blocks ?? [];
      expect(items.map((item) => item.type)).toStrictEqual(["link", "section"]);
    }
    const publishParsed = pageDocumentV1PublishSchema.safeParse(
      publishDocument([linkPublishBlock(BLOCK_ID_1), section()]),
    );
    expect(publishParsed.success).toBe(true);
  });

  it("keeps the published block schemas valid for section children", () => {
    const publishParsed = pageDocumentV1PublishSchema.safeParse(
      publishDocument([
        section({
          blocks: [linkPublishBlock(BLOCK_ID_1), dividerBlock(BLOCK_ID_2)],
        }),
      ]),
    );
    expect(publishParsed.success).toBe(true);
  });

  it("types the item union so drafts and publishes discriminate on type", () => {
    expectTypeOf<DocumentItemDraft>().toEqualTypeOf<
      BlockDraft | SectionDraft
    >();
    expectTypeOf<DocumentItemPublish>().toEqualTypeOf<
      BlockPublish | SectionPublish
    >();
  });

  it("refuses a nested section as a section child (one level only)", () => {
    const nested = draftDocument([
      section({ blocks: [section({ id: OTHER_SECTION_ID })] }),
    ]);
    expect(pageDocumentV1DraftSchema.safeParse(nested).success).toBe(false);
  });

  it("requires a publish name while drafts allow it missing (D233)", () => {
    const withoutName = draftDocument([section({ name: undefined })]);
    expect(pageDocumentV1DraftSchema.safeParse(withoutName).success).toBe(true);
    expect(
      pageDocumentV1PublishSchema.safeParse(
        publishDocument([section({ name: undefined })]),
      ).success,
    ).toBe(false);
  });

  it("allows an empty section as a draft but refuses it at publish", () => {
    const emptySection = section({ blocks: [] });
    expect(
      pageDocumentV1DraftSchema.safeParse(draftDocument([emptySection]))
        .success,
    ).toBe(true);
    expect(
      pageDocumentV1PublishSchema.safeParse(publishDocument([emptySection]))
        .success,
    ).toBe(false);
    expect(
      pageDocumentV1PublishSchema.safeParse(
        publishDocument([section({ blocks: undefined })]),
      ).success,
    ).toBe(false);
  });

  it("bounds the section name and navigation label from config", () => {
    const overName = section({ name: "x".repeat(sectionNameMaxChars + 1) });
    expect(
      pageDocumentV1DraftSchema.safeParse(draftDocument([overName])).success,
    ).toBe(false);

    const label = "y".repeat(sectionNavLabelMaxChars + 1);
    expect(
      pageDocumentV1DraftSchema.safeParse(
        draftDocument([section({ navigation: { label } })]),
      ).success,
    ).toBe(false);
    expect(
      pageDocumentV1PublishSchema.safeParse(
        publishDocument([section({ navigation: { label } })]),
      ).success,
    ).toBe(false);
    expect(
      pageDocumentV1DraftSchema.safeParse(
        draftDocument([section({ navigation: { label: "Work" } })]),
      ).success,
    ).toBe(true);
  });

  it("requires the navigation label when navigation is present", () => {
    expect(
      pageDocumentV1DraftSchema.safeParse(
        draftDocument([section({ navigation: { label: "" } })]),
      ).success,
    ).toBe(false);
  });

  it("accepts every configured layout kind and defaults to list", () => {
    // T08.04 compatibility: the default child here is a divider, which only
    // the list layout accepts, so non-list layouts pair with a link child and
    // the banner with a single text child.
    for (const layout of sectionLayoutKinds) {
      const children =
        layout === "banner"
          ? [
              {
                ...dividerBlock(BLOCK_ID_1),
                type: "text",
                data: {
                  nodes: [
                    {
                      type: "paragraph",
                      children: [{ type: "text", value: "Hi" }],
                    },
                  ],
                },
              },
            ]
          : layout === "list"
            ? [dividerBlock(BLOCK_ID_1)]
            : [linkPublishBlock(BLOCK_ID_1)];
      expect(
        pageDocumentV1PublishSchema.safeParse(
          publishDocument([section({ layout, blocks: children })]),
        ).success,
        `publish accepts ${layout}`,
      ).toBe(true);
    }
    expect(
      pageDocumentV1PublishSchema.safeParse(
        publishDocument([section({ layout: "masonry" })]),
      ).success,
    ).toBe(false);
    const withoutLayout = pageDocumentV1PublishSchema.parse(
      publishDocument([section()]),
    );
    const item = withoutLayout.blocks[0];
    expect(item?.type === "section" && item.layout === undefined).toBe(true);
    expect(defaultSectionLayout).toBe("list");
  });

  it("caps sections at the configured maximum", () => {
    const sections = Array.from({ length: sectionsMax }, (_, index) =>
      section({
        id: `01980400-0000-7000-8000-${String(index).padStart(12, "0")}`,
        blocks: [dividerBlock(BLOCK_ID_1)],
      }),
    );
    expect(
      pageDocumentV1DraftSchema.safeParse(draftDocument(sections)).success,
    ).toBe(true);
    const oneTooMany = [
      ...sections,
      section({ id: OTHER_SECTION_ID, blocks: [dividerBlock(BLOCK_ID_2)] }),
    ];
    const rejected = pageDocumentV1DraftSchema.safeParse(
      draftDocument(oneTooMany),
    );
    expect(rejected.success).toBe(false);
  });

  it("counts containers and every child toward the existing block cap", () => {
    // 99 ungrouped blocks + 1 section container + 1 child = 101 nodes.
    const blocks = Array.from({ length: limits.blocksPerPage - 1 }, (_, i) =>
      dividerBlock(
        `01980400-0000-7000-8000-${String(i + 100).padStart(12, "0")}`,
      ),
    );
    const over = pageDocumentV1DraftSchema.safeParse(
      draftDocument([...blocks, section()]),
    );
    expect(over.success).toBe(false);
    // 98 ungrouped + 1 container + 1 child = exactly the cap.
    const within = pageDocumentV1DraftSchema.safeParse(
      draftDocument([...blocks.slice(1), section()]),
    );
    expect(within.success).toBe(true);
  });

  it("rejects a pinned child: pins are a shared top-level budget", () => {
    const pinnedChild = {
      ...dividerBlock(BLOCK_ID_1),
      visibility: { pinned: true },
    };
    const rejected = pageDocumentV1DraftSchema.safeParse(
      draftDocument([section({ blocks: [pinnedChild] })]),
    );
    expect(rejected.success).toBe(false);
    if (rejected.success) return;
    const paths = rejected.error.issues.map((issue) => issue.path.join("."));
    expect(paths).toContain(`blocks.0.blocks.0.visibility.pinned`);
    expect(
      pageDocumentV1PublishSchema.safeParse(
        publishDocument([section({ blocks: [pinnedChild] })]),
      ).success,
    ).toBe(false);
  });

  it("rejects a duplicate section id or one colliding with a block id", () => {
    const duplicate = pageDocumentV1DraftSchema.safeParse(
      draftDocument([
        section(),
        section({ blocks: [dividerBlock(BLOCK_ID_2)] }),
      ]),
    );
    expect(duplicate.success).toBe(false);
    const collision = pageDocumentV1DraftSchema.safeParse(
      draftDocument([
        dividerBlock(SECTION_ID),
        section({ blocks: [dividerBlock(BLOCK_ID_2)] }),
      ]),
    );
    expect(collision.success).toBe(false);
  });

  it("shares the D237 visibility rules with blocks", () => {
    const reversed = section({
      visibility: {
        hidden: false,
        pinned: false,
        startsAt: "2027-03-01T13:00:00Z",
        endsAt: "2027-03-01T12:00:00Z",
      },
    });
    expect(
      pageDocumentV1DraftSchema.safeParse(draftDocument([reversed])).success,
    ).toBe(false);
    const windowed = section({
      visibility: {
        hidden: false,
        pinned: false,
        startsAt: "2027-03-01T12:00:00Z",
        endsAt: "2027-03-01T13:00:00Z",
      },
    });
    expect(
      pageDocumentV1DraftSchema.safeParse(draftDocument([windowed])).success,
    ).toBe(true);
  });

  it("matches the section-count and node-count rules over generated documents", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: sectionsMax + 2 }),
        fc.integer({ min: 0, max: 4 }),
        fc.integer({ min: 0, max: 3 }),
        (sectionCount, childrenEach, ungrouped) => {
          const sections = Array.from({ length: sectionCount }, (_, index) =>
            section({
              id: `01980400-0000-7000-8000-${String(index).padStart(12, "0")}`,
              blocks: Array.from(
                { length: childrenEach },
                (_childIndex, child) =>
                  dividerBlock(
                    `01980500-0000-7000-8000-${String(index * 10 + child).padStart(12, "0")}`,
                  ),
              ),
            }),
          );
          const loose = Array.from({ length: ungrouped }, (_, index) =>
            dividerBlock(
              `01980600-0000-7000-8000-${String(index).padStart(12, "0")}`,
            ),
          );
          const total = sectionCount + sectionCount * childrenEach + ungrouped;
          const parsed = pageDocumentV1DraftSchema.safeParse(
            draftDocument([...loose, ...sections]),
          );
          // A draft may hold empty sections (D233); the only structural
          // refusals here are the 20-section cap and the 100-node cap.
          const shouldPass =
            sectionCount <= sectionsMax && total <= limits.blocksPerPage;
          expect(parsed.success).toBe(shouldPass);
        },
      ),
      { numRuns: 60 },
    );
  });
});
