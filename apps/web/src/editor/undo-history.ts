import { limits } from "@saas/config/limits";

/**
 * The bounded undo history (D232, T06.04): at most `limits.editor.undoActions`
 * undoable actions per editing session, typing in one field coalesced into a
 * single action until `limits.editor.typingGroupMs` of inactivity or another
 * target, and a new edit clearing redo.
 */

/** The metadata of one recorded edit: the field target and the epoch ms. */
export interface UndoHistoryMeta {
  readonly target: string;
  readonly at: number;
}

/** One undo point: the state being left when the edit happened. */
export interface UndoHistoryEntry<T> {
  readonly state: T;
  readonly target: string;
  readonly at: number;
}

/** The serialized history, for persisting across a reload inside a session. */
export interface SerializedUndoHistory<T> {
  readonly entries: readonly UndoHistoryEntry<T>[];
  readonly redo: readonly UndoHistoryEntry<T>[];
}

export interface BoundedUndoHistoryOptions {
  readonly limit?: number;
  readonly typingGroupMs?: number;
}

export interface UndoStep<T> {
  readonly history: BoundedUndoHistory<T>;
  readonly state: T | null;
}

interface ResolvedOptions {
  readonly limit: number;
  readonly typingGroupMs: number;
}

function resolveOptions(options: BoundedUndoHistoryOptions): ResolvedOptions {
  return {
    limit: options.limit ?? limits.editor.undoActions,
    typingGroupMs: options.typingGroupMs ?? limits.editor.typingGroupMs,
  };
}

/** Keeps the most recent `limit` entries (D232's action bound). */
function boundedBy<T>(
  limit: number,
  entries: readonly T[],
): readonly T[] {
  return entries.length > limit ? entries.slice(-limit) : entries;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseEntryList(value: unknown): readonly unknown[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  for (const item of value) {
    if (
      !isRecord(item) ||
      !("state" in item) ||
      typeof item["target"] !== "string" ||
      typeof item["at"] !== "number" ||
      !Number.isFinite(item["at"])
    ) {
      return undefined;
    }
  }
  return value;
}

/**
 * An immutable undo/redo stack: `record`, `undo` and `redo` return a new
 * history, so React state or a store can hold it directly.
 */
export class BoundedUndoHistory<T> {
  readonly #options: ResolvedOptions;
  readonly #entries: readonly UndoHistoryEntry<T>[];
  readonly #redoEntries: readonly UndoHistoryEntry<T>[];

  constructor(
    options: BoundedUndoHistoryOptions = {},
    entries: readonly UndoHistoryEntry<T>[] = [],
    redoEntries: readonly UndoHistoryEntry<T>[] = [],
  ) {
    this.#options = resolveOptions(options);
    this.#entries = boundedBy(this.#options.limit, entries);
    this.#redoEntries = boundedBy(this.#options.limit, redoEntries);
  }

  #with(
    entries: readonly UndoHistoryEntry<T>[],
    redoEntries: readonly UndoHistoryEntry<T>[],
  ): BoundedUndoHistory<T> {
    return new BoundedUndoHistory(this.#options, entries, redoEntries);
  }

  /**
   * Records the state being left. Typing in the same target within the
   * coalescing window merges into the existing group — the group's undo point
   * stays the state before the burst, and the window slides with continued
   * typing. Any record clears redo (D232).
   */
  record(currentState: T, meta: UndoHistoryMeta): BoundedUndoHistory<T> {
    const last = this.#entries[this.#entries.length - 1];
    if (
      last !== undefined &&
      last.target === meta.target &&
      meta.at - last.at < this.#options.typingGroupMs
    ) {
      return this.#with(
        [...this.#entries.slice(0, -1), { ...last, at: meta.at }],
        [],
      );
    }
    const entry: UndoHistoryEntry<T> = {
      state: currentState,
      target: meta.target,
      at: meta.at,
    };
    return this.#with([...this.#entries, entry], []);
  }

  /**
   * Steps back: the returned state is the last recorded state being left, or
   * `null` when nothing can be undone; the current state becomes the redo
   * point.
   */
  undo(current: T): UndoStep<T> {
    const last = this.#entries[this.#entries.length - 1];
    if (last === undefined) {
      return { history: this, state: null };
    }
    const redoEntry: UndoHistoryEntry<T> = {
      state: current,
      target: last.target,
      at: last.at,
    };
    return {
      history: this.#with(
        this.#entries.slice(0, -1),
        [...this.#redoEntries, redoEntry],
      ),
      state: last.state,
    };
  }

  /**
   * Steps forward: the returned state is the state that was current when
   * undone, or `null` when nothing can be redone.
   */
  redo(current: T): UndoStep<T> {
    const last = this.#redoEntries[this.#redoEntries.length - 1];
    if (last === undefined) {
      return { history: this, state: null };
    }
    const entry: UndoHistoryEntry<T> = {
      state: current,
      target: last.target,
      at: last.at,
    };
    return {
      history: this.#with([...this.#entries, entry], this.#redoEntries.slice(0, -1)),
      state: last.state,
    };
  }

  canUndo(): boolean {
    return this.#entries.length > 0;
  }

  canRedo(): boolean {
    return this.#redoEntries.length > 0;
  }

  serialize(): SerializedUndoHistory<T> {
    return { entries: [...this.#entries], redo: [...this.#redoEntries] };
  }

  /**
   * Restores a serialized history. A malformed payload yields a fresh, empty
   * history — restarting the editing session starts fresh (D232). The state
   * payload is trusted to be the caller's `T`, like any other store boundary.
   */
  static deserialize<T>(
    serialized: unknown,
    options: BoundedUndoHistoryOptions = {},
  ): BoundedUndoHistory<T> {
    if (!isRecord(serialized)) {
      return new BoundedUndoHistory<T>(options);
    }
    const entries = parseEntryList(serialized["entries"]);
    const redo = parseEntryList(serialized["redo"]);
    if (entries === undefined || redo === undefined) {
      return new BoundedUndoHistory<T>(options);
    }
    return new BoundedUndoHistory<T>(
      options,
      entries as readonly UndoHistoryEntry<T>[],
      redo as readonly UndoHistoryEntry<T>[],
    );
  }
}
