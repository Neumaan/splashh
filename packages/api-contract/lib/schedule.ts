import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";

/**
 * Schedule conversion for D237 (T06.10): one-off schedules use absolute
 * instants entered in the creator's named time zone. A start is inclusive and
 * an end is exclusive. Local date-times resolve against the creator's IANA
 * zone using the explicit formatting locale, never the host locale; stored
 * instants stay UTC and keep the creator's original zone spelling so changing
 * the account zone never shifts a schedule.
 */

export type ScheduleParseFailure = "invalid" | "nonexistent" | "ambiguous";

export type ScheduleParseResult =
  | {
      readonly ok: true;
      readonly instant: string;
      readonly timeZone: string;
    }
  | { readonly ok: false; readonly reason: ScheduleParseFailure };

const DATE_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/u;
const OFFSET_PATTERN = /(Z|[+-]\d{2}:\d{2})$/u;
const OFFSET_TOKEN_PATTERN = /^([+-])(\d{2}):(\d{2})$/u;

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MS_PER_MINUTE = SECONDS_PER_MINUTE * MS_PER_SECOND;
const MS_PER_HOUR = MINUTES_PER_HOUR * MS_PER_MINUTE;
const HOURS_PER_DAY = 24;
const HALF_DAY_HOURS = 12;
const EXTREME_PROBE_HOURS = 36;
const PROBE_HOURS = [
  -EXTREME_PROBE_HOURS,
  -HOURS_PER_DAY,
  -HALF_DAY_HOURS,
  0,
  HALF_DAY_HOURS,
  HOURS_PER_DAY,
  EXTREME_PROBE_HOURS,
] as const;
const MAX_OFFSET_HOURS = 14;
const MAX_OFFSET_MINUTES = MAX_OFFSET_HOURS * MINUTES_PER_HOUR;
const MAX_HOUR = 23;
const MAX_MINUTE = 59;
const MAX_SECOND = 59;
const MONTHS_PER_YEAR = 12;
const MAX_DAY_OF_MONTH = 31;
const PAD_WIDTH = 2;
const YEAR_DIGITS = 4;
const FRACTION_DIGITS = 3;

interface DateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  readonly millisecond: number;
}

function pad2(value: number): string {
  return String(value).padStart(PAD_WIDTH, "0");
}

/**
 * True for a bounded, non-empty IANA zone that `Intl` resolves with the
 * explicit formatting locale. Offset identifiers such as `+05:00` are not
 * named zones and are rejected (D237).
 */
export function isValidTimeZone(value: string): boolean {
  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > limits.schedule.timeZoneMaxChars
  ) {
    return false;
  }
  if (trimmed.startsWith("+") || trimmed.startsWith("-")) {
    return false;
  }
  try {
    new Intl.DateTimeFormat(site.languages.formattingLocale, {
      timeZone: trimmed,
    }).format(0);
    return true;
  } catch {
    return false;
  }
}

function utcMsOf(parts: DateParts): number {
  const date = new Date(0);
  date.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  date.setUTCHours(parts.hour, parts.minute, parts.second, parts.millisecond);
  return date.getTime();
}

function utcMsOfWholeSeconds(parts: DateParts): number {
  return utcMsOf({ ...parts, millisecond: 0 });
}

function isCalendarDate(year: number, month: number, day: number): boolean {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isValidLocalParts(parts: DateParts): boolean {
  if (
    parts.year < 1 ||
    parts.month < 1 ||
    parts.month > MONTHS_PER_YEAR ||
    parts.day < 1 ||
    parts.day > MAX_DAY_OF_MONTH ||
    parts.hour > MAX_HOUR ||
    parts.minute > MAX_MINUTE ||
    parts.second > MAX_SECOND
  ) {
    return false;
  }
  return isCalendarDate(parts.year, parts.month, parts.day);
}

function parseLocalParts(body: string): DateParts | undefined {
  const match = DATE_TIME_PATTERN.exec(body);
  if (match === null) {
    return undefined;
  }
  const [
    ,
    yearText,
    monthText,
    dayText,
    hourText,
    minuteText,
    secondText,
    fraction,
  ] = match;
  if (
    yearText === undefined ||
    monthText === undefined ||
    dayText === undefined ||
    hourText === undefined ||
    minuteText === undefined
  ) {
    return undefined;
  }
  const millisecond =
    fraction === undefined
      ? 0
      : Number.parseInt(fraction.padEnd(FRACTION_DIGITS, "0"), 10);
  const parts: DateParts = {
    year: Number.parseInt(yearText, 10),
    month: Number.parseInt(monthText, 10),
    day: Number.parseInt(dayText, 10),
    hour: Number.parseInt(hourText, 10),
    minute: Number.parseInt(minuteText, 10),
    second: secondText === undefined ? 0 : Number.parseInt(secondText, 10),
    millisecond,
  };
  return isValidLocalParts(parts) ? parts : undefined;
}

function parseOffset(token: string): number | undefined {
  if (token === "Z") {
    return 0;
  }
  const match = OFFSET_TOKEN_PATTERN.exec(token);
  if (match === null) {
    return undefined;
  }
  const [, sign, hoursText, minutesText] = match;
  if (
    sign === undefined ||
    hoursText === undefined ||
    minutesText === undefined
  ) {
    return undefined;
  }
  const hours = Number.parseInt(hoursText, 10);
  const minutes = Number.parseInt(minutesText, 10);
  const totalMinutes = hours * MINUTES_PER_HOUR + minutes;
  if (minutes > MAX_MINUTE || totalMinutes > MAX_OFFSET_MINUTES) {
    return undefined;
  }
  const direction = sign === "-" ? -1 : 1;
  return direction * totalMinutes * MS_PER_MINUTE;
}

function absoluteInstant(value: string): string | undefined {
  const match = OFFSET_PATTERN.exec(value);
  if (match === null || match[1] === undefined) {
    return undefined;
  }
  const body = value.slice(0, value.length - match[1].length);
  const parts = parseLocalParts(body);
  const offset = parseOffset(match[1]);
  if (parts === undefined || offset === undefined) {
    return undefined;
  }
  return new Date(utcMsOf(parts) - offset).toISOString();
}

function zonedParts(
  dateMs: number,
  timeZone: string,
): Omit<DateParts, "millisecond"> | undefined {
  try {
    const formatter = new Intl.DateTimeFormat(site.languages.formattingLocale, {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    const values: Record<string, number> = {};
    for (const part of formatter.formatToParts(new Date(dateMs))) {
      if (part.type !== "literal" && part.type !== "dayPeriod") {
        values[part.type] = Number.parseInt(part.value, 10);
      }
    }
    const { year, month, day, hour, minute, second } = values;
    if (
      year === undefined ||
      month === undefined ||
      day === undefined ||
      hour === undefined ||
      minute === undefined ||
      second === undefined
    ) {
      return undefined;
    }
    return { year, month, day, hour, minute, second };
  } catch {
    return undefined;
  }
}

function sameLocalParts(
  left: Omit<DateParts, "millisecond">,
  right: Omit<DateParts, "millisecond">,
): boolean {
  return (
    left.year === right.year &&
    left.month === right.month &&
    left.day === right.day &&
    left.hour === right.hour &&
    left.minute === right.minute &&
    left.second === right.second
  );
}

function candidateOffsets(
  wholeSecondGuess: number,
  timeZone: string,
): number[] | undefined {
  const offsets = new Set<number>();
  for (const hours of PROBE_HOURS) {
    const probe = wholeSecondGuess + hours * MS_PER_HOUR;
    const probeParts = zonedParts(probe, timeZone);
    if (probeParts === undefined) {
      return undefined;
    }
    offsets.add(utcMsOfWholeSeconds({ ...probeParts, millisecond: 0 }) - probe);
  }
  return [...offsets];
}

function localInstant(parts: DateParts, timeZone: string): ScheduleParseResult {
  const guess = utcMsOf(parts);
  const offsets = candidateOffsets(utcMsOfWholeSeconds(parts), timeZone);
  if (offsets === undefined) {
    return { ok: false, reason: "invalid" };
  }
  const candidates: number[] = [];
  for (const offset of offsets) {
    const candidate = guess - offset;
    const candidateParts = zonedParts(candidate, timeZone);
    if (
      candidateParts !== undefined &&
      sameLocalParts(candidateParts, parts) &&
      !candidates.includes(candidate)
    ) {
      candidates.push(candidate);
    }
  }
  if (candidates.length > 1) {
    return { ok: false, reason: "ambiguous" };
  }
  const [only] = candidates;
  if (only !== undefined) {
    return {
      ok: true,
      instant: new Date(only).toISOString(),
      timeZone,
    };
  }
  return { ok: false, reason: "nonexistent" };
}

/**
 * Parses a creator-entered schedule value into a canonical UTC instant.
 * Absolute `Z`/offset ISO timestamps convert directly; local date-times are
 * resolved in the creator's named IANA zone.
 */
export function parseScheduleInstant(
  raw: string,
  timeZone: string,
): ScheduleParseResult {
  const zone = timeZone.trim();
  if (
    raw.length > limits.schedule.inputMaxChars ||
    zone.length === 0 ||
    zone.length > limits.schedule.timeZoneMaxChars ||
    !isValidTimeZone(zone)
  ) {
    return { ok: false, reason: "invalid" };
  }
  const value = raw.trim();
  if (value.length === 0) {
    return { ok: false, reason: "invalid" };
  }
  if (OFFSET_PATTERN.test(value)) {
    const instant = absoluteInstant(value);
    return instant === undefined
      ? { ok: false, reason: "invalid" }
      : { ok: true, instant, timeZone: zone };
  }
  const parts = parseLocalParts(value);
  if (parts === undefined) {
    return { ok: false, reason: "invalid" };
  }
  return localInstant(parts, zone);
}

function formatEditingValue(
  parts: Omit<DateParts, "millisecond">,
  millisecond: number,
): string {
  const year = String(parts.year).padStart(YEAR_DIGITS, "0");
  const minuteValue = `${year}-${pad2(parts.month)}-${pad2(parts.day)}T${pad2(parts.hour)}:${pad2(parts.minute)}`;
  if (parts.second === 0 && millisecond === 0) {
    return minuteValue;
  }
  const secondValue = `${minuteValue}:${pad2(parts.second)}`;
  if (millisecond === 0) {
    return secondValue;
  }
  return `${secondValue}.${String(millisecond).padStart(FRACTION_DIGITS, "0")}`;
}

/**
 * Formats a stored UTC instant as the creator-zone local editing value
 * `YYYY-MM-DDTHH:mm`, adding `:ss` and `.SSS` only when the stored instant has
 * sub-minute precision so an edit round trip is lossless. Unparseable instants
 * and invalid zones are returned unchanged so editing never loses the stored
 * value.
 */
export function formatScheduleForZone(
  instant: string,
  timeZone: string,
): string {
  const zone = timeZone.trim();
  const ms = Date.parse(instant);
  if (Number.isNaN(ms) || !isValidTimeZone(zone)) {
    return instant;
  }
  const millisecond = ((ms % MS_PER_SECOND) + MS_PER_SECOND) % MS_PER_SECOND;
  const parts = zonedParts(ms - millisecond, zone);
  if (parts === undefined) {
    return instant;
  }
  return formatEditingValue(parts, millisecond);
}
