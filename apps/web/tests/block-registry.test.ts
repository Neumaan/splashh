import {
  blockDraftSchema,
  blockDraftSchemas,
  blockPublishSchemas,
  type BlockType,
} from "@saas/api-contract";
import { describe, expect, it } from "vitest";

import {
  CORE_BLOCK_TYPES,
  createBlockDraft,
  getBlockRegistryEntry,
  isBlockPublishComplete,
  isRegisteredBlockType,
  listRegisteredBlockTypes,
  validateBlockDraft,
} from "../src/editor/block-registry";

const EXPECTED_TYPES: readonly BlockType[] = [
  "link",
  "header",
  "text",
  "divider",
  "image",
  "social-icons",
  "video",
  "music",
];

describe("block-registry (D229, T06.03, T06.09)", () => {
  it("registers the exact eight approved M1 core block types", () => {
    expect(CORE_BLOCK_TYPES).toEqual(EXPECTED_TYPES);
    expect(listRegisteredBlockTypes()).toEqual(EXPECTED_TYPES);
    for (const type of EXPECTED_TYPES) {
      const entry = getBlockRegistryEntry(type);
      expect(entry.type).toBe(type);
      expect(entry.labelKey.startsWith("editor.blocks.types.")).toBe(true);
      expect(entry.descriptionKey.startsWith("editor.blocks.types.")).toBe(
        true,
      );
      expect(typeof entry.createDefault).toBe("function");
      expect(typeof entry.render).toBe("function");
    }
  });

  it("requires schema, validation, inspector and renderer capabilities for every registration", () => {
    for (const type of EXPECTED_TYPES) {
      const entry = getBlockRegistryEntry(type);
      expect(entry.schema).toBe(blockDraftSchemas[type]);
      expect(entry.validation).toBe(blockPublishSchemas[type]);
      expect(["fields", "note", "custom"]).toContain(entry.inspector.kind);
      expect(Array.isArray(entry.inspector.fields)).toBe(true);
      if (entry.inspector.kind === "note") {
        expect(entry.inspector.noteKey).toBeTypeOf("string");
      }
      if (entry.inspector.kind === "custom") {
        expect(typeof entry.inspector.component).toBe("function");
      }
      expect(typeof entry.render).toBe("function");
    }
  });

  it("rejects unsupported growth types during draft validation", () => {
    for (const type of [
      "contact",
      "newsletter",
      "quiz",
      "booking",
      "product",
    ]) {
      expect(
        validateBlockDraft({
          id: "01950000-0000-7000-8000-000000000099",
          placement: {},
          visibility: { hidden: false, pinned: false },
          type,
          data: {},
        }).success,
      ).toBe(false);
    }
  });

  it("excludes unimplemented, M3 contact, and growth block types", () => {
    const excluded = [
      "contact",
      "contact-form",
      "newsletter",
      "booking",
      "quiz",
      "product",
      "donation",
      "embed",
    ];
    for (const type of excluded) {
      expect(isRegisteredBlockType(type)).toBe(false);
    }
  });

  it("creates schema-valid default drafts for every registered block type", () => {
    for (const type of EXPECTED_TYPES) {
      const block = createBlockDraft(type);
      expect(block.type).toBe(type);
      expect(block.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
      expect(block.visibility.hidden).toBe(false);
      expect(block.visibility.pinned).toBe(false);
      expect(blockDraftSchema.safeParse(block).success).toBe(true);
      expect(validateBlockDraft(block).success).toBe(true);
    }
  });

  it("distinguishes publish-complete blocks from incomplete drafts", () => {
    const emptyLink = createBlockDraft("link");
    expect(isBlockPublishComplete(emptyLink)).toBe(false);

    const completeLink = {
      ...emptyLink,
      data: {
        title: "Portfolio",
        destination: "https://example.com",
      },
    };
    expect(isBlockPublishComplete(completeLink)).toBe(true);

    // Divider has no required fields, so its default is publish-complete.
    const divider = createBlockDraft("divider");
    expect(isBlockPublishComplete(divider)).toBe(true);
  });
});
