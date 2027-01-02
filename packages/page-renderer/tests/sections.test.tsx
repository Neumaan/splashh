// @vitest-environment node
import type {
  BlockDraft,
  BlockPublish,
  PageDocumentV1Publish,
  SectionDraft,
  SectionPublish,
} from "@saas/api-contract";
import { defaultSectionLayout, sectionsMax } from "@saas/config/sections";
import { limits } from "@saas/config/limits";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  PageRenderer,
  defaultPageTheme,
  nextVisibilityTransition,
  renderableItems,
  visibleTopLevelItems,
} from "../index";
import { pageDocumentV1PublishSchema } from "@saas/api-contract";
import { RENDERER_LABELS, RENDER_NOW } from "./fixtures";

/**
 * Section container rendering and visibility (T08.06, D237): joint
 * ancestor-and-child visibility, the shared three-pin budget over top-level
 * sections and ungrouped blocks, the optional in-flow navigation with stable
 * id-based anchors, and cache bounds that include section transitions.
 * Rendering must never mutate the saved document order.
 */

const SECTION_ID = "01980700-0000-7000-8000-0000000000e1";
const SECTION_ID_2 = "01980700-0000-7000-8000-0000000000e2";
const BLOCK_ID_1 = "01980700-0000-7000-8000-0000000000b1";
const BLOCK_ID_2 = "01980700-0000-7000-8000-0000000000b2";
const UNGROUPED_ID = "01980700-0000-7000-8000-0000000000a1";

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

function section(overrides: Partial<SectionPublish> = {}): SectionPublish {
  return {
    id: SECTION_ID,
    type: "section",
    name: "Work",
    visibility: { hidden: false, pinned: false },
    blocks: [linkBlock(BLOCK_ID_1, "Album")],
    ...overrides,
  };
}

function documentWith(
  items: readonly (BlockPublish | SectionPublish)[],
): PageDocumentV1Publish {
  return {
    schemaVersion: 1,
    profile: { displayName: "Asha Brown" },
    blocks: [...items],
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
      {...overrides}
    />,
  );
}

describe("sections with themes, scenes and fonts", () => {
  it("preserves section content and navigation with a complete theme and locked scene", () => {
    const document = pageDocumentV1PublishSchema.parse({
      ...documentWith([section({ navigation: { label: "Work" } })]),
      theme: defaultPageTheme(),
      scene: { timing: "locked", phase: "night" },
    });
    const markup = renderMarkup(document, { links: "enabled" });

    expect(markup).toContain('data-spr-scene="night"');
    expect(markup).toContain('data-spr-mode="fixed-light"');
    expect(markup).toContain(`href="#spr-section-${SECTION_ID}"`);
    expect(markup).toContain("Album");
  });

  it("emits the nested child's theme rules and uploaded font alongside section markup", () => {
    const fontAssetId = "01980700-0000-7000-8000-0000000000f1";
    const document = pageDocumentV1PublishSchema.parse({
      ...documentWith([section()]),
      theme: {
        ...defaultPageTheme(),
        overrides: {
          blocks: {
            [BLOCK_ID_1]: {
              controls: { shadow: "soft" },
              typography: { headingFontAssetId: fontAssetId },
            },
          },
        },
      },
    });
    const markup = renderMarkup(document, {
      media: {
        imageSource: () => undefined,
        fontSource: () => ({ src: "https://media.test/sanitized/font.woff2" }),
      },
    });

    expect(markup).toContain(`data-spr-block-id="${BLOCK_ID_1}"`);
    expect(markup).toContain(`[data-spr-block-id="${BLOCK_ID_1}"]{`);
    expect(markup).toContain("spr-shadow-soft");
    expect(markup).toContain(
      `@font-face{font-family:"spr-font-${fontAssetId}"`,
    );
    expect(markup).toContain(`id="spr-section-${SECTION_ID}"`);
  });
});

describe("renderableItems (T08.06)", () => {
  it("keeps publish-complete blocks and sections with their complete children", () => {
    const items = renderableItems([section(), linkBlock(UNGROUPED_ID, "Site")]);
    expect(items).toHaveLength(2);
    const first = items[0];
    if (first?.type !== "section") {
      throw new Error("expected a section item");
    }
    expect(first.blocks.map((child) => child.id)).toEqual([BLOCK_ID_1]);
  });

  it("drops incomplete draft blocks and children (preview renders validated content only)", () => {
    const draftChild: BlockDraft = {
      id: BLOCK_ID_1,
      placement: {},
      visibility: { hidden: false, pinned: false },
      type: "link",
      data: { title: "Album" },
    };
    const draftSection: SectionDraft = {
      id: SECTION_ID,
      type: "section",
      name: "Work",
      visibility: { hidden: false, pinned: false },
      blocks: [draftChild],
    };
    const items = renderableItems([
      draftSection,
      linkBlock(UNGROUPED_ID, "Site"),
    ]);
    expect(items.map((item) => item.type)).toEqual(["link"]);
  });

  it("drops an incomplete section but keeps its complete siblings", () => {
    const unnamed = { ...section(), name: undefined };
    const items = renderableItems([unnamed, section({ id: SECTION_ID_2 })]);
    expect(items.map((item) => item.type)).toEqual(["section"]);
  });
});

describe("visibleTopLevelItems — joint visibility (T08.06)", () => {
  it("hides a section's children when the section is hidden", () => {
    const items = visibleTopLevelItems(
      [section({ visibility: { hidden: true, pinned: false } })],
      RENDER_NOW,
    );
    expect(items).toHaveLength(0);
  });

  it("hides a visible section's hidden child but keeps its visible sibling", () => {
    const items = visibleTopLevelItems(
      [
        section({
          blocks: [
            {
              ...linkBlock(BLOCK_ID_1, "Album"),
              visibility: { hidden: true, pinned: false },
            },
            linkBlock(BLOCK_ID_2, "Site"),
          ],
        }),
      ],
      RENDER_NOW,
    );
    expect(items).toHaveLength(1);
    const first = items[0];
    if (first?.type !== "section") {
      throw new Error("expected a section item");
    }
    expect(first.blocks.map((child) => child.id)).toEqual([BLOCK_ID_2]);
  });

  it("drops a section left with no visible children", () => {
    const items = visibleTopLevelItems(
      [
        section({
          blocks: [
            {
              ...linkBlock(BLOCK_ID_1, "Album"),
              visibility: { hidden: true, pinned: false },
            },
          ],
        }),
        linkBlock(UNGROUPED_ID, "Site"),
      ],
      RENDER_NOW,
    );
    expect(items.map((item) => item.type)).toEqual(["link"]);
  });

  it("applies the section's schedule window to the whole section", () => {
    const future = section({
      visibility: {
        hidden: false,
        pinned: false,
        startsAt: "2027-06-01T00:00:00Z",
      },
    });
    expect(
      visibleTopLevelItems([future], new Date("2027-01-15T12:00:00Z")),
    ).toHaveLength(0);
    expect(
      visibleTopLevelItems([future], new Date("2027-07-01T00:00:00Z")),
    ).toHaveLength(1);
  });
});

describe("visibleTopLevelItems — the shared pin budget (T08.06)", () => {
  it("promotes visible pinned sections and ungrouped blocks together, capped at the limit", () => {
    const items = [
      linkBlock(UNGROUPED_ID, "Plain"),
      section({
        visibility: { hidden: false, pinned: true },
        blocks: [linkBlock(BLOCK_ID_1, "Pinned section")],
      }),
      section({
        id: SECTION_ID_2,
        visibility: { hidden: false, pinned: true },
        blocks: [linkBlock(BLOCK_ID_2, "Pinned section two")],
      }),
    ];
    const ordered = visibleTopLevelItems(items, RENDER_NOW);
    expect(ordered.map((item) => item.id)).toEqual([
      SECTION_ID,
      SECTION_ID_2,
      UNGROUPED_ID,
    ]);
  });

  it("never promotes a pinned child inside a section", () => {
    // A pinned child is contract-invalid; the renderer keeps the child in
    // place rather than promoting it (pins are a top-level budget).
    const pinnedChild = {
      ...linkBlock(BLOCK_ID_1, "Album"),
      visibility: { hidden: false, pinned: true },
    };
    const ordered = visibleTopLevelItems(
      [section({ blocks: [pinnedChild] })],
      RENDER_NOW,
    );
    expect(ordered).toHaveLength(1);
  });
});

describe("nextVisibilityTransition — section cache bounds (T08.06)", () => {
  it("includes a section's own future boundary", () => {
    const document = documentWith([
      section({
        visibility: {
          hidden: false,
          pinned: false,
          endsAt: "2027-01-20T00:00:00Z",
        },
      }),
    ]);
    expect(nextVisibilityTransition(document, RENDER_NOW)).toBe(
      "2027-01-20T00:00:00.000Z",
    );
  });

  it("includes a visible section child's boundary", () => {
    const document = documentWith([
      section({
        blocks: [
          {
            ...linkBlock(BLOCK_ID_1, "Album"),
            visibility: {
              hidden: false,
              pinned: false,
              endsAt: "2027-01-18T00:00:00Z",
            },
          },
        ],
      }),
    ]);
    expect(nextVisibilityTransition(document, RENDER_NOW)).toBe(
      "2027-01-18T00:00:00.000Z",
    );
  });

  it("ignores a manually hidden section and its children entirely", () => {
    const document = documentWith([
      section({
        visibility: { hidden: true, pinned: false },
        blocks: [
          {
            ...linkBlock(BLOCK_ID_1, "Album"),
            visibility: {
              hidden: false,
              pinned: false,
              endsAt: "2027-01-18T00:00:00Z",
            },
          },
        ],
      }),
    ]);
    expect(nextVisibilityTransition(document, RENDER_NOW)).toBeNull();
  });

  it("keeps ungrouped block boundaries and takes the earliest", () => {
    const document = documentWith([
      section({
        visibility: {
          hidden: false,
          pinned: false,
          endsAt: "2027-01-20T00:00:00Z",
        },
      }),
      {
        ...linkBlock(UNGROUPED_ID, "Site"),
        visibility: {
          hidden: false,
          pinned: false,
          endsAt: "2027-01-16T00:00:00Z",
        },
      },
    ]);
    expect(nextVisibilityTransition(document, RENDER_NOW)).toBe(
      "2027-01-16T00:00:00.000Z",
    );
  });
});

describe("PageRenderer — section markup (T08.06)", () => {
  it("renders sections as containers with id-based anchors and the layout slot", () => {
    const markup = renderMarkup(
      documentWith([section(), linkBlock(UNGROUPED_ID, "Site")]),
      { links: "enabled" },
    );
    expect(markup).toContain(`id="spr-section-${SECTION_ID}"`);
    expect(markup).toContain('data-spr-layout="list"');
    expect(markup).toContain('<ol class="spr-section-blocks">');
    expect(markup).toContain(
      '<li class="spr-block spr-block-link spr-align-left"',
    );
  });

  it("renders no navigation when no section opts in", () => {
    const markup = renderMarkup(documentWith([section()]));
    expect(markup).not.toContain("spr-section-nav");
  });

  it("renders the optional in-flow navigation for opted-in visible sections only", () => {
    const document = documentWith([
      section({ navigation: { label: "Selected work" } }),
      section({
        id: SECTION_ID_2,
        name: "Hidden",
        visibility: { hidden: true, pinned: false },
        navigation: { label: "Hidden label" },
      }),
    ]);
    const markup = renderMarkup(document, { links: "enabled" });
    expect(markup).toContain('<nav class="spr-section-nav"');
    expect(markup).toContain("Selected work");
    expect(markup).not.toContain("Hidden label");
    expect(markup).toContain(`href="#spr-section-${SECTION_ID}"`);
  });

  it("keeps stable anchors across rename and reorder", () => {
    const renamedReordered = documentWith([
      linkBlock(UNGROUPED_ID, "Site"),
      section({
        name: "Renamed section",
        navigation: { label: "Renamed label" },
      }),
    ]);
    const markup = renderMarkup(renamedReordered, { links: "enabled" });
    expect(markup).toContain(`id="spr-section-${SECTION_ID}"`);
    expect(markup).toContain(`href="#spr-section-${SECTION_ID}"`);
    expect(markup).toContain("Renamed label");
  });

  it("removes navigation entries when the section is deleted", () => {
    const without = documentWith([section(), linkBlock(UNGROUPED_ID, "Site")]);
    const markup = renderMarkup(without, { links: "enabled" });
    expect(markup).not.toContain('<nav class="spr-section-nav"');
  });

  it("does not mutate the saved document while rendering", () => {
    const document = documentWith([
      section({
        visibility: { hidden: false, pinned: true },
        navigation: { label: "Work" },
      }),
      linkBlock(UNGROUPED_ID, "Site"),
    ]);
    const snapshot = JSON.stringify(document);
    renderMarkup(document, { links: "enabled" });
    visibleTopLevelItems(document.blocks, RENDER_NOW);
    expect(JSON.stringify(document)).toBe(snapshot);
  });

  it("renders a page of the maximum section shape within the performance bound", () => {
    const items: (BlockPublish | SectionPublish)[] = [];
    const perSection = Math.floor(
      (limits.blocksPerPage - sectionsMax) / sectionsMax,
    );
    let childSuffix = 0;
    for (let index = 0; index < sectionsMax; index += 1) {
      const children = Array.from({ length: perSection }, () => {
        childSuffix += 1;
        return linkBlock(
          `01980900-0000-7000-8000-${String(childSuffix).padStart(12, "0")}`,
          `Link ${childSuffix}`,
        );
      });
      items.push(
        section({
          id: `01980800-0000-7000-8000-${String(index).padStart(12, "0")}`,
          name: `Section ${index}`,
          navigation: { label: `Section ${index}` },
          blocks: children,
        }),
      );
    }
    const document = documentWith(items);
    const startedAt = Date.now();
    const markup = renderMarkup(document, { links: "enabled" });
    const elapsed = Date.now() - startedAt;
    expect(markup).toContain("Section 0");
    expect(markup).toContain(
      `id="spr-section-01980800-0000-7000-8000-000000000000"`,
    );
    expect(elapsed).toBeLessThan(LONG_PAGE_RENDER_BUDGET_MS);
  });

  it("defaults an absent layout slot to the confirmed list default", () => {
    const markup = renderMarkup(documentWith([section()]));
    expect(markup).toContain('data-spr-layout="list"');
    expect(defaultSectionLayout).toBe("list");
  });
});

const LONG_PAGE_RENDER_BUDGET_MS = 500;
