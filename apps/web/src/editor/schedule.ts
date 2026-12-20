/**
 * Schedule entry parsing (D237, T06.03): schedules are absolute instants
 * entered in the creator's named time zone. A `Z` or numeric-offset timestamp
 * is accepted as an absolute instant; a local date-time is resolved against
 * the creator's IANA time zone, rejecting nonexistent local times and asking
 * for an offset on a DST overlap. Full time-zone/DST ownership remains T06.10.
 */

export type ScheduleParseFailure = "invalid" | "nonexistent" | "ambiguous";

export type ScheduleParseResult =
  | { readonly ok: true; readonly instant: string }
  | { readonly ok: false; readonly reason: ScheduleParseFailure };

interface DateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

const DATE_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.(\d{1,3}))?$/;
const OFFSET_PATTERN = /(Z|[+-]\d{2}:\d{2})$/;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MS_PER_MINUTE = SECONDS_PER_MINUTE * MS_PER_SECOND;
const MONTHS_PER_YEAR = 12;
const MAX_DAY_OF_MONTH = 31;
const MAX_HOUR = 23;
const MAX_MINUTE = 59;
const MAX_SECOND = 59;
const MAX_OFFSET_HOURS = 14;
const OFFSET_HOURS_START = 1;
const OFFSET_HOURS_END = 3;
const OFFSET_MINUTES_START = 4;
const OFFSET_MINUTES_END = 6;
const PAD_WIDTH = 2;
const PARTS_PER_DATE = 6;
const MS_PER_HOUR = MINUTES_PER_HOUR * MS_PER_MINUTE;
const HALF_DAY_HOURS = 12;
const HOURS_PER_DAY = 24;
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

function pad2(value: number): string {
  return String(value).padStart(PAD_WIDTH, "0");
}

function parseDateValues(match: RegExpExecArray): number[] {
  return match.slice(1).map((part) => {
    const parsed = Number.parseInt(part, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  });
}

function validRanges(values: readonly number[]): boolean {
  const [, month, day, hour, minute, second] = values;
  return (
    month !== undefined &&
    day !== undefined &&
    hour !== undefined &&
    minute !== undefined &&
    second !== undefined &&
    month >= 1 &&
    month <= MONTHS_PER_YEAR &&
    day >= 1 &&
    day <= MAX_DAY_OF_MONTH &&
    hour <= MAX_HOUR &&
    minute <= MAX_MINUTE &&
    second <= MAX_SECOND
  );
}

function validCalendarDate(values: readonly number[]): boolean {
  const [year, month, day] = values;
  if (year === undefined || month === undefined || day === undefined) {
    return false;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function parseLocalParts(raw: string): DateParts | undefined {
  const body = raw.replace(OFFSET_PATTERN, "");
  const match = DATE_TIME_PATTERN.exec(body);
  if (match === null) {
    return undefined;
  }
  const values = parseDateValues(match);
  if (values.length < PARTS_PER_DATE) {
    return undefined;
  }
  if (!validRanges(values) || !validCalendarDate(values)) {
    return undefined;
  }
  const [year, month, day, hour, minute, second] = values;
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
}

function parseOffset(raw: string): number | undefined {
  const match = OFFSET_PATTERN.exec(raw);
  if (match === null) {
    return undefined;
  }
  const token = match[1] ?? "";
  if (token === "Z") {
    return 0;
  }
  if (token === "") {
    return undefined;
  }
  const sign = token.startsWith("-") ? -1 : 1;
  const hours = Number.parseInt(
    token.slice(OFFSET_HOURS_START, OFFSET_HOURS_END),
    10,
  );
  const minutes = Number.parseInt(
    token.slice(OFFSET_MINUTES_START, OFFSET_MINUTES_END),
    10,
  );
  if (hours > MAX_OFFSET_HOURS || minutes > MAX_MINUTE) {
    return undefined;
  }
  return sign * (hours * MINUTES_PER_HOUR + minutes) * MS_PER_MINUTE;
}

function absoluteInstant(raw: string): string | undefined {
  if (!OFFSET_PATTERN.test(raw)) {
    return undefined;
  }
  const parts = parseLocalParts(raw);
  const offset = parseOffset(raw);
  if (parts === undefined || offset === undefined) {
    return undefined;
  }
  const ms =
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    ) - offset;
  return new Date(ms).toISOString();
}

function zonedParts(dateMs: number, timeZone: string): DateParts | undefined {
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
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

function sameParts(left: DateParts, right: DateParts): boolean {
  return (
    left.year === right.year &&
    left.month === right.month &&
    left.day === right.day &&
    left.hour === right.hour &&
    left.minute === right.minute &&
    left.second === right.second
  );
}

function asUtcMs(parts: DateParts): number {
  return Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
}

function candidateOffsets(
  guess: number,
  timeZone: string,
): number[] | undefined {
  const offsets = new Set<number>();
  for (const hours of PROBE_HOURS) {
    const probe = guess + hours * MS_PER_HOUR;
    const probeParts = zonedParts(probe, timeZone);
    if (probeParts === undefined) {
      return undefined;
    }
    offsets.add(asUtcMs(probeParts) - probe);
  }
  return [...offsets];
}

function localInstant(parts: DateParts, timeZone: string): ScheduleParseResult {
  const guess = asUtcMs(parts);
  const offsets = candidateOffsets(guess, timeZone);
  if (offsets === undefined) {
    return { ok: false, reason: "invalid" };
  }
  const candidates: number[] = [];
  for (const offset of offsets) {
    const candidate = guess - offset;
    const candidateParts = zonedParts(candidate, timeZone);
    if (
      candidateParts !== undefined &&
      sameParts(candidateParts, parts) &&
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
    return { ok: true, instant: new Date(only).toISOString() };
  }
  return { ok: false, reason: "nonexistent" };
}

/**
 * Parses a creator-entered schedule value into a canonical UTC instant.
 */
export function parseScheduleInstant(
  raw: string,
  timeZone: string,
): ScheduleParseResult {
  const value = raw.trim();
  if (value.length === 0) {
    return { ok: false, reason: "invalid" };
  }
  if (OFFSET_PATTERN.test(value)) {
    const instant = absoluteInstant(value);
    return instant === undefined
      ? { ok: false, reason: "invalid" }
      : { ok: true, instant };
  }
  const parts = parseLocalParts(value);
  if (parts === undefined) {
    return { ok: false, reason: "invalid" };
  }
  return localInstant(parts, timeZone);
}

/** Formats a stored UTC instant in the creator time zone for editing. */
export function formatScheduleForZone(
  instant: string,
  timeZone: string,
): string {
  const ms = Date.parse(instant);
  if (Number.isNaN(ms)) {
    return instant;
  }
  const parts = zonedParts(ms, timeZone);
  if (parts === undefined) {
    return instant;
  }
  return `${String(parts.year)}-${pad2(parts.month)}-${pad2(parts.day)}T${pad2(parts.hour)}:${pad2(parts.minute)}`;
}
