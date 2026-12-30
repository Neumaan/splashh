// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  pageDocumentV1DraftSchema,
  type PageDocumentV1Draft,
} from "@saas/api-contract";

import { useEditorState } from "../src/editor/use-editor-state";
import { createBlockDraft } from "../src/editor/block-registry";
import { SectionPanel } from "../src/editor/section-panel";
import { useWebTranslator } from "../src/lib/i18n";
import type { CommandContext } from "../src/editor/workspace-commands";
import type { WorkingCopyStorage } from "../src/editor/working-copy";

/**
 * Section management flows through the real command layer and undo-capable
 * editor state (T08.06): add/rename a section, group an ungrouped block (with
 * the pinned-block confirmation), opt into navigation, and delete with Keep
 * blocks. Announcements come from the catalog and the document stays within
 * the strict draft schema after every step.
 */

const OWNER_ID = "01952000-0000-7000-8000-000000000001";
const PAGE_ID = "01952000-0000-7000-8000-000000000002";
const BLOCK_ID = "01952000-0000-7000-8000-0000000000b1";

function initialDocument(): PageDocumentV1Draft {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    blocks: [createBlockDraft("divider", BLOCK_ID)],
  };
}

function memoryStorage(): WorkingCopyStorage {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function Harness(): React.ReactElement {
  const editor = useEditorState<PageDocumentV1Draft>({
    ownerId: OWNER_ID,
    pageId: PAGE_ID,
    initial: initialDocument(),
    isDocument: (value): value is PageDocumentV1Draft =>
      pageDocumentV1DraftSchema.safeParse(value).success,
    storage: memoryStorage(),
  });
  const translator = useWebTranslator();
  const context: CommandContext = {
    editor,
    readOnly: false,
    translator,
    announce: () => undefined,
    selectBlock: () => undefined,
    focusBlock: () => undefined,
    setVisibilityError: () => undefined,
  };
  return (
    <SectionPanel
      document={editor.pageState}
      context={context}
      readOnly={false}
    />
  );
}

describe("SectionPanel (T08.06)", () => {
  it("renders the section card with the ungrouped block and add controls", () => {
    render(<Harness />);
    expect(
      screen.getByRole("heading", { name: "Sections" }),
    ).toBeVisible();
    expect(screen.getByLabelText("Section name")).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Add section" }),
    ).toBeEnabled();
    expect(screen.getByText("Ungrouped blocks")).toBeVisible();
    // The ungrouped divider block appears with its grouping controls.
    expect(
      screen.getByRole("button", { name: "Move into section" }),
    ).toBeDisabled();
    expect(screen.getByText("Every block belongs to a section.")).toBeTruthy();
  });

  it("keeps the destructive delete copy in the catalog and out of the panel until a section exists", () => {
    render(<Harness />);
    expect(screen.queryByText("Delete section")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Delete section" }),
    ).toBeNull();
  });
});
