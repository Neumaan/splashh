import { site } from "@saas/config/site";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * Owner/page writer lock using the Web Locks API with cross-tab handoff
 * (D231, D232, T06.03). Ensures at most one tab holds write authority for a
 * given owner/page draft. When Web Locks is unavailable or held by another
 * tab, the editor falls back to a readable read-only mode with explicit retry
 * and "Edit in this tab" handoff actions.
 */

export type WriterLockStatus =
  "acquiring" | "acquired" | "locked-elsewhere" | "unavailable";

export type HandoffStatus = "idle" | "requesting" | "failed";

export interface WriterLockManager {
  request<T>(
    name: string,
    options: { readonly ifAvailable: true },
    callback: (lock: object | null) => Promise<T>,
  ): Promise<T>;
}

/** Cross-tab handoff channel; BroadcastChannel satisfies this shape. */
export interface WriterLockChannel {
  post(message: unknown): void;
  subscribe(listener: (message: unknown) => void): () => void;
  close?(): void;
}

export interface UseWriterLockOptions {
  readonly ownerId: string;
  readonly pageId: string;
  /** Optional lock manager override for tests; defaults to `navigator.locks`. */
  readonly lockManager?: WriterLockManager | null | undefined;
  /** Optional handoff channel override; defaults to BroadcastChannel. */
  readonly channel?: WriterLockChannel | null | undefined;
  /**
   * Called before the current writer releases the lock. Returning false keeps
   * the lock and retains unsaved input with this owner (D232).
   */
  readonly onBeforeRelease?: (() => Promise<boolean>) | undefined;
  /** Called after a handoff grants the lock, before edits are enabled. */
  readonly onHandoffAcquired?: (() => void | Promise<void>) | undefined;
  /** Called on the current writer when its local save fails during handoff. */
  readonly onHandoffFailed?: (() => void) | undefined;
}

export interface UseWriterLockResult {
  readonly status: WriterLockStatus;
  readonly handoffStatus: HandoffStatus;
  readonly retry: () => void;
  readonly release: () => void;
  readonly requestEditHere: () => void;
}

const LOCK_NAMESPACE = "editor-lock";
const LOCK_VERSION = "v1";

type HandoffMessage =
  | {
      readonly type: "handoff-request";
      readonly lockName: string;
      readonly from: string;
    }
  | {
      readonly type: "handoff-released";
      readonly lockName: string;
      readonly to: string;
    }
  | {
      readonly type: "handoff-failed";
      readonly lockName: string;
      readonly to: string;
    };

interface TypedRef<T> {
  current: T;
}

export function editorLockName(ownerId: string, pageId: string): string {
  const product = site.name.toLowerCase();
  return `${product}:${LOCK_NAMESPACE}:${LOCK_VERSION}:${ownerId}:${pageId}`;
}

function asWriterLockManager(locks: LockManager): WriterLockManager {
  return {
    request: (name, options, callback) =>
      locks.request(name, options, (lock) => callback(lock)),
  };
}

function resolveDefaultLockManager(): WriterLockManager | null {
  try {
    const source: { readonly locks?: LockManager } = globalThis.navigator;
    return source.locks === undefined
      ? null
      : asWriterLockManager(source.locks);
  } catch {
    return null;
  }
}

function createDefaultChannel(): WriterLockChannel | null {
  try {
    if (typeof BroadcastChannel === "undefined") {
      return null;
    }
    const product = site.name.toLowerCase();
    const channel = new BroadcastChannel(
      `${product}:${LOCK_NAMESPACE}:${LOCK_VERSION}`,
    );
    return {
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- BroadcastChannel payload
      post: (message) => channel.postMessage(message),
      subscribe: (listener) => {
        const handler = (event: MessageEvent): void => listener(event.data);
        channel.addEventListener("message", handler);
        return () => channel.removeEventListener("message", handler);
      },
      close: () => channel.close(),
    };
  } catch {
    return null;
  }
}

function parseHandoffMessage(raw: unknown): HandoffMessage | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  if (!("type" in raw) || !("lockName" in raw)) {
    return null;
  }
  const type = raw.type;
  const lockName = raw.lockName;
  if (typeof lockName !== "string") {
    return null;
  }
  if (
    type === "handoff-request" &&
    "from" in raw &&
    typeof raw.from === "string"
  ) {
    return { type, lockName, from: raw.from };
  }
  if (
    (type === "handoff-released" || type === "handoff-failed") &&
    "to" in raw &&
    typeof raw.to === "string"
  ) {
    return { type, lockName, to: raw.to };
  }
  return null;
}

function useDefaultChannel(
  provided: WriterLockChannel | null | undefined,
): WriterLockChannel | null {
  const channelRef = useRef<WriterLockChannel | null | undefined>(undefined);
  if (channelRef.current === undefined) {
    channelRef.current =
      provided === undefined ? createDefaultChannel() : provided;
  }
  const channel = channelRef.current;
  useEffect(() => {
    return () => {
      if (provided === undefined) {
        channel?.close?.();
      }
    };
  }, [channel, provided]);
  return channel;
}

async function runBeforeRelease(
  beforeReleaseRef: TypedRef<(() => Promise<boolean>) | undefined>,
): Promise<boolean> {
  try {
    const before = beforeReleaseRef.current;
    return before === undefined ? true : await before();
  } catch {
    return false;
  }
}

async function runHandoffCallback(
  afterHandoffRef: TypedRef<boolean>,
  onHandoffAcquiredRef: TypedRef<(() => void | Promise<void>) | undefined>,
): Promise<void> {
  if (!afterHandoffRef.current) {
    return;
  }
  afterHandoffRef.current = false;
  await onHandoffAcquiredRef.current?.();
}

function resolveHolder(holderRef: TypedRef<(() => void) | null>): void {
  const release = holderRef.current;
  holderRef.current = null;
  release?.();
}

interface ResponderInput {
  readonly lockName: string;
  readonly channel: WriterLockChannel | null;
  readonly statusRef: TypedRef<WriterLockStatus>;
  readonly beforeReleaseRef: TypedRef<(() => Promise<boolean>) | undefined>;
  readonly onHandoffFailedRef: TypedRef<(() => void) | undefined>;
  readonly releaseDirect: () => void;
  readonly setStatus: (status: WriterLockStatus) => void;
}

function useHandoffResponder(input: ResponderInput): void {
  const {
    lockName,
    channel,
    statusRef,
    beforeReleaseRef,
    onHandoffFailedRef,
    releaseDirect,
    setStatus,
  } = input;
  useEffect(() => {
    if (channel === null) {
      return undefined;
    }
    const isAcquired = (): boolean => statusRef.current === "acquired";
    const respond = async (requester: string): Promise<void> => {
      if (!isAcquired()) {
        return;
      }
      const ok = await runBeforeRelease(beforeReleaseRef);
      if (ok && isAcquired()) {
        releaseDirect();
        setStatus("locked-elsewhere");
        channel.post({ type: "handoff-released", lockName, to: requester });
      } else {
        channel.post({ type: "handoff-failed", lockName, to: requester });
        onHandoffFailedRef.current?.();
      }
    };
    return channel.subscribe((raw) => {
      const message = parseHandoffMessage(raw);
      if (
        message?.type === "handoff-request" &&
        message.lockName === lockName
      ) {
        void respond(message.from);
      }
    });
  }, [
    channel,
    lockName,
    statusRef,
    beforeReleaseRef,
    onHandoffFailedRef,
    releaseDirect,
    setStatus,
  ]);
}

interface ListenerInput {
  readonly channel: WriterLockChannel | null;
  readonly lockName: string;
  readonly tabId: string;
  readonly setHandoffStatus: (status: HandoffStatus) => void;
  readonly setStatus: (status: WriterLockStatus) => void;
  readonly setAttempt: (updater: (n: number) => number) => void;
}

function useHandoffListener(input: ListenerInput): void {
  const { channel, lockName, tabId, setHandoffStatus, setStatus, setAttempt } =
    input;
  useEffect(() => {
    if (channel === null) {
      return undefined;
    }
    return channel.subscribe((raw) => {
      const message = parseHandoffMessage(raw);
      if (
        message === null ||
        message.lockName !== lockName ||
        message.type === "handoff-request" ||
        message.to !== tabId
      ) {
        return;
      }
      if (message.type === "handoff-released") {
        setHandoffStatus("idle");
        setStatus("acquiring");
        setAttempt((n) => n + 1);
      } else {
        setHandoffStatus("failed");
      }
    });
  }, [channel, lockName, tabId, setHandoffStatus, setStatus, setAttempt]);
}

interface AcquireInput {
  readonly manager: WriterLockManager | null;
  readonly lockName: string;
  readonly attempt: number;
  readonly holderRef: TypedRef<(() => void) | null>;
  readonly afterHandoffRef: TypedRef<boolean>;
  readonly onHandoffAcquiredRef: TypedRef<
    (() => void | Promise<void>) | undefined
  >;
  readonly setStatus: (status: WriterLockStatus) => void;
  readonly setHandoffStatus: (
    updater: (prev: HandoffStatus) => HandoffStatus,
  ) => void;
}

function holdLock(
  holderRef: TypedRef<(() => void) | null>,
  isCancelled: () => boolean,
): Promise<void> {
  return new Promise<void>((resolve) => {
    holderRef.current = resolve;
    if (isCancelled()) {
      resolve();
    }
  });
}

function useLockAcquisition(input: AcquireInput): void {
  const {
    manager,
    lockName,
    attempt,
    holderRef,
    afterHandoffRef,
    onHandoffAcquiredRef,
    setStatus,
    setHandoffStatus,
  } = input;
  useEffect(() => {
    let cancelled = false;
    const isCancelled = (): boolean => cancelled;
    if (manager === null) {
      setStatus("unavailable");
      return undefined;
    }
    setStatus("acquiring");
    void manager
      .request(lockName, { ifAvailable: true }, async (lock) => {
        if (isCancelled()) {
          return;
        }
        if (lock === null) {
          setStatus("locked-elsewhere");
          setHandoffStatus((prev) => (prev === "requesting" ? "failed" : prev));
          return;
        }
        await runHandoffCallback(afterHandoffRef, onHandoffAcquiredRef);
        if (isCancelled()) {
          return;
        }
        setStatus("acquired");
        setHandoffStatus(() => "idle");
        await holdLock(holderRef, isCancelled);
      })
      .catch(() => {
        if (!isCancelled()) {
          setStatus("unavailable");
        }
      });
    return () => {
      cancelled = true;
      resolveHolder(holderRef);
    };
  }, [
    manager,
    lockName,
    attempt,
    holderRef,
    afterHandoffRef,
    onHandoffAcquiredRef,
    setStatus,
    setHandoffStatus,
  ]);
}

interface ActionsInput {
  readonly channel: WriterLockChannel | null;
  readonly lockName: string;
  readonly tabId: string;
  readonly holderRef: TypedRef<(() => void) | null>;
  readonly afterHandoffRef: TypedRef<boolean>;
  readonly beforeReleaseRef: TypedRef<(() => Promise<boolean>) | undefined>;
  readonly onHandoffFailedRef: TypedRef<(() => void) | undefined>;
  readonly setStatus: (status: WriterLockStatus) => void;
  readonly setHandoffStatus: (status: HandoffStatus) => void;
  readonly setAttempt: (updater: (n: number) => number) => void;
}

function useWriterLockActions(input: ActionsInput) {
  const {
    channel,
    lockName,
    tabId,
    holderRef,
    afterHandoffRef,
    beforeReleaseRef,
    onHandoffFailedRef,
    setStatus,
    setHandoffStatus,
    setAttempt,
  } = input;
  const releaseDirect = useCallback(
    () => resolveHolder(holderRef),
    [holderRef],
  );
  const release = useCallback(() => {
    void (async () => {
      const ok = await runBeforeRelease(beforeReleaseRef);
      if (!ok) {
        setHandoffStatus("failed");
        onHandoffFailedRef.current?.();
        return;
      }
      releaseDirect();
      setStatus("locked-elsewhere");
    })();
  }, [
    releaseDirect,
    beforeReleaseRef,
    onHandoffFailedRef,
    setHandoffStatus,
    setStatus,
  ]);
  const retry = useCallback(() => {
    setHandoffStatus("idle");
    setStatus("acquiring");
    setAttempt((n) => n + 1);
  }, [setHandoffStatus, setStatus, setAttempt]);
  const requestEditHere = useCallback(() => {
    setHandoffStatus("requesting");
    afterHandoffRef.current = true;
    if (channel === null) {
      setStatus("acquiring");
      setAttempt((n) => n + 1);
      return;
    }
    channel.post({ type: "handoff-request", lockName, from: tabId });
  }, [
    channel,
    lockName,
    tabId,
    afterHandoffRef,
    setHandoffStatus,
    setStatus,
    setAttempt,
  ]);
  return { releaseDirect, release, retry, requestEditHere };
}

interface WriterLockRefs {
  readonly holderRef: TypedRef<(() => void) | null>;
  readonly statusRef: TypedRef<WriterLockStatus>;
  readonly beforeReleaseRef: TypedRef<(() => Promise<boolean>) | undefined>;
  readonly onHandoffAcquiredRef: TypedRef<
    (() => void | Promise<void>) | undefined
  >;
  readonly onHandoffFailedRef: TypedRef<(() => void) | undefined>;
  readonly afterHandoffRef: TypedRef<boolean>;
  readonly tabId: string;
}

function useWriterLockRefs(
  status: WriterLockStatus,
  options: UseWriterLockOptions,
): WriterLockRefs {
  const holderRef = useRef<(() => void) | null>(null);
  const statusRef = useRef(status);
  statusRef.current = status;
  const tabIdRef = useRef(globalThis.crypto.randomUUID());
  const beforeReleaseRef = useRef(options.onBeforeRelease);
  const onHandoffAcquiredRef = useRef(options.onHandoffAcquired);
  const onHandoffFailedRef = useRef(options.onHandoffFailed);
  beforeReleaseRef.current = options.onBeforeRelease;
  onHandoffAcquiredRef.current = options.onHandoffAcquired;
  onHandoffFailedRef.current = options.onHandoffFailed;
  const afterHandoffRef = useRef(false);
  return {
    holderRef,
    statusRef,
    beforeReleaseRef,
    onHandoffAcquiredRef,
    onHandoffFailedRef,
    afterHandoffRef,
    tabId: tabIdRef.current,
  };
}

function useLockManager(
  lockManager: UseWriterLockOptions["lockManager"],
  attempt: number,
): WriterLockManager | null {
  return useMemo<WriterLockManager | null>(
    () =>
      lockManager !== undefined ? lockManager : resolveDefaultLockManager(),
    [lockManager, attempt],
  );
}

export function useWriterLock(
  options: UseWriterLockOptions,
): UseWriterLockResult {
  const [status, setStatus] = useState<WriterLockStatus>("acquiring");
  const [handoffStatus, setHandoffStatus] = useState<HandoffStatus>("idle");
  const [attempt, setAttempt] = useState(0);
  const channel = useDefaultChannel(options.channel);
  const manager = useLockManager(options.lockManager, attempt);
  const lockName = editorLockName(options.ownerId, options.pageId);
  const refs = useWriterLockRefs(status, options);
  const actions = useWriterLockActions({
    channel,
    lockName,
    tabId: refs.tabId,
    holderRef: refs.holderRef,
    afterHandoffRef: refs.afterHandoffRef,
    beforeReleaseRef: refs.beforeReleaseRef,
    onHandoffFailedRef: refs.onHandoffFailedRef,
    setStatus,
    setHandoffStatus,
    setAttempt,
  });
  useHandoffListener({
    channel,
    lockName,
    tabId: refs.tabId,
    setHandoffStatus,
    setStatus,
    setAttempt,
  });
  useHandoffResponder({
    lockName,
    channel,
    statusRef: refs.statusRef,
    beforeReleaseRef: refs.beforeReleaseRef,
    onHandoffFailedRef: refs.onHandoffFailedRef,
    releaseDirect: actions.releaseDirect,
    setStatus,
  });
  useLockAcquisition({
    manager,
    lockName,
    attempt,
    holderRef: refs.holderRef,
    afterHandoffRef: refs.afterHandoffRef,
    onHandoffAcquiredRef: refs.onHandoffAcquiredRef,
    setStatus,
    setHandoffStatus,
  });
  return {
    status,
    handoffStatus,
    retry: actions.retry,
    release: actions.release,
    requestEditHere: actions.requestEditHere,
  };
}
