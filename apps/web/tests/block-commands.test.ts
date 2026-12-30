import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  pageDocumentV1DraftSchema,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { describe, expect, it } from "vitest";

import {
  addBlock,
  countPinnedBlocks,
  duplicateBlock,
  moveBlock,
  removeBlock,
  reorderBlock,
  updateBlockData,
  updateBlockVisibility,
  updateProfile,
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
