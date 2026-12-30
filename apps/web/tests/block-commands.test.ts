import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  pageDocumentV1DraftSchema,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { describe, expect, it } from "vitest";

import {
  sectionColumnCounts,
  sectionsMax,
  sectionNameMaxChars,
  sectionNavLabelMaxChars,
} from "@saas/config/sections";
import {
  addBlock,
  addSection,
  countPinnedBlocks,
  countSections,
  countPinnedItems,
  deleteSection,
  duplicateBlock,
  moveBlock,
  moveBlockIntoSection,
  moveSection,
  moveSectionChildOut,
  removeBlock,
  renameSection,
  reorderBlock,
  setSectionLayout,
  setSectionNavigation,
  updateBlockData,
  updateBlockVisibility,
  updateProfile,
  updateSectionVisibility,
  validateBlockSchedule,
} from "../src/editor/block-commands";
import { createBlockDraft } from "../src/editor/block-registry";

const ID_1 = "01950000-0000-7000-8000-000000000001";
const ID_2 = "01950000-0000-7000-8000-000000000002";
const ID_3 = "01950000-0000-7000-8000-000000000003";
const ID_4 = "01950000-0000-7000-8000-000000000004";
const ID_5 = "01950000-0000-7000-8000-000000000005";

function emptyDoc(): PageDocumentV1Draft {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    blocks: [],
  };
}

describe("block-commands (D229, D232, D237, T06.03)", () => {
  it("adds a block and enforces limits.blocksPerPage", () => {
    const added = addBlock(emptyDoc(), "link", { id: ID_1 });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.blockId).toBe(ID_1);
    expect(added.document.blocks).toHaveLength(1);
    expect(pageDocumentV1DraftSchema.safeParse(added.document).success).toBe(
      true,
    );

    const fullDoc: PageDocumentV1Draft = {
      schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
      blocks: Array.from({ length: limits.blocksPerPage }, () =>
        createBlockDraft("divider"),
      ),
    };
    const rejected = addBlock(fullDoc, "link", { id: ID_2 });
    expect(rejected.ok).toBe(false);
    if (rejected.ok) return;
    expect(rejected.reason).toBe("block-limit");
    expect(rejected.document.blocks).toHaveLength(limits.blocksPerPage);
  });

  it("updates block data immutably", () => {
    const start = addBlock(emptyDoc(), "header", { id: ID_1 });
    if (!start.ok) throw new Error("expected ok");
    const updated = updateBlockData(start.document, ID_1, () => ({
      text: "Latest releases",
    }));
    const updatedBlocks = updated.blocks ?? [];
    expect(
      updatedBlocks[0]?.type === "header" ? updatedBlocks[0].data : undefined,
    ).toStrictEqual({
      text: "Latest releases",
    });
    const startBlocks = start.document.blocks ?? [];
    expect(
      startBlocks[0]?.type === "header" ? startBlocks[0].data : undefined,
    ).toStrictEqual({});
  });

  it("enforces the pinned block cap (limits.pinnedBlocks = 3) while allowing unpin", () => {
    let doc = emptyDoc();
    for (const id of [ID_1, ID_2, ID_3, ID_4]) {
      const next = addBlock(doc, "divider", { id });
      if (!next.ok) throw new Error("expected ok");
      doc = next.document;
    }

    for (const id of [ID_1, ID_2, ID_3]) {
      const res = updateBlockVisibility(doc, id, { pinned: true });
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      doc = res.document;
    }
    expect(countPinnedBlocks(doc)).toBe(limits.pinnedBlocks);

    const fourth = updateBlockVisibility(doc, ID_4, { pinned: true });
    expect(fourth.ok).toBe(false);
    if (fourth.ok) return;
    expect(fourth.reason).toBe("pin-limit");
    expect(countPinnedBlocks(fourth.document)).toBe(limits.pinnedBlocks);

    const unpin = updateBlockVisibility(doc, ID_1, { pinned: false });
    expect(unpin.ok).toBe(true);
    if (!unpin.ok) return;
    expect(countPinnedBlocks(unpin.document)).toBe(limits.pinnedBlocks - 1);

    const nowAllowed = updateBlockVisibility(unpin.document, ID_4, {
      pinned: true,
    });
    expect(nowAllowed.ok).toBe(true);
    if (!nowAllowed.ok) return;
    expect(countPinnedBlocks(nowAllowed.document)).toBe(limits.pinnedBlocks);
  });

  it("validates block schedules and rejects endsAt <= startsAt", () => {
    expect(
      validateBlockSchedule({
        hidden: false,
        pinned: false,
        startsAt: "2027-01-10T10:00:00.000Z",
        endsAt: "2027-01-10T12:00:00.000Z",
      }),
    ).toBeNull();

    expect(
      validateBlockSchedule({
        hidden: false,
        pinned: false,
        startsAt: "2027-01-10T12:00:00.000Z",
        endsAt: "2027-01-10T10:00:00.000Z",
      }),
    ).toBe("end-before-start");

    expect(
      validateBlockSchedule({
        hidden: false,
        pinned: false,
        startsAt: "not-a-date",
      }),
    ).toBe("invalid-start");
  });

  it("moves blocks up and down and reorders by index", () => {
    let doc = emptyDoc();
    for (const id of [ID_1, ID_2, ID_3]) {
      const next = addBlock(doc, "divider", { id });
      if (!next.ok) throw new Error("expected ok");
      doc = next.document;
    }

    const movedUp = moveBlock(doc, ID_2, "up");
    expect(movedUp.blocks?.map((b) => b.id)).toEqual([ID_2, ID_1, ID_3]);

    const boundaryUp = moveBlock(movedUp, ID_2, "up");
    expect(boundaryUp.blocks?.map((b) => b.id)).toEqual([ID_2, ID_1, ID_3]);

    const movedDown = moveBlock(movedUp, ID_2, "down");
    expect(movedDown.blocks?.map((b) => b.id)).toEqual([ID_1, ID_2, ID_3]);

    const reordered = reorderBlock(doc, 0, 2);
    expect(reordered.blocks?.map((b) => b.id)).toEqual([ID_2, ID_3, ID_1]);
  });

  it("duplicates a block directly after its source with a new id", () => {
    let doc = emptyDoc();
    const first = addBlock(doc, "header", { id: ID_1 });
    if (!first.ok) throw new Error("expected ok");
    doc = updateBlockData(first.document, ID_1, () => ({ text: "Hello" }));
    const second = addBlock(doc, "divider", { id: ID_2 });
    if (!second.ok) throw new Error("expected ok");
    doc = second.document;

    const duplicated = duplicateBlock(doc, ID_1, ID_5);
    expect(duplicated.ok).toBe(true);
    if (!duplicated.ok) return;
    expect(duplicated.blockId).toBe(ID_5);
    expect(duplicated.document.blocks?.map((b) => b.id)).toEqual([
      ID_1,
      ID_5,
      ID_2,
    ]);
    const duplicatedBlocks = duplicated.document.blocks ?? [];
    expect(
      duplicatedBlocks[1]?.type === "header"
        ? duplicatedBlocks[1].data
        : undefined,
    ).toStrictEqual({ text: "Hello" });
  });

  it("removes a block and updates profile fields", () => {
    const start = addBlock(emptyDoc(), "divider", { id: ID_1 });
    if (!start.ok) throw new Error("expected ok");
    const removed = removeBlock(start.document, ID_1);
    expect(removed.blocks).toHaveLength(0);

    const withProfile = updateProfile(removed, {
      displayName: "Ada Lovelace",
      bio: "Analytical engine notes",
    });
    expect(withProfile.profile).toStrictEqual({
      displayName: "Ada Lovelace",
      bio: "Analytical engine notes",
    });

    const withMediaAndLinks = updateProfile(withProfile, {
      avatarAssetId: "01980200-0000-7000-8000-0000000000ff",
      links: [{ network: "website", url: "https://ada.example" }],
    });
    expect(withMediaAndLinks.profile).toStrictEqual({
      displayName: "Ada Lovelace",
      bio: "Analytical engine notes",
      avatarAssetId: "01980200-0000-7000-8000-0000000000ff",
      links: [{ network: "website", url: "https://ada.example" }],
    });
    const cleared = updateProfile(withMediaAndLinks, {
      avatarAssetId: undefined,
      links: [],
      bio: "",
    });
    expect(cleared.profile).toStrictEqual({
      displayName: "Ada Lovelace",
    });
  });
});

function docWithBlocks(ids: readonly string[]): PageDocumentV1Draft {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    blocks: ids.map((id) => createBlockDraft("divider", id)),
  };
}

describe("section commands (T08.06)", () => {
  const SECTION_ID = "01951000-0000-7000-8000-0000000000e1";
  const SECTION_ID_2 = "01951000-0000-7000-8000-0000000000e2";

  it("adds a named section within the section and node caps", () => {
    const doc = docWithBlocks([ID_1]);
    const added = addSection(doc, "Work", { id: SECTION_ID });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.sectionId).toBe(SECTION_ID);
    expect(added.document.blocks).toHaveLength(2);
    expect(pageDocumentV1DraftSchema.safeParse(added.document).success).toBe(
      true,
    );

    let full = docWithBlocks([]);
    for (let index = 0; index < sectionsMax; index += 1) {
      const each = addSection(full, `S${index}`, {
        id: `01951100-0000-7000-8000-${String(index).padStart(12, "0")}`,
      });
      if (each.ok) {
        full = each.document;
      }
    }
    expect(countSections(full)).toBe(sectionsMax);
    const refused = addSection(full, "Too many", { id: SECTION_ID_2 });
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.reason).toBe("section-limit");
  });

  it("renames a section and refuses an over-limit name", () => {
    const base = addSection(docWithBlocks([]), "Work", { id: SECTION_ID });
    if (!base.ok) throw new Error("expected ok");
    const renamed = renameSection(base.document, SECTION_ID, "Selected work");
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    const section = renamed.document.blocks?.[0];
    expect(section?.type === "section" && section.name).toBe("Selected work");

    const overLimit = "x".repeat(sectionNameMaxChars + 1);
    const refused = renameSection(base.document, SECTION_ID, overLimit);
    expect(refused.ok).toBe(false);
  });

  it("moves a pinned block into a section only after the confirmed pin clear", () => {
    let doc = docWithBlocks([ID_1, ID_2]);
    const pinned = updateBlockVisibility(doc, ID_1, { pinned: true });
    if (!pinned.ok) throw new Error("expected ok");
    doc = pinned.document;
    const withSection = addSection(doc, "Work", { id: SECTION_ID });
    if (!withSection.ok) throw new Error("expected ok");
    doc = withSection.document;

    const refused = moveBlockIntoSection(doc, ID_1, SECTION_ID);
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.reason).toBe("pin-clear-required");

    const moved = moveBlockIntoSection(doc, ID_1, SECTION_ID, {
      confirmPinClear: true,
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    const section = moved.document.blocks?.find(
      (item) => item.id === SECTION_ID,
    );
    expect(section?.type === "section" && section.blocks?.[0]?.id).toBe(ID_1);
    expect(
      section?.type === "section" && section.blocks?.[0]?.visibility.pinned,
    ).toBe(false);
    expect(pageDocumentV1DraftSchema.safeParse(moved.document).success).toBe(
      true,
    );
  });

  it("keeps saved order and moves a child out to just after its section", () => {
    let doc = docWithBlocks([ID_1, ID_2]);
    const withSection = addSection(doc, "Work", { id: SECTION_ID });
    if (!withSection.ok) throw new Error("expected ok");
    doc = withSection.document;
    const movedIn = moveBlockIntoSection(doc, ID_1, SECTION_ID);
    if (!movedIn.ok) throw new Error("expected ok");
    doc = movedIn.document;
    const movedIn2 = moveBlockIntoSection(doc, ID_2, SECTION_ID);
    if (!movedIn2.ok) throw new Error("expected ok");
    doc = movedIn2.document;

    const out = moveSectionChildOut(doc, ID_1);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.document.blocks?.map((item) => item.id)).toEqual([
      SECTION_ID,
      ID_1,
    ]);
    const section = out.document.blocks?.[0];
    expect(section?.type === "section" && section.blocks?.[0]?.id).toBe(ID_2);
  });

  it("moves sections up and down among top-level items", () => {
    let doc = docWithBlocks([]);
    const first = addSection(doc, "First", { id: SECTION_ID });
    if (!first.ok) throw new Error("expected ok");
    doc = first.document;
    const second = addSection(doc, "Second", { id: SECTION_ID_2 });
    if (!second.ok) throw new Error("expected ok");
    doc = second.document;

    const moved = moveSection(doc, SECTION_ID_2, "up");
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(moved.document.blocks?.map((item) => item.id)).toEqual([
      SECTION_ID_2,
      SECTION_ID,
    ]);
    const boundary = moveSection(moved.document, SECTION_ID_2, "up");
    expect(boundary.ok).toBe(false);
  });

  it("deletes a section keeping its blocks or destroying them", () => {
    let doc = docWithBlocks([ID_1, ID_2]);
    const withSection = addSection(doc, "Work", { id: SECTION_ID });
    if (!withSection.ok) throw new Error("expected ok");
    doc = withSection.document;
    const movedIn = moveBlockIntoSection(doc, ID_2, SECTION_ID);
    if (!movedIn.ok) throw new Error("expected ok");
    doc = movedIn.document;

    const kept = deleteSection(doc, SECTION_ID, "keep-blocks");
    expect(kept.ok).toBe(true);
    if (!kept.ok) return;
    expect(kept.document.blocks?.map((item) => item.id)).toEqual([ID_1, ID_2]);

    const destroyed = deleteSection(doc, SECTION_ID, "delete-with-blocks");
    expect(destroyed.ok).toBe(true);
    if (!destroyed.ok) return;
    expect(destroyed.document.blocks?.map((item) => item.id)).toEqual([ID_1]);
  });

  it("opts a section into navigation with a bounded label and can clear it", () => {
    const withSection = addSection(docWithBlocks([]), "Work", {
      id: SECTION_ID,
    });
    if (!withSection.ok) throw new Error("expected ok");
    const optedIn = setSectionNavigation(withSection.document, SECTION_ID, {
      label: "Selected work",
    });
    expect(optedIn.ok).toBe(true);
    if (!optedIn.ok) return;
    const section = optedIn.document.blocks?.[0];
    expect(section?.type === "section" && section.navigation?.label).toBe(
      "Selected work",
    );

    const overLimit = "y".repeat(sectionNavLabelMaxChars + 1);
    const refused = setSectionNavigation(withSection.document, SECTION_ID, {
      label: overLimit,
    });
    expect(refused.ok).toBe(false);

    const cleared = setSectionNavigation(
      optedIn.document,
      SECTION_ID,
      undefined,
    );
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;
    const after = cleared.document.blocks?.[0];
    expect(after?.type === "section" && after.navigation).toBeUndefined();
  });

  it("shares the pin budget across sections and ungrouped blocks", () => {
    let doc = docWithBlocks([ID_1, ID_2]);
    const withSection = addSection(doc, "Work", { id: SECTION_ID });
    if (!withSection.ok) throw new Error("expected ok");
    doc = withSection.document;
    for (const [blockId] of [[ID_1] as const, [ID_2] as const]) {
      const pinnedBlock = updateBlockVisibility(doc, blockId, {
        pinned: true,
      });
      if (!pinnedBlock.ok) throw new Error("expected ok");
      doc = pinnedBlock.document;
    }
    const pinnedSection = updateSectionVisibility(doc, SECTION_ID, {
      pinned: true,
    });
    if (!pinnedSection.ok) throw new Error("expected ok");
    expect(countPinnedItems(pinnedSection.document)).toBe(limits.pinnedBlocks);

    const second = addSection(pinnedSection.document, "Second", {
      id: SECTION_ID_2,
    });
    if (!second.ok) throw new Error("expected ok");
    const refused = updateSectionVisibility(second.document, SECTION_ID_2, {
      pinned: true,
    });
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.reason).toBe("pin-limit");
  });
});

describe("section layout commands (T08.04)", () => {
  const SECTION_ID = "01951000-0000-7000-8000-0000000000e1";

  function sectionWithChildren(
    children: ReturnType<typeof createBlockDraft>[],
  ) {
    const base = addSection(
      {
        schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
        blocks: [],
      },
      "Work",
      { id: SECTION_ID },
    );
    if (!base.ok) throw new Error("expected ok");
    const section = base.document.blocks?.[0];
    if (section === undefined || section.type !== "section") {
      throw new Error("expected the added section");
    }
    return {
      ...base.document,
      blocks: [{ ...section, blocks: children }],
    };
  }

  it("sets a section layout to a compatible kind and clears the slot", () => {
    const doc = sectionWithChildren([linkDraft(ID_1)]);
    const set = setSectionLayout(doc, SECTION_ID, "grid", {
      columns: sectionColumnCounts.grid.default,
    });
    expect(set.ok).toBe(true);
    if (!set.ok) return;
    const section = set.document.blocks?.[0];
    expect(section?.type === "section" && section.layout).toBe("grid");
    expect(section?.type === "section" && section.columns).toBe(
      sectionColumnCounts.grid.default,
    );
    expect(pageDocumentV1DraftSchema.safeParse(set.document).success).toBe(
      true,
    );

    const cleared = setSectionLayout(set.document, SECTION_ID, undefined);
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;
    const after = cleared.document.blocks?.[0];
    expect(after?.type === "section" && after.layout).toBeUndefined();
    expect(after?.type === "section" && after.columns).toBeUndefined();
  });

  it("refuses an incompatible layout switch without losing the children", () => {
    const doc = sectionWithChildren([createBlockDraft("header", ID_2)]);
    const refused = setSectionLayout(doc, SECTION_ID, "grid");
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.reason).toBe("incompatible-children");
    // Refusal, not deletion: the document is unchanged.
    expect(refused.document).toStrictEqual(doc);
  });

  it("refuses moving an incompatible block into a non-list section", () => {
    const doc = sectionWithChildren([linkDraft(ID_1)]);
    const withHeader = addBlock(doc, "header", { id: ID_2 });
    if (!withHeader.ok) throw new Error("expected ok");
    const setLayout = setSectionLayout(withHeader.document, SECTION_ID, "grid");
    if (!setLayout.ok) throw new Error("expected ok");
    const refused = moveBlockIntoSection(setLayout.document, ID_2, SECTION_ID);
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.reason).toBe("incompatible-child");
  });

  it("keeps the banner's single-child rule on layout switches", () => {
    const doc = sectionWithChildren([linkDraft(ID_1), linkDraft(ID_2)]);
    const refused = setSectionLayout(doc, SECTION_ID, "banner");
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.reason).toBe("incompatible-children");
  });

  it("bounds the column count to the config bounds", () => {
    const doc = sectionWithChildren([linkDraft(ID_1)]);
    const tooFew = setSectionLayout(doc, SECTION_ID, "grid", {
      columns: sectionColumnCounts.grid.default - 1,
    });
    expect(tooFew.ok).toBe(false);
    const tooMany = setSectionLayout(doc, SECTION_ID, "grid", {
      columns: sectionColumnCounts.grid.max + 1,
    });
    expect(tooMany.ok).toBe(false);
  });
});

/** A minimal link draft for section-children fixtures (T08.04 tests). */
function linkDraft(id: string) {
  return createBlockDraft("link", id);
}
