// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — Dirty-work coordinator (`D214`, `T05.03`):
 *
 * 1. A saved unpublished draft (`isPublishedDraft: true`, `isDirty: false`) leaves
 *    without confirmation and does not attach `beforeunload`.
 * 2. Local unsaved edits (`isDirty: true`) open `DirtyLeaveDialog` on `requestNavigation`,
 *    keep edits on "Keep editing" (default safe action), and execute the callback on
 *    "Discard changes and leave".
 * 3. Pending saves (`isPendingSave: true`) and failed saves (`hasSaveFailed: true`) block
 *    navigation via `DirtyLeaveDialog` and report accurate state via `getSnapshot()`.
 * 4. `window.addEventListener("beforeunload", ...)` is attached ONLY while unresolved
 *    work exists, and removed as soon as work resolves or unmounts.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import {
  DirtyWorkProvider,
  useDirtyWork,
  useDirtyWorkEntry,
} from "../src/lib/dirty-work";
import { WebI18nProvider } from "../src/lib/i18n";
import enCatalog from "../src/messages/en.json";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function EditorHarness({
  entryId = "page-editor",
  isDirty = false,
  isPendingSave = false,
  hasSaveFailed = false,
  isPublishedDraft = false,
  onNavigate,
}: {
  readonly entryId?: string;
  readonly isDirty?: boolean;
  readonly isPendingSave?: boolean;
  readonly hasSaveFailed?: boolean;
  readonly isPublishedDraft?: boolean;
  readonly onNavigate: () => void;
}): React.ReactElement {
  useDirtyWorkEntry({
    id: entryId,
    isDirty,
    isPendingSave,
    hasSaveFailed,
    isPublishedDraft,
  });
  const { requestNavigation, getSnapshot } = useDirtyWork();
  const snap = getSnapshot();

  return (
    <div>
      <span data-testid="snapshot">{JSON.stringify(snap)}</span>
      <button type="button" onClick={() => requestNavigation(onNavigate)}>
        Leave page
      </button>
    </div>
  );
}

describe("DirtyWorkProvider and DirtyLeaveDialog", () => {
  it("allows leaving a saved unpublished draft without confirmation and without beforeunload", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    const addSpy = vi.spyOn(window, "addEventListener");

    render(
      <WebI18nProvider>
        <DirtyWorkProvider>
          <EditorHarness isPublishedDraft onNavigate={onNavigate} />
        </DirtyWorkProvider>
      </WebI18nProvider>,
    );

    const beforeUnloadAdds = addSpy.mock.calls.filter(
      ([eventName]) => eventName === "beforeunload",
    );
    expect(beforeUnloadAdds).toHaveLength(0);
    expect(screen.getByTestId("snapshot")).toHaveTextContent(
      JSON.stringify({
        hasDirty: false,
        hasPendingSave: false,
        hasFailedSave: false,
        hasUnresolvedWork: false,
      }),
    );

    await user.click(screen.getByRole("button", { name: "Leave page" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("opens DirtyLeaveDialog on unsaved edits, keeps editing by default, and proceeds on discard", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();

    render(
      <WebI18nProvider>
        <DirtyWorkProvider>
          <EditorHarness isDirty onNavigate={onNavigate} />
        </DirtyWorkProvider>
      </WebI18nProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Leave page" }));
    expect(
      screen.getByRole("alertdialog", { name: enCatalog.feedback.dirtyTitle }),
    ).toBeVisible();

    const keepEditingBtn = screen.getByRole("button", {
      name: enCatalog.feedback.keepEditing,
    });
    expect(keepEditingBtn).toHaveFocus();

    await user.click(keepEditingBtn);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onNavigate).toHaveBeenCalledTimes(0);

    await user.click(screen.getByRole("button", { name: "Leave page" }));
    await user.click(
      screen.getByRole("button", {
        name: enCatalog.feedback.discardAndLeave,
      }),
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("blocks navigation for pending saves and failed saves and reports accurate snapshot", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();

    const { rerender } = render(
      <WebI18nProvider>
        <DirtyWorkProvider>
          <EditorHarness isPendingSave onNavigate={onNavigate} />
        </DirtyWorkProvider>
      </WebI18nProvider>,
    );

    expect(screen.getByTestId("snapshot")).toHaveTextContent(
      JSON.stringify({
        hasDirty: false,
        hasPendingSave: true,
        hasFailedSave: false,
        hasUnresolvedWork: true,
      }),
    );

    await user.click(screen.getByRole("button", { name: "Leave page" }));
    expect(screen.getByRole("alertdialog")).toBeVisible();
    await user.keyboard("{Escape}");
    expect(onNavigate).toHaveBeenCalledTimes(0);

    rerender(
      <WebI18nProvider>
        <DirtyWorkProvider>
          <EditorHarness hasSaveFailed onNavigate={onNavigate} />
        </DirtyWorkProvider>
      </WebI18nProvider>,
    );

    expect(screen.getByTestId("snapshot")).toHaveTextContent(
      JSON.stringify({
        hasDirty: false,
        hasPendingSave: false,
        hasFailedSave: true,
        hasUnresolvedWork: true,
      }),
    );

    await user.click(screen.getByRole("button", { name: "Leave page" }));
    expect(screen.getByRole("alertdialog")).toBeVisible();
  });

  it("attaches beforeunload only while unresolved work exists and removes it when resolved", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const onNavigate = vi.fn();

    const { rerender, unmount } = render(
      <WebI18nProvider>
        <DirtyWorkProvider>
          <EditorHarness isDirty={false} onNavigate={onNavigate} />
        </DirtyWorkProvider>
      </WebI18nProvider>,
    );

    expect(
      addSpy.mock.calls.filter(([name]) => name === "beforeunload"),
    ).toHaveLength(0);

    rerender(
      <WebI18nProvider>
        <DirtyWorkProvider>
          <EditorHarness isDirty onNavigate={onNavigate} />
        </DirtyWorkProvider>
      </WebI18nProvider>,
    );

    expect(
      addSpy.mock.calls.filter(([name]) => name === "beforeunload"),
    ).toHaveLength(1);

    // Dispatching beforeunload calls preventDefault while dirty.
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);

    rerender(
      <WebI18nProvider>
        <DirtyWorkProvider>
          <EditorHarness isDirty={false} onNavigate={onNavigate} />
        </DirtyWorkProvider>
      </WebI18nProvider>,
    );

    expect(
      removeSpy.mock.calls.filter(([name]) => name === "beforeunload"),
    ).toHaveLength(1);

    unmount();
  });
});
