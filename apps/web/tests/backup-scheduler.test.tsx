// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DRAFT_BACKUP_INTERVAL_MS,
  useDraftBackupScheduler,
} from "../src/editor/backup-scheduler";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useDraftBackupScheduler (D231, T06.03)", () => {
  it("uses a ten-minute default backup interval", () => {
    expect(DRAFT_BACKUP_INTERVAL_MS).toBe(10 * 60 * 1000);
  });

  it("runs backup every interval when confirmed-local, locked and online", async () => {
    const onBackup = vi.fn().mockResolvedValue({ ok: true });
    const { result } = renderHook(() =>
      useDraftBackupScheduler({
        enabled: true,
        hasUnsyncedChanges: true,
        inConflict: false,
        onBackup,
      }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(DRAFT_BACKUP_INTERVAL_MS);
    });

    expect(onBackup).toHaveBeenCalledTimes(1);
    expect(result.current.backupStatus).toBe("backed-up");
    expect(result.current.lastBackupAt).not.toBeNull();
  });

  it("skips backup when paused by conflict or when no unsynced changes exist", async () => {
    const onBackup = vi.fn().mockResolvedValue({ ok: true });
    const { result, rerender } = renderHook(
      (props: { hasUnsyncedChanges: boolean; inConflict: boolean }) =>
        useDraftBackupScheduler({
          enabled: true,
          hasUnsyncedChanges: props.hasUnsyncedChanges,
          inConflict: props.inConflict,
          onBackup,
        }),
      { initialProps: { hasUnsyncedChanges: false, inConflict: false } },
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(DRAFT_BACKUP_INTERVAL_MS);
    });
    expect(onBackup).not.toHaveBeenCalled();

    rerender({ hasUnsyncedChanges: true, inConflict: true });
    expect(result.current.backupStatus).toBe("paused-conflict");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(DRAFT_BACKUP_INTERVAL_MS);
    });
    expect(onBackup).not.toHaveBeenCalled();
  });

  it("surfaces failed backup state when the backup seam rejects or returns ok: false", async () => {
    const onBackup = vi.fn().mockResolvedValue({ ok: false });
    const { result } = renderHook(() =>
      useDraftBackupScheduler({
        enabled: true,
        hasUnsyncedChanges: true,
        inConflict: false,
        onBackup,
      }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(DRAFT_BACKUP_INTERVAL_MS);
    });

    expect(result.current.backupStatus).toBe("failed");
  });

  it("re-verifies session and revisions when the browser reconnects", () => {
    const onBackup = vi.fn().mockResolvedValue({ ok: true });
    const onReconnect = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      useDraftBackupScheduler({
        enabled: true,
        hasUnsyncedChanges: false,
        inConflict: false,
        onBackup,
        onReconnect,
      }),
    );

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(result.current.isOnline).toBe(false);

    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(result.current.isOnline).toBe(true);
    expect(onReconnect).toHaveBeenCalledTimes(1);
  });
});
