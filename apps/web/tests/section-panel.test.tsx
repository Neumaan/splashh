/// <reference types="@testing-library/jest-dom/vitest" />
// @vitest-environment jsdom
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { createBlockDraft } from "../src/editor/block-registry";
import { SectionPanel } from "../src/editor/section-panel";
import type { CommandContext } from "../src/editor/workspace-commands";
import type { UseEditorStateResult } from "../src/editor/use-editor-state";
import type { PendingInputEntry } from "../src/editor/working-copy";
import { DEFAULT_WEB_TRANSLATOR } from "../src/lib/i18n";

expect.extend(jestDomMatchers);

const BLOCK_ID = "01952000-0000-7000-8000-0000000000b1";

const document: PageDocumentV1Draft = {
  schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
  blocks: [createBlockDraft("divider", BLOCK_ID)],
};

function stubContext(): CommandContext {
  const editorResult: UseEditorStateResult<PageDocumentV1Draft> =
    makeEditorResult({
      pageState: document,
      pending: [],
      status: "confirmed-local",
    });
  const translator: CommandContext["translator"] = stubTranslator();
  return {
    editor: editorResult,
    readOnly: false,
    translator,
    announce: () => undefined,
    selectBlock: () => undefined,
    focusBlock: () => undefined,
    setVisibilityError: () => undefined,
  };
}

interface StubEditorMembers {
  readonly pageState: PageDocumentV1Draft;
  readonly status: string;
  readonly pending: readonly PendingInputEntry[];
}

/** Builds the editor-result stub the panel reads (typed through the hook's
 * result interface, matching the members this suite exercises). */
function makeEditorResult(
  stub: StubEditorMembers,
): UseEditorStateResult<PageDocumentV1Draft> {
  return {
    pageState: stub.pageState,
    pending: stub.pending,
    status: "confirmed-local",
    canUndo: false,
    canRedo: false,
    readOnly: false,
    readOnlyReason: null,
    saveFailed: false,
    isHydrated: true,
    revision: 0,
    confirmedRemoteRevision: 0,
    remoteEtag: null,
    applyPageState: () => undefined,
    applyTyping: () => undefined,
    sealTyping: () => undefined,
    stagePendingInput: () => undefined,
    clearPendingInput: () => undefined,
    undo: () => undefined,
    redo: () => undefined,
    confirmRemoteRevision: () => undefined,
    reportConflict: () => undefined,
    setReadOnly: () => undefined,
    reloadFromStorage: () => false,
    commitLocalSave: () => false,
    retryStoreRead: () => undefined,
    adoptRemote: () => undefined,
    reconcileRemote: () => "unchanged",
    resolveConflict: () => undefined,
  };
}

/** The real default web translator: the panel renders real catalog copy. */
function stubTranslator(): CommandContext["translator"] {
  return DEFAULT_WEB_TRANSLATOR;
}

describe("SectionPanel (T08.06)", () => {
  it("renders the section card, the add controls and the ungrouped block row", () => {
    render(
      <SectionPanel
        document={document}
        context={stubContext()}
        readOnly={false}
      />,
    );
    expect(screen.getByRole("heading", { name: "Sections" })).toBeVisible();
    expect(screen.getByText("Ungrouped blocks")).toBeVisible();
    expect(screen.getByRole("button", { name: "Add section" })).toBeEnabled();
  });
});
