import type { PageDocumentV1Draft } from "@saas/api-contract";
import { pageDocumentV1DraftSchema } from "@saas/api-contract";
import { useCallback, useEffect, useRef, useState } from "react";

import type { WebTranslator } from "../lib/i18n";
import type { ConflictReview, RemoteDraftPort } from "./remote-draft";
import type { UseEditorStateResult } from "./use-editor-state";

/**
 * Conflict comparison and resolution (D231, T06.03): remote writes stay paused
 * while the local draft remains editable. Keeping local is a conditional write
 * against the reviewed remote revision; using remote requires explicit
 * confirmation and discards local input only after the creator confirms.
 */

export interface UseConflictOptions {
  readonly editor: UseEditorStateResult<PageDocumentV1Draft>;
  readonly port: RemoteDraftPort | undefined;
  readonly initialRemoteEtag: string | null | undefined;
  readonly initialRemoteDocument: PageDocumentV1Draft | undefined;
  readonly translator: WebTranslator;
  readonly announce: (message: string) => void;
  readonly setRemoteUnavailable: (unavailable: boolean) => void;
}

export interface ConflictController {
  readonly review: ConflictReview | null;
  readonly message: string | null;
  readonly compareOpen: boolean;
  readonly busy: boolean;
  readonly setCompareOpen: (open: boolean) => void;
  readonly refreshConflict: () => Promise<ConflictReview | null>;
  readonly keepLocal: () => Promise<void>;
  readonly useRemote: () => Promise<boolean>;
}

function useConflictReviewLoader(
  port: RemoteDraftPort | undefined,
  translator: WebTranslator,
  setRemoteUnavailable: (unavailable: boolean) => void,
) {
  const [review, setReview] = useState<ConflictReview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reviewRef = useRef(review);
  reviewRef.current = review;
  const loadingRef = useRef(false);

  const refreshConflict =
    useCallback(async (): Promise<ConflictReview | null> => {
      if (port === undefined || loadingRef.current) {
        return reviewRef.current;
      }
      loadingRef.current = true;
      try {
        const outcome = await port.load();
        if (outcome.status !== "present") {
          if (outcome.status === "unavailable") {
            setRemoteUnavailable(true);
          }
          return null;
        }
        const previous = reviewRef.current;
        const next: ConflictReview = {
          etag: outcome.etag,
          document: outcome.document,
        };
        setReview(next);
        if (previous !== null && previous.etag !== next.etag) {
          setMessage(translator.format("editor.conflictRenewed"));
        }
        return next;
      } catch {
        setRemoteUnavailable(true);
        return null;
      } finally {
        loadingRef.current = false;
      }
    }, [port, translator, setRemoteUnavailable]);

  return {
    review,
    setReview,
    message,
    setMessage,
    busy,
    setBusy,
    reviewRef,
    refreshConflict,
  };
}

async function keepLocalWrite(input: {
  readonly port: RemoteDraftPort;
  readonly editor: UseEditorStateResult<PageDocumentV1Draft>;
  readonly review: ConflictReview;
  readonly translator: WebTranslator;
  readonly announce: (message: string) => void;
  readonly refreshConflict: () => Promise<ConflictReview | null>;
  readonly setReview: (review: ConflictReview | null) => void;
  readonly setMessage: (message: string | null) => void;
  readonly setRemoteUnavailable: (unavailable: boolean) => void;
}): Promise<void> {
  const { port, editor, review, translator } = input;
  const parsed = pageDocumentV1DraftSchema.safeParse(editor.pageState);
  if (!parsed.success) {
    input.setMessage(translator.format("editor.conflictKeepFailed"));
    return;
  }
  const revision = editor.revision;
  try {
    const result = await port.save({
      document: parsed.data,
      baseEtag: review.etag,
    });
    if (result.status === "saved") {
      editor.resolveConflict(revision, result.etag);
      input.setReview(null);
      const resolved = translator.format("editor.conflictResolvedLocal");
      input.setMessage(resolved);
      input.announce(resolved);
      input.setRemoteUnavailable(false);
      return;
    }
    if (result.status === "conflict") {
      await input.refreshConflict();
      return;
    }
    input.setMessage(translator.format("editor.conflictKeepFailed"));
  } catch {
    input.setMessage(translator.format("editor.conflictKeepFailed"));
  }
}

async function performUseRemote(input: {
  readonly port: RemoteDraftPort;
  readonly editor: UseEditorStateResult<PageDocumentV1Draft>;
  readonly translator: WebTranslator;
  readonly announce: (message: string) => void;
  readonly setReview: (review: ConflictReview | null) => void;
  readonly setCompareOpen: (open: boolean) => void;
  readonly setMessage: (message: string | null) => void;
  readonly setRemoteUnavailable: (unavailable: boolean) => void;
}): Promise<boolean> {
  try {
    const outcome = await input.port.load();
    if (outcome.status === "present") {
      input.editor.adoptRemote(outcome.document, outcome.etag);
      input.setReview(null);
      input.setCompareOpen(false);
      const resolved = input.translator.format("editor.conflictResolvedRemote");
      input.setMessage(resolved);
      input.announce(resolved);
      input.setRemoteUnavailable(false);
      return true;
    }
    if (outcome.status === "unavailable") {
      input.setRemoteUnavailable(true);
    }
    return false;
  } catch {
    input.setRemoteUnavailable(true);
    return false;
  }
}

function useInitialConflictReview(input: {
  readonly status: UseEditorStateResult<PageDocumentV1Draft>["status"];
  readonly port: RemoteDraftPort | undefined;
  readonly initialRemoteEtag: string | null | undefined;
  readonly initialRemoteDocument: PageDocumentV1Draft | undefined;
  readonly review: ConflictReview | null;
  readonly refreshConflict: () => Promise<ConflictReview | null>;
  readonly setReview: (review: ConflictReview | null) => void;
}): void {
  const {
    status,
    port,
    review,
    refreshConflict,
    setReview,
    initialRemoteEtag,
    initialRemoteDocument,
  } = input;
  useEffect(() => {
    if (status !== "conflict" || review !== null) {
      return;
    }
    if (port !== undefined) {
      void refreshConflict();
      return;
    }
    if (
      typeof initialRemoteEtag === "string" &&
      initialRemoteDocument !== undefined
    ) {
      setReview({
        etag: initialRemoteEtag,
        document: initialRemoteDocument,
      });
    }
  }, [
    status,
    initialRemoteDocument,
    initialRemoteEtag,
    review,
    refreshConflict,
    setReview,
    port,
  ]);
}

function useKeepLocalAction(input: {
  readonly port: RemoteDraftPort | undefined;
  readonly editor: UseEditorStateResult<PageDocumentV1Draft>;
  readonly translator: WebTranslator;
  readonly announce: (message: string) => void;
  readonly loader: ReturnType<typeof useConflictReviewLoader>;
  readonly setRemoteUnavailable: (unavailable: boolean) => void;
}): () => Promise<void> {
  const { port, editor, translator, announce, loader, setRemoteUnavailable } =
    input;
  return useCallback(async () => {
    const review = loader.reviewRef.current;
    if (port === undefined || review === null || loader.busy) {
      return;
    }
    loader.setBusy(true);
    loader.setMessage(null);
    await keepLocalWrite({
      port,
      editor,
      review,
      translator,
      announce,
      refreshConflict: loader.refreshConflict,
      setReview: loader.setReview,
      setMessage: loader.setMessage,
      setRemoteUnavailable,
    });
    loader.setBusy(false);
  }, [port, editor, translator, announce, loader, setRemoteUnavailable]);
}

function useUseRemoteAction(input: {
  readonly port: RemoteDraftPort | undefined;
  readonly editor: UseEditorStateResult<PageDocumentV1Draft>;
  readonly translator: WebTranslator;
  readonly announce: (message: string) => void;
  readonly loader: ReturnType<typeof useConflictReviewLoader>;
  readonly setCompareOpen: (open: boolean) => void;
  readonly setRemoteUnavailable: (unavailable: boolean) => void;
}): () => Promise<boolean> {
  const { port, editor, translator, announce, loader, setRemoteUnavailable } =
    input;
  return useCallback(async (): Promise<boolean> => {
    if (port === undefined || loader.busy) {
      return false;
    }
    loader.setBusy(true);
    const done = await performUseRemote({
      port,
      editor,
      translator,
      announce,
      setReview: loader.setReview,
      setCompareOpen: input.setCompareOpen,
      setMessage: loader.setMessage,
      setRemoteUnavailable,
    });
    loader.setBusy(false);
    return done;
  }, [port, editor, translator, announce, loader, input, setRemoteUnavailable]);
}

/**
 * Manages the reviewed remote draft, conflict choice actions and busy state.
 */
export function useConflict(options: UseConflictOptions): ConflictController {
  const { editor, port, translator, announce, setRemoteUnavailable } = options;
  const loader = useConflictReviewLoader(
    port,
    translator,
    setRemoteUnavailable,
  );
  const [compareOpen, setCompareOpen] = useState(false);
  useInitialConflictReview({
    status: editor.status,
    port,
    initialRemoteEtag: options.initialRemoteEtag,
    initialRemoteDocument: options.initialRemoteDocument,
    review: loader.review,
    refreshConflict: loader.refreshConflict,
    setReview: loader.setReview,
  });
  const keepLocal = useKeepLocalAction({
    port,
    editor,
    translator,
    announce,
    loader,
    setRemoteUnavailable,
  });
  const useRemote = useUseRemoteAction({
    port,
    editor,
    translator,
    announce,
    loader,
    setCompareOpen,
    setRemoteUnavailable,
  });
  return {
    review: loader.review,
    message: loader.message,
    compareOpen,
    busy: loader.busy,
    setCompareOpen,
    refreshConflict: loader.refreshConflict,
    keepLocal,
    useRemote,
  };
}
