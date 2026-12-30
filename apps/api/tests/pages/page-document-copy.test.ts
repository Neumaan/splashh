/**
 * Behaviours under test — the duplicate document copy (D234, T06.02):
 *
 * - A v1 working draft copies with fresh block identities (new uuidv7s) while
 *   keeping every other field, including owned immutable media references.
 * - A future-version document is preserved verbatim because its block layout
 *   is unknown (D233).
 * - Unreadable sources return `undefined` so the caller falls back to the
 *   documented empty v1 document, which is the fallback's exact shape.
 */
import {
  pageDocumentV1DraftSchema,
  type DocumentItemDraft,
} from "@saas/api-contract";
import { describe, expect, it } from "vitest";

import {
  copyPageDocumentForDuplicate,
  emptyPageDocument,
  serializePageDocument,
} from "../../src/pages/page-document-copy";

const SOURCE_DRAFT = {
  schemaVersion: 1,
  profile: { displayName: "Asha Brown" },
  blocks: [
    {
      id: "01980100-0000-7000-8000-000000000001",
      placement: {},
      visibility: {},
      type: "image",
      data: {
        assetId: "01980100-0000-7000-8000-0000000000ff",
        alt: "Studio desk",
      },
    },
    {
      id: "01980100-0000-7000-8000-000000000002",
      placement: { alignment: "left" },
      visibility: { pinned: true },
      type: "divider",
      data: {},
    },
  ],
};

const UUID_FORM =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

function placementOf(
  item: DocumentItemDraft | undefined,
): unknown {
  return item !== undefined && item.type !== "section"
    ? item.placement
    : undefined;
}

function visibilityOf(
  item: DocumentItemDraft | undefined,
): unknown {
  return item !== undefined && item.type !== "section"
    ? item.visibility
    : undefined;
}

describe("copyPageDocumentForDuplicate", () => {
  it("rewrites block ids and preserves every other field", () => {
    const copy = copyPageDocumentForDuplicate(SOURCE_DRAFT);

    expect(copy).toBeDefined();
    const parsed = pageDocumentV1DraftSchema.safeParse(copy);
    expect(parsed.success).toBe(true);
    if (!parsed.success) {
      return;
    }
    const items = parsed.data.blocks ?? [];
    expect(parsed.data.profile).toStrictEqual({ displayName: "Asha Brown" });
    expect(items).toHaveLength(2);
    const image = items[0];
    const divider = items[1];
    expect(image?.id).toMatch(UUID_FORM);
    expect(image?.id).not.toBe(SOURCE_DRAFT.blocks[0]?.id);
    expect(image?.type).toBe("image");
    if (image?.type === "image") {
      // Owned immutable media references are reused verbatim (D234).
      expect(image.data.assetId).toBe(
        SOURCE_DRAFT.blocks[0]?.type === "image"
          ? SOURCE_DRAFT.blocks[0].data.assetId
          : undefined,
      );
    }
    expect(divider?.id).toMatch(UUID_FORM);
    expect(divider?.id).not.toBe(SOURCE_DRAFT.blocks[1]?.id);
    expect(placementOf(divider)).toStrictEqual({ alignment: "left" });
    expect(visibilityOf(divider)).toStrictEqual({
      hidden: false,
      pinned: true,
    });
  });

  it("keeps a copy-free draft valid without rewriting anything", () => {
    const copy = copyPageDocumentForDuplicate({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
    });
    expect(copy).toStrictEqual({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
    });
  });

  it("preserves a future-version document verbatim", () => {
    const future = {
      schemaVersion: 2,
      blocks: [{ id: "b01", kind: "marquee" }],
    };
    expect(copyPageDocumentForDuplicate(future)).toStrictEqual(future);
  });

  it("returns undefined for unreadable sources", () => {
    expect(copyPageDocumentForDuplicate("not-an-object")).toBeUndefined();
    expect(
      copyPageDocumentForDuplicate({ schemaVersion: 1, blocks: "no" }),
    ).toBeUndefined();
    expect(
      copyPageDocumentForDuplicate({ schemaVersion: 1, extra: true }),
    ).toBeUndefined();
  });
});

describe("emptyPageDocument and serialization", () => {
  it("is the documented empty strict v1 draft", () => {
    expect(emptyPageDocument()).toStrictEqual({ schemaVersion: 1 });
  });

  it("serializes through JSON into the stored backup bytes", () => {
    const bytes = serializePageDocument(emptyPageDocument());
    expect(new TextDecoder().decode(bytes)).toBe('{"schemaVersion":1}');
  });
});
