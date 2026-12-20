import { limits } from "@saas/config/limits";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Ten-minute draft backup cadence and reconnect re-verification seam (D231,
 * T06.03). Runs only when the editor holds the writer lock, has unsynced local
 * edits, is online, and is not paused by a conflict.
 */

export const DRAFT_BACKUP_INTERVAL_MS = limits.editor.backupIntervalMs;

export type BackupStatus =
  "idle" | "backing-up" | "backed-up" | "failed" | "paused-conflict";

export interface BackupResult {
  readonly ok: boolean;
  readonly reason?: "conflict" | "unavailable" | undefined;
  /** The exact verified revision token returned by a successful commit. */
  readonly etag?: string | undefined;
  /** False when the commit could not be verified exactly (D231). */
  readonly verified?: boolean | undefined;
}

export interface UseDraftBackupSchedulerOptions {
  /** True when this tab owns the writer lock and editing is writable. */
  readonly enabled: boolean;
  /** True when local edits are newer than the last confirmed remote revision. */
  readonly hasUnsyncedChanges: boolean;
  /** True when the editor is in a revision conflict state. */
  readonly inConflict: boolean;
  /** Optional interval override; defaults to the configured cadence (D231). */
  readonly intervalMs?: number | undefined;
  /** Executes one remote backup write. */
  readonly onBackup: () => Promise<BackupResult>;
  /** Called when a conditional write reports a revision conflict. */
  readonly onConflict?: (() => void) | undefined;
  /** Called on browser reconnect to re-verify session and revisions. */
  readonly onReconnect?: (() => Promise<void>) | undefined;
}

export interface UseDraftBackupSchedulerResult {
  readonly backupStatus: BackupStatus;
  readonly lastBackupAt: string | null;
  readonly isOnline: boolean;
  readonly triggerBackup: () => Promise<void>;
}

function readNavigatorOnline(): boolean {
  try {
    return globalThis.navigator.onLine;
  } catch {
    return true;
  }
}

interface BackupTriggerOptions {
  readonly enabled: boolean;
  readonly isOnline: boolean;
  readonly inConflict: boolean;
  readonly onBackup: () => Promise<BackupResult>;
  readonly onConflict?: (() => void) | undefined;
}

function useBackupTrigger(options: BackupTriggerOptions) {
  const { enabled, isOnline, inConflict, onBackup, onConflict } = options;
  const [backupStatus, setBackupStatus] = useState<BackupStatus>(
    inConflict ? "paused-conflict" : "idle",
  );
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const onBackupRef = useRef(onBackup);
  const onConflictRef = useRef(onConflict);
  const inFlightRef = useRef(false);
  onBackupRef.current = onBackup;
  onConflictRef.current = onConflict;

  const triggerBackup = useCallback(async () => {
    if (inFlightRef.current || !enabled || !isOnline) {
      return;
    }
    inFlightRef.current = true;
    setBackupStatus("backing-up");
    try {
      const result = await onBackupRef.current();
      if (result.ok) {
        setBackupStatus("backed-up");
        setLastBackupAt(new Date().toISOString());
      } else if (result.reason === "conflict") {
        onConflictRef.current?.();
        setBackupStatus("paused-conflict");
      } else {
        setBackupStatus("failed");
      }
    } catch {
      setBackupStatus("failed");
    } finally {
      inFlightRef.current = false;
    }
  }, [enabled, isOnline]);

  return { backupStatus, setBackupStatus, lastBackupAt, triggerBackup };
}

function useOnlineTracking(
  setIsOnline: (online: boolean) => void,
  onReconnectRef: { current: (() => Promise<void>) | undefined },
): void {
  useEffect(() => {
    const handleOffline = (): void => setIsOnline(false);
    const handleOnline = (): void => {
      setIsOnline(true);
      void onReconnectRef.current?.();
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [setIsOnline, onReconnectRef]);
}

function useBackupInterval(input: {
  readonly active: boolean;
  readonly intervalMs: number;
  readonly triggerBackup: () => Promise<void>;
}): void {
  const { active, intervalMs, triggerBackup } = input;
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      void triggerBackup();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [active, intervalMs, triggerBackup]);
}

export function useDraftBackupScheduler(
  options: UseDraftBackupSchedulerOptions,
): UseDraftBackupSchedulerResult {
  const {
    enabled,
    hasUnsyncedChanges,
    inConflict,
    intervalMs = DRAFT_BACKUP_INTERVAL_MS,
    onBackup,
    onConflict,
    onReconnect,
  } = options;
  const [isOnline, setIsOnline] = useState<boolean>(readNavigatorOnline);
  const onReconnectRef = useRef(onReconnect);
  onReconnectRef.current = onReconnect;
  const trigger = useBackupTrigger({
    enabled,
    isOnline,
    inConflict,
    onBackup,
    onConflict,
  });

  useOnlineTracking(setIsOnline, onReconnectRef);

  useEffect(() => {
    if (inConflict) {
      trigger.setBackupStatus("paused-conflict");
    } else if (trigger.backupStatus === "paused-conflict") {
      trigger.setBackupStatus("idle");
    }
  }, [inConflict, trigger]);

  const active = enabled && hasUnsyncedChanges && !inConflict && isOnline;
  useBackupInterval({
    active,
    intervalMs,
    triggerBackup: trigger.triggerBackup,
  });

  return {
    backupStatus: trigger.backupStatus,
    lastBackupAt: trigger.lastBackupAt,
    isOnline,
    triggerBackup: trigger.triggerBackup,
  };
}
