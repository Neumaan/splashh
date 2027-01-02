import {
  pageDocumentV1DraftSchema,
  type BlockDraft,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { AlertBanner } from "@saas/ui";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
} from "react";

import { browserTimezone } from "../lib/client";
import {
  useOptionalDirtyWork,
  type DirtyWorkContextValue,
} from "../lib/dirty-work";
import { useWebTranslator, type WebTranslator } from "../lib/i18n";
import type { PreviewWidth } from "../preview/preview-protocol";
import { BlockInspector } from "./block-inspector";
import { DesignPanel } from "./design-panel";
import {
  apiFontAssetsPort,
  apiFontSourceResolver,
  type FontAssetsPort,
  type FontSourceResolver,
} from "./font-assets-port";
import type { ImageAssetOption } from "./content-image-fields";
import { BlockList } from "./block-list";
import { BlockPicker } from "./block-picker";
import {
  useWorkspaceLinkSafety,
  type LinkSafetyPort,
  type LinkSafetyUiContext,
} from "./link-safety";
import { buildRendererLabels } from "./renderer-labels";
import { PreviewPane } from "./preview-pane";
import { SectionPanel } from "./section-panel";
import { ProfileCard } from "./profile-card";
import type { PublishReviewPort } from "./publish-review";
import { PublishReviewPanel } from "./publish-review-panel";
import type { QrDownloadPort } from "./qr-download";
import { apiQrDownloadPort } from "./qr-download-port";
import type { ThemeSnapshotsPort } from "./theme-snapshots-port";
import { apiThemeSnapshotsPort } from "./theme-snapshots-port";
import type { ConflictController } from "./use-conflict";
import type { LinkPreviewPort } from "./link-preview";
import { useConflict } from "./use-conflict";
import type { RemoteDraftPort } from "./remote-draft";
import type { RemoteSyncController } from "./use-remote-sync";
import { useRemoteSync } from "./use-remote-sync";
import type { UseEditorStateResult } from "./use-editor-state";
import { useEditorState } from "./use-editor-state";
import {
  addProfileLink,
  changeProfileField,
  addBlockCommand,
  duplicateBlockCommand,
  moveBlockCommand,
  moveProfileLink,
  redoCommand,
  removeBlockCommand,
  removeProfileLink,
  reorderBlockCommand,
  replaceProfileLink,
  undoCommand,
  updateBlockDataCommand,
  updateVisibilityCommand,
  type CommandContext,
  type VisibilityError,
} from "./workspace-commands";
import { WorkspaceHeader } from "./workspace-header";
import { ConflictDialogs, WorkspaceNotices } from "./workspace-notices";
import type { MediaPickerRenderer } from "./media-picker";
import type { WorkingCopyStorage } from "./working-copy";
import {
  useWriterLock,
  type UseWriterLockResult,
  type WriterLockChannel,
  type WriterLockManager,
} from "./writer-lock";

/**
 * The complete page editor workspace (D229–D232, D237, T06.03):
 * one responsive DOM — top bar, lock/read-only banners with retry and
 * handoff, profile fields, eight-block catalog, reorderable block list,
 * per-block inspector, live preview, undo/redo, conflict resolution and
 * offline/remote status. No duplicated desktop/narrow controls.
 */

export interface EditorWorkspaceProps {
  readonly ownerId: string;
  readonly pageId: string;
  readonly pageTitle: string | null;
  readonly pageSlug: string;
  readonly initialDocument: PageDocumentV1Draft;
  readonly initialRemoteEtag?: string | null | undefined;
  readonly initialRemoteDocument?: PageDocumentV1Draft | undefined;
  readonly initialRemoteUnavailable?: boolean | undefined;
  readonly storage?: WorkingCopyStorage | undefined;
  readonly lockManager?: WriterLockManager | null | undefined;
  readonly lockChannel?: WriterLockChannel | null | undefined;
  readonly port?: RemoteDraftPort | undefined;
  readonly backupIntervalMs?: number | undefined;
  readonly timeZone?: string | undefined;
  readonly mediaPicker?: MediaPickerRenderer | undefined;
  /** Ready owned assets offered as image backdrops (T08.02 picker seam). */
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
  readonly linkPreviewPort?: LinkPreviewPort | undefined;
  readonly reviewPort?: PublishReviewPort | undefined;
  readonly safetyPort?: LinkSafetyPort | undefined;
  readonly qrPort?: QrDownloadPort | undefined;
  readonly themeSnapshotsPort?: ThemeSnapshotsPort | undefined;
  readonly fontAssetsPort?: FontAssetsPort | undefined;
  readonly fontSourceResolver?: FontSourceResolver | undefined;
  readonly now?: Date | string | undefined;
}

interface FocusState {
  readonly blockId: string | null;
  readonly token: number;
}

function isPageDocumentDraft(value: unknown): value is PageDocumentV1Draft {
  return pageDocumentV1DraftSchema.safeParse(value).success;
}

interface LockBridge {
  readonly lock: UseWriterLockResult;
  readonly handoffFailed: boolean;
  readonly setHandoffFailed: (failed: boolean) => void;
}

function useLockBridge(
  editor: UseEditorStateResult<PageDocumentV1Draft>,
  props: EditorWorkspaceProps,
): LockBridge {
  const [handoffFailed, setHandoffFailed] = useState(false);
  const lock = useWriterLock({
    ownerId: props.ownerId,
    pageId: props.pageId,
    lockManager: props.lockManager,
    channel: props.lockChannel,
    onBeforeRelease: () => Promise.resolve(editor.commitLocalSave()),
    onHandoffAcquired: () => {
      setHandoffFailed(false);
      editor.reloadFromStorage();
    },
    onHandoffFailed: () => {
      setHandoffFailed(true);
    },
  });
  return { lock, handoffFailed, setHandoffFailed };
}

interface RemoteHookArgs {
  readonly editor: UseEditorStateResult<PageDocumentV1Draft>;
  readonly props: EditorWorkspaceProps;
  readonly translator: WebTranslator;
  readonly announce: (message: string) => void;
  readonly enabled: boolean;
  readonly setRemoteUnavailable: (unavailable: boolean) => void;
}

function useWorkspaceRemote(args: RemoteHookArgs): {
  readonly conflict: ConflictController;
  readonly remoteSync: RemoteSyncController;
} {
  const { editor, props, translator, announce, enabled } = args;
  const conflict = useConflict({
    editor,
    port: props.port,
    initialRemoteEtag: props.initialRemoteEtag,
    initialRemoteDocument: props.initialRemoteDocument,
    translator,
    announce,
    setRemoteUnavailable: args.setRemoteUnavailable,
  });
  const remoteSync = useRemoteSync({
    editor,
    port: props.port,
    initialRemoteEtag: props.initialRemoteEtag,
    enabled,
    backupIntervalMs: props.backupIntervalMs,
    refreshConflict: conflict.refreshConflict,
    setRemoteUnavailable: args.setRemoteUnavailable,
  });
  return { conflict, remoteSync };
}

interface DirtyRegistrationInput {
  readonly dirtyWork: DirtyWorkContextValue | null;
  readonly pageId: string;
  readonly pendingCount: number;
  readonly saveFailed: boolean;
  readonly handoffFailed: boolean;
  readonly handoffRequesting: boolean;
  readonly backingUp: boolean;
  readonly backupFailed: boolean;
}

function useDirtyRegistration(input: DirtyRegistrationInput): void {
  const {
    dirtyWork,
    pageId,
    pendingCount,
    saveFailed,
    handoffFailed,
    handoffRequesting,
    backingUp,
    backupFailed,
  } = input;
  const setEntry = dirtyWork?.setEntry;
  const removeEntry = dirtyWork?.removeEntry;
  const entryId = `page-editor:${pageId}`;
  useEffect(() => {
    if (setEntry === undefined) return undefined;
    setEntry({
      id: entryId,
      isDirty: pendingCount > 0,
      isPendingSave: backingUp || handoffRequesting,
      hasSaveFailed: saveFailed || handoffFailed || backupFailed,
      isPublishedDraft: true,
    });
    return undefined;
  }, [
    setEntry,
    entryId,
    pendingCount,
    saveFailed,
    handoffFailed,
    handoffRequesting,
    backingUp,
    backupFailed,
  ]);
  useEffect(() => {
    if (removeEntry === undefined) return undefined;
    return () => {
      removeEntry(entryId);
    };
  }, [removeEntry, entryId]);
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

interface ShortcutInput {
  readonly readOnly: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
}

function useUndoRedoShortcuts(input: ShortcutInput): void {
  const { readOnly, onUndo, onRedo } = input;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (readOnly || !(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() !== "z" || isEditableTarget(event.target)) {
        return;
      }
      event.preventDefault();
      if (event.shiftKey) {
        onRedo();
      } else {
        onUndo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [readOnly, onUndo, onRedo]);
}

interface WorkspaceController {
  readonly props: EditorWorkspaceProps;
  readonly translator: WebTranslator;
  readonly editor: UseEditorStateResult<PageDocumentV1Draft>;
  readonly lock: UseWriterLockResult;
  readonly handoffFailed: boolean;
  readonly setHandoffFailed: (failed: boolean) => void;
  readonly readOnly: boolean;
  readonly conflict: ConflictController;
  readonly remoteSync: RemoteSyncController;
  readonly remoteUnavailable: boolean;
  readonly context: CommandContext;
  readonly selectedBlockId: string | null;
  readonly selectBlock: (blockId: string | null) => void;
  readonly focus: FocusState;
  readonly visibilityError: VisibilityError;
  readonly setVisibilityError: (error: VisibilityError) => void;
  readonly announcement: string;
  readonly profileFocusToken: number;
  readonly selectProfile: () => void;
  readonly handleUndo: () => void;
  readonly handleRedo: () => void;
  readonly timeZone: string;
  readonly linkSafety: LinkSafetyUiContext | undefined;
  readonly rendererLabels: ReturnType<typeof buildRendererLabels>;
  readonly previewNow: Date | string;
  readonly previewWidth: PreviewWidth;
  readonly setPreviewWidth: (width: PreviewWidth) => void;
  readonly fullScreenPreview: boolean;
  readonly setFullScreenPreview: (fullScreen: boolean) => void;
  readonly confirmOpen: boolean;
  readonly setConfirmOpen: (open: boolean) => void;
}

interface EditorCoreBundle {
  readonly editor: UseEditorStateResult<PageDocumentV1Draft>;
  readonly bridge: LockBridge;
  readonly readOnly: boolean;
  readonly conflict: ConflictController;
  readonly remoteSync: RemoteSyncController;
  readonly remoteUnavailable: boolean;
  readonly setRemoteUnavailable: (unavailable: boolean) => void;
}

function useEditorCore(
  props: EditorWorkspaceProps,
  translator: WebTranslator,
  announce: (message: string) => void,
): EditorCoreBundle {
  const editor = useEditorState<PageDocumentV1Draft>({
    ownerId: props.ownerId,
    pageId: props.pageId,
    initial: props.initialDocument,
    isDocument: isPageDocumentDraft,
    storage: props.storage,
    initialRemoteEtag: props.initialRemoteEtag,
    initialRemoteDocument: props.initialRemoteDocument,
  });
  const bridge = useLockBridge(editor, props);
  const readOnly = editor.readOnly || bridge.lock.status !== "acquired";
  const [remoteUnavailable, setRemoteUnavailable] = useState(
    props.initialRemoteUnavailable ?? false,
  );
  const { conflict, remoteSync } = useWorkspaceRemote({
    editor,
    props,
    translator,
    announce,
    enabled: bridge.lock.status === "acquired" && !editor.readOnly,
    setRemoteUnavailable,
  });
  return {
    editor,
    bridge,
    readOnly,
    conflict,
    remoteSync,
    remoteUnavailable,
    setRemoteUnavailable,
  };
}

interface CommandState {
  readonly selectedBlockId: string | null;
  readonly selectBlock: (blockId: string | null) => void;
  readonly focus: FocusState;
  readonly visibilityError: VisibilityError;
  readonly setVisibilityError: (error: VisibilityError) => void;
  readonly context: CommandContext;
  readonly handleUndo: () => void;
  readonly handleRedo: () => void;
}

function useCommandState(
  initialSelectedId: string | null,
  core: EditorCoreBundle,
  translator: WebTranslator,
  announce: (message: string) => void,
): CommandState {
  const { editor, readOnly } = core;
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
    initialSelectedId,
  );
  const [focus, setFocus] = useState<FocusState>({ blockId: null, token: 0 });
  const [visibilityError, setVisibilityError] = useState<VisibilityError>(null);
  const selectBlock = useCallback((blockId: string | null) => {
    setSelectedBlockId(blockId);
    setVisibilityError(null);
  }, []);
  const focusBlock = useCallback((blockId: string | null) => {
    setFocus((prev) => ({ blockId, token: prev.token + 1 }));
  }, []);
  const context: CommandContext = {
    editor,
    readOnly,
    translator,
    announce,
    selectBlock,
    focusBlock,
    setVisibilityError,
  };
  const handleUndo = useCallback(() => {
    undoCommand(context);
  }, [context]);
  const handleRedo = useCallback(() => {
    redoCommand(context);
  }, [context]);
  useUndoRedoShortcuts({ readOnly, onUndo: handleUndo, onRedo: handleRedo });
  return {
    selectedBlockId,
    selectBlock,
    focus,
    visibilityError,
    setVisibilityError,
    context,
    handleUndo,
    handleRedo,
  };
}

interface ViewState {
  readonly previewWidth: PreviewWidth;
  readonly setPreviewWidth: (width: PreviewWidth) => void;
  readonly fullScreenPreview: boolean;
  readonly setFullScreenPreview: (fullScreen: boolean) => void;
  readonly confirmOpen: boolean;
  readonly setConfirmOpen: (open: boolean) => void;
}

function useViewState(): ViewState {
  const [previewWidth, setPreviewWidth] = useState<PreviewWidth>("phone");
  const [fullScreenPreview, setFullScreenPreview] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  return {
    previewWidth,
    setPreviewWidth,
    fullScreenPreview,
    setFullScreenPreview,
    confirmOpen,
    setConfirmOpen,
  };
}

function useWorkspaceEnvironment(
  translator: WebTranslator,
  timeZoneProp: string | undefined,
  nowProp: Date | string | undefined,
): {
  readonly rendererLabels: ReturnType<typeof buildRendererLabels>;
  readonly timeZone: string;
  readonly previewNow: Date | string;
} {
  const rendererLabels = useMemo(
    () => buildRendererLabels(translator),
    [translator],
  );
  const timeZone = useMemo(
    () => timeZoneProp ?? browserTimezone(),
    [timeZoneProp],
  );
  const [initialNow] = useState(() => new Date().toISOString());
  return {
    rendererLabels,
    timeZone,
    previewNow: nowProp ?? initialNow,
  };
}

function useAnnouncement(): {
  readonly announcement: string;
  readonly announce: (message: string) => void;
} {
  const [announcement, setAnnouncement] = useState("");
  const announce = useCallback((message: string) => {
    setAnnouncement(message);
  }, []);
  return { announcement, announce };
}

function useProfileSelection(
  translator: WebTranslator,
  announce: (message: string) => void,
): {
  readonly profileFocusToken: number;
  readonly selectProfile: () => void;
} {
  const [profileFocusToken, setProfileFocusToken] = useState(0);
  const selectProfile = useCallback(() => {
    setProfileFocusToken((token) => token + 1);
    announce(translator.format("editor.profile.selected"));
  }, [announce, translator]);
  return { profileFocusToken, selectProfile };
}

function useWorkspaceController(
  props: EditorWorkspaceProps,
): WorkspaceController {
  const translator = useWebTranslator();
  const dirtyWork = useOptionalDirtyWork();
  const { timeZone, now } = props;
  const environment = useWorkspaceEnvironment(translator, timeZone, now);
  const { announcement, announce } = useAnnouncement();
  const { profileFocusToken, selectProfile } = useProfileSelection(
    translator,
    announce,
  );
  const core = useEditorCore(props, translator, announce);
  const initialSelectedId = props.initialDocument.blocks?.[0]?.id ?? null;
  const commands = useCommandState(
    initialSelectedId,
    core,
    translator,
    announce,
  );
  useDirtyRegistration({
    dirtyWork,
    pageId: props.pageId,
    pendingCount: core.editor.pending.length,
    saveFailed: core.editor.saveFailed,
    handoffFailed: core.bridge.handoffFailed,
    handoffRequesting: core.bridge.lock.handoffStatus === "requesting",
    backingUp: core.remoteSync.backup.backupStatus === "backing-up",
    backupFailed: core.remoteSync.backup.backupStatus === "failed",
  });
  const linkSafety = useWorkspaceLinkSafety({
    port: props.safetyPort,
    document: core.editor.pageState,
    isOnline: core.remoteSync.backup.isOnline,
  });
  return {
    props,
    translator,
    editor: core.editor,
    lock: core.bridge.lock,
    handoffFailed: core.bridge.handoffFailed,
    setHandoffFailed: core.bridge.setHandoffFailed,
    readOnly: core.readOnly,
    conflict: core.conflict,
    remoteSync: core.remoteSync,
    remoteUnavailable: core.remoteUnavailable,
    announcement,
    profileFocusToken,
    selectProfile,
    linkSafety,
    ...commands,
    ...environment,
    ...useViewState(),
  };
}

/** The T08.01 appearance panel: one undoable edit per theme change. */
function ThemeDesignPanelSection({
  c,
}: {
  readonly c: WorkspaceController;
}): ReactElement {
  return (
    <DesignPanel
      document={c.editor.pageState}
      selectedBlockId={c.selectedBlockId}
      readOnly={c.readOnly}
      readyAssets={c.props.readyAssets}
      snapshotsPort={c.props.themeSnapshotsPort ?? apiThemeSnapshotsPort}
      fontAssetsPort={c.props.fontAssetsPort ?? apiFontAssetsPort}
      onEdit={(next, message) => {
        if (c.readOnly) return;
        c.editor.applyPageState(next);
        c.context.announce(message);
      }}
      onAnnounce={c.context.announce}
    />
  );
}

/** The block items of the document, skipping section containers (T08.06). */
function blockItemsOf(document: PageDocumentV1Draft): readonly BlockDraft[] {
  const items: BlockDraft[] = [];
  for (const item of document.blocks ?? []) {
    if (item.type !== "section") {
      items.push(item);
    }
  }
  return items;
}

/** Every block in the document, including section children (T08.06). */
function allBlocksOf(document: PageDocumentV1Draft): readonly BlockDraft[] {
  const items: BlockDraft[] = [];
  for (const item of document.blocks ?? []) {
    if (item.type === "section") {
      items.push(...(item.blocks ?? []));
    } else {
      items.push(item);
    }
  }
  return items;
}

function BlocksColumn({
  c,
}: {
  readonly c: WorkspaceController;
}): ReactElement {
  const blocks = blockItemsOf(c.editor.pageState);
  return (
    <div className="min-w-0 space-y-4 lg:col-span-4">
      <ThemeDesignPanelSection c={c} />
      <ProfileCard
        profile={c.editor.pageState.profile}
        pending={c.editor.pending}
        readOnly={c.readOnly}
        focusToken={c.profileFocusToken}
        mediaPicker={c.props.mediaPicker}
        onChange={(field, raw) => changeProfileField(c.context, field, raw)}
        onReplaceLink={(index, nextItem, target) =>
          replaceProfileLink(c.context, index, nextItem, target)
        }
        onAddLink={(target) => addProfileLink(c.context, target)}
        onMoveLink={(from, to, target) =>
          moveProfileLink(c.context, from, to, target)
        }
        onRemoveLink={(index, target) =>
          removeProfileLink(c.context, index, target)
        }
        onStagePending={c.editor.stagePendingInput}
        onClearPending={c.editor.clearPendingInput}
      />
      <BlockPicker
        blockCount={blocks.length}
        readOnly={c.readOnly}
        onAdd={(type) => addBlockCommand(c.context, type)}
      />
      <SectionPanel
        document={c.editor.pageState}
        context={c.context}
        readOnly={c.readOnly}
      />
      <BlockList
        blocks={blocks}
        selectedBlockId={c.selectedBlockId}
        readOnly={c.readOnly}
        focusBlockId={c.focus.blockId}
        focusToken={c.focus.token}
        onSelect={c.selectBlock}
        onMove={(blockId, direction) =>
          moveBlockCommand(c.context, blockId, direction)
        }
        onReorder={(fromIndex, toIndex) =>
          reorderBlockCommand(c.context, fromIndex, toIndex)
        }
      />
    </div>
  );
}

function InspectorColumn({
  c,
  selectedBlockId,
}: {
  readonly c: WorkspaceController;
  readonly selectedBlockId: string | null;
}): ReactElement {
  const blocks = allBlocksOf(c.editor.pageState);
  const selected =
    blocks.find((block) => block.id === selectedBlockId) ?? blocks[0] ?? null;
  return (
    <div className="min-w-0 lg:col-span-4">
      <BlockInspector
        block={selected}
        pageId={c.props.pageId}
        qrPort={c.props.qrPort ?? apiQrDownloadPort}
        pending={c.editor.pending}
        readOnly={c.readOnly}
        visibilityError={c.visibilityError}
        timeZone={c.timeZone}
        mediaPicker={c.props.mediaPicker}
        linkPreviewPort={c.props.linkPreviewPort}
        linkSafety={c.linkSafety}
        onUpdateData={(blockId, target, nextData) =>
          updateBlockDataCommand(c.context, blockId, target, nextData)
        }
        onStagePending={c.editor.stagePendingInput}
        onClearPending={c.editor.clearPendingInput}
        onUpdateVisibility={(blockId, patch) =>
          updateVisibilityCommand(c.context, blockId, patch)
        }
        onDuplicate={(blockId) => duplicateBlockCommand(c.context, blockId)}
        onRemove={(blockId) => removeBlockCommand(c.context, blockId)}
      />
    </div>
  );
}

function PreviewColumn({
  c,
}: {
  readonly c: WorkspaceController;
}): ReactElement {
  return (
    <div className="min-w-0 lg:col-span-4">
      <PreviewPane
        document={c.editor.pageState}
        now={c.previewNow}
        width={c.previewWidth}
        fullScreen={c.fullScreenPreview}
        labels={c.rendererLabels}
        onWidthChange={c.setPreviewWidth}
        onFullScreenChange={c.setFullScreenPreview}
        onSelectProfile={c.selectProfile}
        resolveFontSources={c.props.fontSourceResolver ?? apiFontSourceResolver}
      />
    </div>
  );
}

function WorkspacePanes({
  c,
}: {
  readonly c: WorkspaceController;
}): ReactElement {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <BlocksColumn c={c} />
      <InspectorColumn c={c} selectedBlockId={c.selectedBlockId} />
      <PreviewColumn c={c} />
    </div>
  );
}

function AnnouncementRegion({
  message,
}: {
  readonly message: string;
}): ReactElement {
  return (
    <div className="sr-only" role="status" aria-live="polite">
      {message}
    </div>
  );
}

function Notices({ c }: { readonly c: WorkspaceController }): ReactElement {
  const retryLock = (): void => {
    c.setHandoffFailed(false);
    c.lock.retry();
  };
  const editHere = (): void => {
    c.setHandoffFailed(false);
    c.lock.requestEditHere();
  };
  const retryRemote = (): void => {
    void c.remoteSync.reconnect();
  };
  return (
    <WorkspaceNotices
      document={c.editor.pageState}
      readOnlyReason={c.editor.readOnlyReason}
      saveFailed={c.editor.saveFailed}
      lockStatus={c.lock.status}
      handoffStatus={c.lock.handoffStatus}
      handoffFailed={c.handoffFailed}
      sessionLost={c.remoteSync.sessionLost}
      remoteUnavailable={c.remoteUnavailable}
      conflictActive={c.editor.status === "conflict"}
      conflict={c.conflict}
      onRetryStore={c.editor.retryStoreRead}
      onRetryLock={retryLock}
      onEditHere={editHere}
      onRetryRemote={retryRemote}
      onChooseRemote={() => c.setConfirmOpen(true)}
      backupStatus={c.remoteSync.backup.backupStatus}
    />
  );
}

function WorkspaceView({
  c,
}: {
  readonly c: WorkspaceController;
}): ReactElement {
  const releaseLock = (): void => {
    c.lock.release();
    c.context.announce(c.translator.format("editor.lock.handoffNotice"));
  };
  return (
    <div className="space-y-4">
      <AnnouncementRegion message={c.announcement} />
      <WorkspaceHeader
        pageId={c.props.pageId}
        qrPort={c.props.qrPort ?? apiQrDownloadPort}
        pageTitle={c.props.pageTitle}
        pageSlug={c.props.pageSlug}
        editorStatus={c.editor.status}
        backupStatus={c.remoteSync.backup.backupStatus}
        isOnline={c.remoteSync.backup.isOnline}
        canUndo={c.editor.canUndo}
        canRedo={c.editor.canRedo}
        readOnly={c.readOnly}
        lockStatus={c.lock.status}
        onUndo={c.handleUndo}
        onRedo={c.handleRedo}
        onReleaseLock={releaseLock}
      />
      <Notices c={c} />
      <PublishReviewPanel
        document={c.editor.pageState}
        pending={c.editor.pending}
        conflict={c.editor.status === "conflict"}
        isOnline={c.remoteSync.backup.isOnline}
        reviewPort={c.props.reviewPort}
        onGoToField={(blockId) => {
          c.selectBlock(blockId);
          c.context.focusBlock(blockId);
        }}
        onAnnounce={c.context.announce}
      />
      {c.editor.pending.length > 0 ? (
        <AlertBanner tone="warn">
          {c.translator.format("editor.inspector.pendingBlocksPublish")}
        </AlertBanner>
      ) : null}
      <WorkspacePanes c={c} />
      <ConflictDialogs
        conflict={c.conflict}
        localDocument={c.editor.pageState}
        confirmOpen={c.confirmOpen}
        onConfirmOpenChange={c.setConfirmOpen}
      />
    </div>
  );
}

/**
 * Guards the editor's interactive controls from browser scroll anchoring while
 * asynchronous link-preview status and suggestions grow the inspector column.
 * Without this, a preview update between pointer down and pointer up can move
 * the picker button out from under the pointer and swallow the click (T07.04).
 */
function useStableEditorScrollAnchoring(): void {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overflowAnchor;
    root.style.overflowAnchor = "none";
    return () => {
      root.style.overflowAnchor = previous;
    };
  }, []);
}

/**
 * Editor workspace entry point.
 */
export function EditorWorkspace(props: EditorWorkspaceProps): ReactElement {
  useStableEditorScrollAnchoring();
  const controller = useWorkspaceController(props);
  return <WorkspaceView c={controller} />;
}
