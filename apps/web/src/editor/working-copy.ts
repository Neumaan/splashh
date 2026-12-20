import { site } from "@saas/config/site";
import { limits } from "@saas/config/limits";

/**
 * The owner/page working-copy seam (D231, D232, T06.04): localStorage at every
 * keystroke holds the validated page state plus bounded unfinished field
 * input, namespaced by owner and page. It never derives public data and never
 * pretends a failed or unreadable store is an empty draft.
 */

/** One unfinished field input, keyed by owner, page, block and field (D232). */
export interface PendingInputEntry {
  readonly blockId: string;
  readonly field: string;
  readonly value: string;
  /** The field error shown alongside the exact raw input (D232). */
  readonly error?: string | undefined;
}

/**
 * One saved working copy: `revision` counts local saves, and
 * `confirmedRemoteRevision` records the last remote revision confirmed to
 * match, so local save and remote backup are tracked separately (D231).
 * `remoteEtag` is the opaque last confirmed remote revision token.
 */
export interface WorkingCopyEntry<T> {
  readonly revision: number;
  readonly confirmedRemoteRevision: number;
  readonly savedAt: string;
  readonly document: T;
  readonly pending: readonly PendingInputEntry[];
  readonly remoteEtag?: string | undefined;
}

/** The raw key-value port the copy lives behind (localStorage's shape). */
export interface WorkingCopyStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface WorkingCopyRef {
  readonly ownerId: string;
  readonly pageId: string;
}

const KEY_NAMESPACE = "working-copy";
const KEY_VERSION = "v1";

/** The localStorage key one owner/page working copy lives under (D231). */
export function workingCopyKey(ownerId: string, pageId: string): string {
  const product = site.name.toLowerCase();
  return `${product}:${KEY_NAMESPACE}:${KEY_VERSION}:${ownerId}:${pageId}`;
}

export type WorkingCopyReadResult<T> =
  | { readonly status: "present"; readonly entry: WorkingCopyEntry<T> }
  | { readonly status: "absent" }
  | { readonly status: "unreadable" };

export type WorkingCopyWriteResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "unavailable" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parsePending(
  value: unknown,
): readonly PendingInputEntry[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const entries: PendingInputEntry[] = [];
  for (const item of value) {
    if (!isRecord(item)) {
      return undefined;
    }
    const blockId = item["blockId"];
    const field = item["field"];
    const text = item["value"];
    if (
      typeof blockId !== "string" ||
      typeof field !== "string" ||
      typeof text !== "string"
    ) {
      return undefined;
    }
    const error = item["error"];
    if (error !== undefined && typeof error !== "string") {
      return undefined;
    }
    entries.push(
      error === undefined
        ? { blockId, field, value: text }
        : { blockId, field, value: text, error },
    );
  }
  return entries;
}

interface StoredEnvelope {
  readonly revision: number;
  readonly confirmedRemoteRevision: number;
  readonly savedAt: string;
  readonly pending: readonly PendingInputEntry[];
  readonly document: unknown;
  readonly remoteEtag?: string;
}

function parseEnvelope(value: unknown): StoredEnvelope | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const revision = value["revision"];
  const confirmed = value["confirmedRemoteRevision"];
  const savedAt = value["savedAt"];
  const pending = parsePending(value["pending"]);
  const remoteEtag = value["remoteEtag"];
  if (
    typeof revision !== "number" ||
    !Number.isInteger(revision) ||
    revision < 0 ||
    typeof confirmed !== "number" ||
    !Number.isInteger(confirmed) ||
    confirmed < 0 ||
    typeof savedAt !== "string" ||
    pending === undefined ||
    (remoteEtag !== undefined && typeof remoteEtag !== "string")
  ) {
    return undefined;
  }
  return {
    revision,
    confirmedRemoteRevision: confirmed,
    savedAt,
    pending,
    document: value["document"],
    ...(remoteEtag === undefined ? {} : { remoteEtag }),
  };
}

/**
 * Reads the working copy. The stored envelope is validated, and the
 * `document` payload must pass the caller's type guard — the caller knows what
 * its page state looks like. Unreadable bytes or a document that fails the
 * guard are reported as unreadable, never treated as an absent draft (D231).
 */
export function readWorkingCopy<T>(
  storage: WorkingCopyStorage,
  ref: WorkingCopyRef,
  isDocument: (value: unknown) => value is T,
): WorkingCopyReadResult<T> {
  const raw = storage.getItem(workingCopyKey(ref.ownerId, ref.pageId));
  if (raw === null) {
    return { status: "absent" };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "unreadable" };
  }
  const envelope = parseEnvelope(parsed);
  if (envelope === undefined) {
    return { status: "unreadable" };
  }
  const document = envelope.document;
  if (!isDocument(document)) {
    return { status: "unreadable" };
  }
  return {
    status: "present",
    entry: {
      revision: envelope.revision,
      confirmedRemoteRevision: envelope.confirmedRemoteRevision,
      savedAt: envelope.savedAt,
      document,
      pending: envelope.pending,
      ...(envelope.remoteEtag === undefined
        ? {}
        : { remoteEtag: envelope.remoteEtag }),
    },
  };
}

/**
 * Writes the working copy. A failed write (quota, disabled storage) is
 * reported so the caller keeps the work in memory (D232).
 */
export function writeWorkingCopy<T>(
  storage: WorkingCopyStorage,
  ref: WorkingCopyRef,
  entry: WorkingCopyEntry<T>,
): WorkingCopyWriteResult {
  try {
    storage.setItem(
      workingCopyKey(ref.ownerId, ref.pageId),
      JSON.stringify(entry),
    );
    return { ok: true };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/** Discards the working copy after an explicit choice (D231). */
export function discardWorkingCopy(
  storage: WorkingCopyStorage,
  ref: WorkingCopyRef,
): void {
  storage.removeItem(workingCopyKey(ref.ownerId, ref.pageId));
}

/**
 * Merges one pending entry: an entry for the same block and field is replaced
 * in place, anything else is appended, and the result stays bounded to the
 * configured per-page entry count, keeping the most recent (D232).
 */
export function mergePendingInput(
  pending: readonly PendingInputEntry[],
  entry: PendingInputEntry,
): readonly PendingInputEntry[] {
  const merged: PendingInputEntry[] = [];
  let replaced = false;
  for (const existing of pending) {
    if (existing.blockId === entry.blockId && existing.field === entry.field) {
      merged.push(entry);
      replaced = true;
    } else {
      merged.push(existing);
    }
  }
  if (!replaced) {
    merged.push(entry);
  }
  const bound = limits.editor.pendingInputEntries;
  return merged.length > bound ? merged.slice(-bound) : merged;
}

/**
 * True when the local copy holds work that only an explicit choice may
 * discard: unfinished field input, or local saves that no confirmed remote
 * revision covers (D231).
 */
export function requiresExplicitDiscard(
  entry: WorkingCopyEntry<unknown>,
): boolean {
  return (
    entry.pending.length > 0 || entry.revision > entry.confirmedRemoteRevision
  );
}

export type ReconcileOutcome =
  "local-ahead" | "in-sync" | "local-behind" | "conflict";

export interface ReconcileInput<T> {
  readonly local: WorkingCopyEntry<T> | undefined;
  readonly remoteRevision: number | undefined;
  readonly remote: T | undefined;
}

/**
 * Compares the local copy with the confirmed remote revision (D231): ahead
 * when local saves are unbacked, behind when the remote moved, in sync when
 * the revisions and content agree, and a conflict when the same revision
 * holds different documents.
 */
export function reconcileWorkingCopy<T>(
  input: ReconcileInput<T>,
): ReconcileOutcome {
  if (input.local === undefined) {
    return input.remote === undefined ? "in-sync" : "local-behind";
  }
  if (input.remoteRevision === undefined) {
    return "local-ahead";
  }
  if (input.local.revision > input.remoteRevision) {
    return "local-ahead";
  }
  if (input.local.revision < input.remoteRevision) {
    return "local-behind";
  }
  if (input.remote === undefined) {
    return "in-sync";
  }
  return JSON.stringify(input.local.document) === JSON.stringify(input.remote)
    ? "in-sync"
    : "conflict";
}

function resolveDefaultStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

const STORAGE_UNAVAILABLE_MESSAGE = "Working copy storage is unavailable";

/**
 * The localStorage-backed storage: reads never throw, writes throw when the
 * store is unavailable so a failed save is visible, and removal is best
 * effort. Namespacing by owner and page is the caller's key (D231).
 */
export class BrowserWorkingCopyStorage implements WorkingCopyStorage {
  readonly #storage: Storage | undefined;

  constructor(source?: Storage) {
    this.#storage = source ?? resolveDefaultStorage();
  }

  getItem(key: string): string | null {
    if (this.#storage === undefined) {
      return null;
    }
    try {
      return this.#storage.getItem(key);
    } catch {
      return null;
    }
  }

  setItem(key: string, value: string): void {
    if (this.#storage === undefined) {
      throw new Error(STORAGE_UNAVAILABLE_MESSAGE);
    }
    this.#storage.setItem(key, value);
  }

  removeItem(key: string): void {
    if (this.#storage === undefined) {
      return;
    }
    try {
      this.#storage.removeItem(key);
    } catch {
      return;
    }
  }
}
