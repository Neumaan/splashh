/**
 * Behaviors under test — the bounded undo history (D232, T06.04):
 *
 * - record/undo/redo round trip with `canUndo`/`canRedo` at each step.
 * - Typing in one field coalesces until `limits.editor.typingGroupMs` of
 *   inactivity passes or the target changes; continued typing slides the
 *   window so the burst stays one group (fake timers drive the clock).
 * - At most `limits.editor.undoActions` undoable actions are kept.
 * - A new edit clears redo.
 */
import { limits } from "@saas/config/limits";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  BoundedUndoHistory,
  type UndoHistoryMeta,
} from "../src/editor/undo-history";

interface PageState {
  readonly title: string;
}

const BASE_MS = 1_000_000_000_000;

function meta(target: string, offsetMs: number): UndoHistoryMeta {
  return { target, at: BASE_MS + offsetMs };
}

function state(title: string): PageState {
  return { title };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(BASE_MS);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("BoundedUndoHistory — record/undo/redo", () => {
  it("starts with nothing to undo or redo", () => {
    const history = new BoundedUndoHistory<PageState>();
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
    expect(history.undo(state("x"))).toStrictEqual({
      history,
      state: null,
    });
  });

  it("steps back to each recorded state and forward again", () => {
    let history = new BoundedUndoHistory<PageState>();
    history = history.record(state("s0"), meta("page", 0));
    history = history.record(state("s1"), meta("page", 2_000));

    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);

    const back = history.undo(state("s2"));
    expect(back.state).toStrictEqual(state("s1"));
    expect(back.history.canUndo()).toBe(true);
    expect(back.history.canRedo()).toBe(true);

    const toStart = back.history.undo(state("s1"));
    expect(toStart.state).toStrictEqual(state("s0"));
    expect(toStart.history.canUndo()).toBe(false);

    const forward = toStart.history.redo(state("s0"));
    expect(forward.state).toStrictEqual(state("s1"));
    const forwardAgain = forward.history.redo(state("s1"));
    expect(forwardAgain.state).toStrictEqual(state("s2"));
    expect(forwardAgain.history.canRedo()).toBe(false);
  });

  it("records the state being left at the session clock", () => {
    const history = new BoundedUndoHistory<PageState>();
    const recorded = history.record(state("s0"), {
      target: "field",
      at: Date.now(),
    });
    expect(recorded.undo(state("s1")).state).toStrictEqual(state("s0"));
  });
});

describe("BoundedUndoHistory — typing coalescing (D232)", () => {
  it("groups typing in one field until the window passes", () => {
    let history = new BoundedUndoHistory<PageState>();
    history = history.record(state("s0"), meta("field", 0));
    history = history.record(state("s1"), meta("field", 500));
    const back = history.undo(state("s2"));
    // One group: undo returns the state before the whole burst.
    expect(back.state).toStrictEqual(state("s0"));
    expect(back.history.canUndo()).toBe(false);
  });

  it("splits the group once the inactivity window passes", () => {
    const groupWindow = limits.editor.typingGroupMs;
    let history = new BoundedUndoHistory<PageState>();
    history = history.record(state("s0"), meta("field", 0));
    history = history.record(state("s1"), meta("field", groupWindow));
    const back = history.undo(state("s2"));
    expect(back.state).toStrictEqual(state("s1"));
    const toStart = back.history.undo(state("s2"));
    expect(toStart.state).toStrictEqual(state("s0"));
  });

  it("slides the window with continued typing", () => {
    const groupWindow = limits.editor.typingGroupMs;
    let history = new BoundedUndoHistory<PageState>();
    history = history.record(state("s0"), meta("field", 0));
    history = history.record(state("s1"), meta("field", groupWindow - 100));
    history = history.record(
      state("s2"),
      meta("field", 2 * (groupWindow - 100)),
    );
    const back = history.undo(state("s3"));
    expect(back.state).toStrictEqual(state("s0"));
    expect(back.history.canUndo()).toBe(false);
  });

  it("breaks the group when the edit target changes", () => {
    let history = new BoundedUndoHistory<PageState>();
    history = history.record(state("s0"), meta("field-a", 0));
    history = history.record(state("s1"), meta("field-b", 100));
    const back = history.undo(state("s2"));
    expect(back.state).toStrictEqual(state("s1"));
  });

  it("keeps the pre-burst state as the group's undo point", () => {
    let history = new BoundedUndoHistory<PageState>();
    history = history.record(state("s0"), meta("field", 0));
    history = history.record(state("s1"), meta("field", 100));
    history = history.record(state("s2"), meta("field", 900));
    expect(history.undo(state("s3")).state).toStrictEqual(state("s0"));
  });
});

describe("BoundedUndoHistory — bounds and redo clearing (D232)", () => {
  it("keeps only the configured number of undoable actions", () => {
    const limit = limits.editor.undoActions;
    const groupWindow = limits.editor.typingGroupMs;
    let history = new BoundedUndoHistory<PageState>();
    for (let index = 0; index <= limit + 3; index += 1) {
      history = history.record(
        state(`s${index}`),
        meta("page", index * (groupWindow + 1)),
      );
    }
    let current = state("current");
    let undoable = 0;
    let step = history;
    while (step.canUndo()) {
      const back = step.undo(current);
      if (back.state === null) {
        break;
      }
      current = back.state;
      undoable += 1;
      step = back.history;
    }
    expect(undoable).toBe(limit);
    expect(current).toStrictEqual(state("s4"));
  });

  it("honors a smaller explicit limit", () => {
    let history = new BoundedUndoHistory<PageState>({ limit: 2 });
    history = history.record(state("s0"), meta("page", 0));
    history = history.record(state("s1"), meta("page", 2_000));
    history = history.record(state("s2"), meta("page", 4_000));
    const back = history.undo(state("s3"));
    expect(back.state).toStrictEqual(state("s2"));
    expect(back.history.undo(state("s3")).state).toStrictEqual(state("s1"));
    expect(back.history.undo(state("s3")).history.canUndo()).toBe(false);
  });

  it("clears redo when a new edit is recorded", () => {
    let history = new BoundedUndoHistory<PageState>();
    history = history.record(state("s0"), meta("page", 0));
    const back = history.undo(state("s1"));
    expect(back.history.canRedo()).toBe(true);
    const next = back.history.record(state("s0"), meta("page", 2_000));
    expect(next.canRedo()).toBe(false);
    expect(next.undo(state("s1")).state).toStrictEqual(state("s0"));
  });
});
