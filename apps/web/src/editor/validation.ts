import type { PendingInputEntry } from "./working-copy";

/**
 * Shared validation helpers for the editor (D230, D232, D233). A draft can
 * hold incomplete blocks; Publish blocks it while pending invalid input exists
 * (D232); the full publish schema check arrives with T06.12.
 */

export function pendingEntry(
  pending: readonly PendingInputEntry[],
  blockId: string,
  field: string,
): PendingInputEntry | undefined {
  return pending.find(
    (entry) => entry.blockId === blockId && entry.field === field,
  );
}

export function pendingFieldValue(
  pending: readonly PendingInputEntry[],
  blockId: string,
  field: string,
): string | undefined {
  return pendingEntry(pending, blockId, field)?.value;
}
