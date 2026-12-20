import {
  formatScheduleForZone as formatScheduleForZoneInContract,
  parseScheduleInstant as parseScheduleInstantInContract,
  type ScheduleParseFailure,
} from "@saas/api-contract";

/**
 * Editor schedule entry parsing (D237, T06.03, T06.10): delegates the
 * time-zone/DST rules to the shared contract owner so the editor and API never
 * keep two implementations. The local result keeps the editor's legacy shape
 * (no zone echo); callers that persist visibility read the zone alongside the
 * field.
 */

export type { ScheduleParseFailure };

export type ScheduleParseResult =
  | { readonly ok: true; readonly instant: string }
  | { readonly ok: false; readonly reason: ScheduleParseFailure };

/**
 * Parses a creator-entered schedule value into a canonical UTC instant using
 * the shared contract conversion.
 */
export function parseScheduleInstant(
  raw: string,
  timeZone: string,
): ScheduleParseResult {
  const parsed = parseScheduleInstantInContract(raw, timeZone);
  return parsed.ok
    ? { ok: true, instant: parsed.instant }
    : { ok: false, reason: parsed.reason };
}

/**
 * Formats a stored UTC instant in the creator time zone using the shared
 * contract conversion.
 */
export function formatScheduleForZone(
  instant: string,
  timeZone: string,
): string {
  return formatScheduleForZoneInContract(instant, timeZone);
}
