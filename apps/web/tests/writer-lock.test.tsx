// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  editorLockName,
  useWriterLock,
  type WriterLockChannel,
  type WriterLockManager,
} from "../src/editor/writer-lock";

afterEach(() => {
  cleanup();
});

function createFakeLockManager(options: { readonly available: boolean }): {
  manager: WriterLockManager;
  released: () => boolean;
} {
  let held = false;
  let released = false;
  const manager: WriterLockManager = {
    async request(_name, _opts, callback) {
      if (!options.available || held) {
        return callback(null);
      }
      held = true;
      try {
        return await callback({});
      } finally {
        held = false;
        released = true;
      }
    },
  };
  return { manager, released: () => released };
}

describe("useWriterLock (D231, D232, T06.03)", () => {
  it("builds a stable owner/page scoped lock name", () => {
    const a = editorLockName("owner-1", "page-1");
    const b = editorLockName("owner-1", "page-2");
    const c = editorLockName("owner-2", "page-1");
    expect(a).not.toBe(b);
    expect(a).not.toBe(c);
    expect(a).toContain("owner-1");
    expect(a).toContain("page-1");
  });

  it("acquires the lock and releases it on unmount", async () => {
    const fake = createFakeLockManager({ available: true });
    const { result, unmount } = renderHook(() =>
      useWriterLock({
        ownerId: "owner-1",
        pageId: "page-1",
        lockManager: fake.manager,
      }),
    );

    await waitFor(() => {
      expect(result.current.status).toBe("acquired");
    });

    unmount();
    await waitFor(() => {
      expect(fake.released()).toBe(true);
    });
  });

  it("reports locked-elsewhere when another tab holds the lock and supports retry", async () => {
    let available = false;
    const manager: WriterLockManager = {
      async request(_name, _opts, callback) {
        return callback(available ? {} : null);
      },
    };

    const { result } = renderHook(() =>
      useWriterLock({
        ownerId: "owner-1",
        pageId: "page-1",
        lockManager: manager,
      }),
    );

    await waitFor(() => {
      expect(result.current.status).toBe("locked-elsewhere");
    });

    available = true;
    act(() => {
      result.current.retry();
    });

    await waitFor(() => {
      expect(result.current.status).toBe("acquired");
    });
  });

  it("falls back cleanly to unavailable when Web Locks API is missing", async () => {
    const { result } = renderHook(() =>
      useWriterLock({
        ownerId: "owner-1",
        pageId: "page-1",
        lockManager: null,
      }),
    );

    await waitFor(() => {
      expect(result.current.status).toBe("unavailable");
    });
  });

  it("supports explicit release for tab handoff", async () => {
    const fake = createFakeLockManager({ available: true });
    const onRelease = vi.fn();
    const { result } = renderHook(() =>
      useWriterLock({
        ownerId: "owner-1",
        pageId: "page-1",
        lockManager: fake.manager,
      }),
    );

    await waitFor(() => {
      expect(result.current.status).toBe("acquired");
    });

    act(() => {
      result.current.release();
      onRelease();
    });

    await waitFor(() => {
      expect(fake.released()).toBe(true);
      expect(result.current.status).toBe("locked-elsewhere");
    });
    expect(onRelease).toHaveBeenCalledOnce();
  });

  it("hands off the lock after a successful local save and reloads before edits enable", async () => {
    const hub = createChannelHub();
    const shared = createSharedLockManager();
    const events: string[] = [];
    const onBeforeRelease = vi.fn(() => {
      events.push("save");
      return Promise.resolve(true);
    });
    const onHandoffAcquired = vi.fn(() => {
      events.push("reload");
    });
    const tabA = renderHook(() =>
      useWriterLock({
        ownerId: "owner-1",
        pageId: "page-1",
        lockManager: shared.manager,
        channel: hub.create(),
        onBeforeRelease,
      }),
    );
    await waitFor(() => {
      expect(tabA.result.current.status).toBe("acquired");
    });

    const tabB = renderHook(() =>
      useWriterLock({
        ownerId: "owner-1",
        pageId: "page-1",
        lockManager: shared.manager,
        channel: hub.create(),
        onHandoffAcquired,
      }),
    );
    await waitFor(() => {
      expect(tabB.result.current.status).toBe("locked-elsewhere");
    });

    act(() => {
      tabB.result.current.requestEditHere();
    });
    expect(tabB.result.current.handoffStatus).toBe("requesting");

    await waitFor(() => {
      expect(tabB.result.current.status).toBe("acquired");
      expect(tabA.result.current.status).toBe("locked-elsewhere");
    });
    expect(onBeforeRelease).toHaveBeenCalledOnce();
    expect(onHandoffAcquired).toHaveBeenCalledOnce();
    expect(events).toStrictEqual(["save", "reload"]);
    expect(tabB.result.current.handoffStatus).toBe("idle");
  });

  it("keeps the lock and retains unsaved input when the local save fails during handoff", async () => {
    const hub = createChannelHub();
    const shared = createSharedLockManager();
    const onHandoffFailed = vi.fn();
    const tabA = renderHook(() =>
      useWriterLock({
        ownerId: "owner-1",
        pageId: "page-1",
        lockManager: shared.manager,
        channel: hub.create(),
        onBeforeRelease: () => Promise.resolve(false),
        onHandoffFailed,
      }),
    );
    await waitFor(() => {
      expect(tabA.result.current.status).toBe("acquired");
    });

    const tabB = renderHook(() =>
      useWriterLock({
        ownerId: "owner-1",
        pageId: "page-1",
        lockManager: shared.manager,
        channel: hub.create(),
        onHandoffAcquired: vi.fn(),
      }),
    );
    await waitFor(() => {
      expect(tabB.result.current.status).toBe("locked-elsewhere");
    });

    act(() => {
      tabB.result.current.requestEditHere();
    });
    await waitFor(() => {
      expect(tabB.result.current.handoffStatus).toBe("failed");
    });
    expect(onHandoffFailed).toHaveBeenCalledOnce();
    expect(tabA.result.current.status).toBe("acquired");
    expect(tabB.result.current.status).toBe("locked-elsewhere");

    // An explicit handoff that still cannot save keeps the lock as well.
    act(() => {
      tabA.result.current.release();
    });
    await waitFor(() => {
      expect(tabA.result.current.handoffStatus).toBe("failed");
    });
    expect(onHandoffFailed).toHaveBeenCalledTimes(2);
    expect(tabA.result.current.status).toBe("acquired");
    expect(tabB.result.current.status).toBe("locked-elsewhere");
  });
});

function createSharedLockManager(): { readonly manager: WriterLockManager } {
  let held = false;
  return {
    manager: {
      async request(_name, _opts, callback) {
        if (held) {
          return callback(null);
        }
        held = true;
        try {
          return await callback({});
        } finally {
          held = false;
        }
      },
    },
  };
}

interface HubChannelEntry {
  readonly listeners: Set<(message: unknown) => void>;
  readonly channel: WriterLockChannel;
}

function createChannelHub(): { readonly create: () => WriterLockChannel } {
  const entries: HubChannelEntry[] = [];
  return {
    create() {
      const listeners = new Set<(message: unknown) => void>();
      const channel: WriterLockChannel = {
        post(message) {
          for (const entry of entries) {
            if (entry.channel === channel) continue;
            for (const listener of entry.listeners) {
              listener(message);
            }
          }
        },
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
      };
      entries.push({ listeners, channel });
      return channel;
    },
  };
}
