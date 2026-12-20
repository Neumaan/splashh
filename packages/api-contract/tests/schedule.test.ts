import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  blockDraftSchema,
  blockPublishSchema,
  blockVisibilitySchema,
  formatScheduleForZone,
  isValidTimeZone,
  parseScheduleInstant,
} from "../index";

/**
 * Behaviours under test — D237 schedule conversion and visibility validation
 * (T06.10):
 *
 * 1. `parseScheduleInstant` accepts absolute `Z`/offset instants and local
 *    creator-zone date-times, resolves them to canonical UTC instants using
 *    the explicit formatting locale, and preserves the trimmed creator zone.
 * 2. Nonexistent local times (DST spring gaps) are rejected; ambiguous
 *    overlap times require an explicit offset; invalid input and zones are
 *    rejected.
 * 3. `formatScheduleForZone` renders a stored instant as a local editing value
 *    and leaves unparseable input unchanged.
 * 4. `blockVisibilitySchema` preserves the optional creator zone and rejects
 *    reversed or zero-duration windows while keeping expired windows valid.
 */

const NEW_YORK = "America/New_York";

describe("parseScheduleInstant — absolute and creator-zone conversion (D237)", () => {
  it("converts Z instants to canonical UTC and preserves the creator zone", () => {
    expect(parseScheduleInstant("2027-03-01T12:00:00Z", NEW_YORK)).toEqual({
      ok: true,
      instant: "2027-03-01T12:00:00.000Z",
      timeZone: NEW_YORK,
    });
  });

  it("converts explicit numeric offsets to the same UTC instant", () => {
    expect(
      parseScheduleInstant("2027-03-01T14:00:00+02:00", "Asia/Kolkata"),
    ).toEqual({
      ok: true,
      instant: "2027-03-01T12:00:00.000Z",
      timeZone: "Asia/Kolkata",
    });
    expect(
      parseScheduleInstant("2027-03-01T07:00:00-05:00", "Europe/Berlin"),
    ).toEqual({
      ok: true,
      instant: "2027-03-01T12:00:00.000Z",
      timeZone: "Europe/Berlin",
    });
    expect(parseScheduleInstant("2027-03-01T12:00:00.250Z", "UTC")).toEqual({
      ok: true,
      instant: "2027-03-01T12:00:00.250Z",
      timeZone: "UTC",
    });
  });

  it("resolves local creator-zone times with the zone's offset and DST rules", () => {
    expect(parseScheduleInstant("2027-03-01T09:00", NEW_YORK)).toEqual({
      ok: true,
      instant: "2027-03-01T14:00:00.000Z",
      timeZone: NEW_YORK,
    });
    expect(parseScheduleInstant("2027-07-01T09:00", NEW_YORK)).toEqual({
      ok: true,
      instant: "2027-07-01T13:00:00.000Z",
      timeZone: NEW_YORK,
    });
    expect(parseScheduleInstant("2027-03-01T17:30", "Asia/Kolkata")).toEqual({
      ok: true,
      instant: "2027-03-01T12:00:00.000Z",
      timeZone: "Asia/Kolkata",
    });
    expect(parseScheduleInstant("2027-03-01T09:00:30", NEW_YORK)).toEqual({
      ok: true,
      instant: "2027-03-01T14:00:30.000Z",
      timeZone: NEW_YORK,
    });
  });

  it("trims the input and zone and preserves the original zone spelling", () => {
    expect(
      parseScheduleInstant(" 2027-03-01T12:00:00Z ", " Asia/Calcutta "),
    ).toEqual({
      ok: true,
      instant: "2027-03-01T12:00:00.000Z",
      timeZone: "Asia/Calcutta",
    });
  });

  it("validates IANA time zones and rejects invalid identifiers", () => {
    expect(isValidTimeZone("America/New_York")).toBe(true);
    expect(isValidTimeZone(" UTC ")).toBe(true);
    expect(isValidTimeZone("Not/AZone")).toBe(false);
    expect(isValidTimeZone("+05:00")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });

  it.each([
    "   ",
    "not-a-date",
    "2027-02-29T09:00",
    "2027-13-01T09:00",
    "2027-03-01T24:00",
    "2027-03-01T09:60",
    "2027-03-01T09:00:60",
    "2027-03-01T09:00.5",
    "2027-03-01T09:00:00.",
    "2027-03-01T09:00:00.1234",
    "2027-03-01 09:00",
    "2027-03-01T09:00+15:00",
    "2027-03-01T09:00+14:01",
    "2027-03-01T09:00+05:60",
    "2027-03-01T09:00Z+02:00",
    "a".repeat(65),
  ])("rejects malformed instant %s", (raw) => {
    expect(parseScheduleInstant(raw, NEW_YORK)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it.each(["", "Not/AZone", "+05:00", "a".repeat(101)])(
    "rejects invalid creator zone %j even for absolute instants",
    (timeZone) => {
      expect(parseScheduleInstant("2027-03-01T12:00:00Z", timeZone)).toEqual({
        ok: false,
        reason: "invalid",
      });
    },
  );

  it("accepts a real leap day and the offset extremum", () => {
    expect(parseScheduleInstant("2028-02-29T09:00", NEW_YORK)).toEqual({
      ok: true,
      instant: "2028-02-29T14:00:00.000Z",
      timeZone: NEW_YORK,
    });
    expect(parseScheduleInstant("2027-03-01T14:00:00+14:00", "UTC")).toEqual({
      ok: true,
      instant: "2027-03-01T00:00:00.000Z",
      timeZone: "UTC",
    });
  });
});

describe("parseScheduleInstant — DST gaps and overlaps (D237)", () => {
  it("rejects a nonexistent New York spring-gap time and accepts its neighbours", () => {
    expect(parseScheduleInstant("2027-03-14T02:30", NEW_YORK)).toEqual({
      ok: false,
      reason: "nonexistent",
    });
    expect(parseScheduleInstant("2027-03-14T01:59", NEW_YORK)).toEqual({
      ok: true,
      instant: "2027-03-14T06:59:00.000Z",
      timeZone: NEW_YORK,
    });
    expect(parseScheduleInstant("2027-03-14T03:00", NEW_YORK)).toEqual({
      ok: true,
      instant: "2027-03-14T07:00:00.000Z",
      timeZone: NEW_YORK,
    });
  });

  it("asks for an explicit offset on a New York fall overlap", () => {
    expect(parseScheduleInstant("2027-11-07T01:30", NEW_YORK)).toEqual({
      ok: false,
      reason: "ambiguous",
    });
    expect(parseScheduleInstant("2027-11-07T01:30-04:00", NEW_YORK)).toEqual({
      ok: true,
      instant: "2027-11-07T05:30:00.000Z",
      timeZone: NEW_YORK,
    });
    expect(parseScheduleInstant("2027-11-07T01:30-05:00", NEW_YORK)).toEqual({
      ok: true,
      instant: "2027-11-07T06:30:00.000Z",
      timeZone: NEW_YORK,
    });
  });

  it("applies the same gap and overlap rules in Europe/Berlin", () => {
    expect(parseScheduleInstant("2027-03-28T02:30", "Europe/Berlin")).toEqual({
      ok: false,
      reason: "nonexistent",
    });
    expect(parseScheduleInstant("2027-10-31T02:30", "Europe/Berlin")).toEqual({
      ok: false,
      reason: "ambiguous",
    });
  });

  it("handles half-hour DST transitions in Australia/Lord_Howe", () => {
    expect(
      parseScheduleInstant("2027-10-03T02:15", "Australia/Lord_Howe"),
    ).toEqual({ ok: false, reason: "nonexistent" });
    expect(
      parseScheduleInstant("2027-04-04T01:45", "Australia/Lord_Howe"),
    ).toEqual({ ok: false, reason: "ambiguous" });
  });
});

describe("formatScheduleForZone — creator-zone editing value (D237)", () => {
  it("formats stored instants as local date-times in the requested zone", () => {
    expect(formatScheduleForZone("2027-03-01T14:00:00.000Z", NEW_YORK)).toBe(
      "2027-03-01T09:00",
    );
    expect(formatScheduleForZone("2027-07-01T13:00:00.000Z", NEW_YORK)).toBe(
      "2027-07-01T09:00",
    );
    expect(
      formatScheduleForZone("2027-03-01T12:00:00.000Z", "Asia/Kolkata"),
    ).toBe("2027-03-01T17:30");
    expect(formatScheduleForZone("2027-03-01T05:00:00.000Z", NEW_YORK)).toBe(
      "2027-03-01T00:00",
    );
  });

  it("preserves sub-minute precision when formatting stored instants", () => {
    expect(formatScheduleForZone("2027-03-01T14:00:30.000Z", NEW_YORK)).toBe(
      "2027-03-01T09:00:30",
    );
    expect(formatScheduleForZone("2027-03-01T14:00:30.500Z", NEW_YORK)).toBe(
      "2027-03-01T09:00:30.500",
    );
    expect(formatScheduleForZone("2027-03-01T14:00:00.005Z", NEW_YORK)).toBe(
      "2027-03-01T09:00:00.005",
    );
    const parsed = parseScheduleInstant("2027-03-01T09:00:30.500", NEW_YORK);
    expect(parsed).toEqual({
      ok: true,
      instant: "2027-03-01T14:00:30.500Z",
      timeZone: NEW_YORK,
    });
  });

  it("leaves unparseable instants and invalid zones unchanged", () => {
    expect(formatScheduleForZone("not-a-date", NEW_YORK)).toBe("not-a-date");
    expect(formatScheduleForZone("2027-03-01T14:00:00.000Z", "Not/AZone")).toBe(
      "2027-03-01T14:00:00.000Z",
    );
  });

  it("changing the account zone preserves the stored instant", () => {
    const stored = parseScheduleInstant("2027-03-01T09:00", NEW_YORK);
    expect(stored).toEqual({
      ok: true,
      instant: "2027-03-01T14:00:00.000Z",
      timeZone: NEW_YORK,
    });
    if (!stored.ok) {
      return;
    }
    const berlinLocal = formatScheduleForZone(stored.instant, "Europe/Berlin");
    expect(berlinLocal).toBe("2027-03-01T15:00");
    expect(parseScheduleInstant(berlinLocal, "Europe/Berlin")).toEqual({
      ok: true,
      instant: stored.instant,
      timeZone: "Europe/Berlin",
    });
  });
});

const PROPERTY_ZONES = [
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Kathmandu",
  "Australia/Sydney",
  "Australia/Lord_Howe",
  "Pacific/Auckland",
  "Africa/Cairo",
] as const;

const MINUTE_MS = 60_000;
const FIRST_MINUTE = Date.UTC(2027, 0, 1) / MINUTE_MS;
const LAST_MINUTE = Date.UTC(2028, 11, 31, 23, 59) / MINUTE_MS;
const minuteAlignedInstant = fc
  .integer({ min: FIRST_MINUTE, max: LAST_MINUTE })
  .map((minute) => new Date(minute * MINUTE_MS).toISOString());
const FIRST_INSTANT_MS = Date.UTC(2027, 0, 1);
const LAST_INSTANT_MS = Date.UTC(2028, 11, 31, 23, 59, 59, 999);
const preciseInstant = fc
  .integer({ min: FIRST_INSTANT_MS, max: LAST_INSTANT_MS })
  .map((instantMs) => new Date(instantMs).toISOString());

describe("schedule conversion — properties (D237)", () => {
  it("round-trips any stored instant through a zone unless the local time is ambiguous", () => {
    fc.assert(
      fc.property(
        preciseInstant,
        fc.constantFrom(...PROPERTY_ZONES),
        (instant, zone) => {
          const local = formatScheduleForZone(instant, zone);
          expect(local).toMatch(
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{3})?)?$/u,
          );
          const parsed = parseScheduleInstant(local, zone);
          if (parsed.ok) {
            expect(parsed.instant).toBe(instant);
            expect(parsed.timeZone).toBe(zone);
          } else {
            expect(parsed.reason).toBe("ambiguous");
          }
        },
      ),
    );
  });

  it("converts absolute offset instants independently of the creator zone", () => {
    fc.assert(
      fc.property(
        minuteAlignedInstant,
        fc.integer({ min: -56, max: 56 }),
        fc.constantFrom(...PROPERTY_ZONES),
        (instant, quarterHours, zone) => {
          const offsetMinutes = quarterHours * 15;
          const shifted = new Date(
            Date.parse(instant) + offsetMinutes * MINUTE_MS,
          )
            .toISOString()
            .slice(0, 19);
          const absolute = Math.abs(offsetMinutes);
          const hours = String(Math.floor(absolute / 60)).padStart(2, "0");
          const minutes = String(absolute % 60).padStart(2, "0");
          const sign = offsetMinutes < 0 ? "-" : "+";
          expect(
            parseScheduleInstant(`${shifted}${sign}${hours}:${minutes}`, zone),
          ).toEqual({ ok: true, instant, timeZone: zone });
        },
      ),
    );
  });
});

describe("blockVisibilitySchema — window and zone rules (D237)", () => {
  const BLOCK_ID = "01980300-0000-7000-8000-000000000001";

  function envelope(visibility: unknown): Record<string, unknown> {
    return {
      id: BLOCK_ID,
      placement: {},
      visibility,
      type: "divider",
      data: {},
    };
  }

  it("preserves a trimmed creator zone next to its window", () => {
    expect(
      blockVisibilitySchema.parse({
        hidden: false,
        pinned: true,
        startsAt: "2027-03-01T14:00:00Z",
        endsAt: "2027-03-01T15:00:00Z",
        timeZone: " America/New_York ",
      }),
    ).toEqual({
      hidden: false,
      pinned: true,
      startsAt: "2027-03-01T14:00:00Z",
      endsAt: "2027-03-01T15:00:00Z",
      timeZone: "America/New_York",
    });
  });

  it.each(["", "Not/AZone", "+05:00", "a".repeat(101)])(
    "rejects invalid visibility zone %j",
    (timeZone) => {
      expect(
        blockVisibilitySchema.safeParse({
          hidden: false,
          pinned: false,
          timeZone,
        }).success,
      ).toBe(false);
    },
  );

  it("rejects reversed and zero-duration windows with an endsAt issue", () => {
    const reversed = blockVisibilitySchema.safeParse({
      hidden: false,
      pinned: false,
      startsAt: "2027-03-01T15:00:00Z",
      endsAt: "2027-03-01T14:00:00Z",
    });
    expect(reversed.success).toBe(false);
    if (!reversed.success) {
      expect(reversed.error.issues[0]?.path).toEqual(["endsAt"]);
    }

    const zero = blockVisibilitySchema.safeParse({
      hidden: false,
      pinned: false,
      startsAt: "2027-03-01T14:00:00Z",
      endsAt: "2027-03-01T14:00:00Z",
    });
    expect(zero.success).toBe(false);
    if (!zero.success) {
      expect(zero.error.issues[0]?.path).toEqual(["endsAt"]);
    }
  });

  it("accepts open-ended windows and keeps expired windows valid for editing", () => {
    expect(
      blockVisibilitySchema.safeParse({
        hidden: false,
        pinned: false,
        startsAt: "2027-03-01T14:00:00Z",
      }).success,
    ).toBe(true);
    expect(
      blockVisibilitySchema.safeParse({
        hidden: false,
        pinned: false,
        endsAt: "2027-03-01T14:00:00Z",
      }).success,
    ).toBe(true);

    const expired = {
      hidden: false,
      pinned: false,
      startsAt: "2020-01-01T00:00:00Z",
      endsAt: "2020-01-02T00:00:00Z",
      timeZone: "Europe/Berlin",
    };
    expect(blockVisibilitySchema.safeParse(expired).success).toBe(true);
    const parsedDraft = envelope(expired);
    expect(blockPublishSchema.safeParse(parsedDraft).success).toBe(true);
    expect(blockDraftSchema.safeParse(parsedDraft).success).toBe(true);
    expect(formatScheduleForZone(expired.startsAt, expired.timeZone)).toBe(
      "2020-01-01T01:00",
    );
  });

  it("keeps the original schedule zone and instant when the account zone changes", () => {
    const start = parseScheduleInstant("2027-03-01T09:00", NEW_YORK);
    const end = parseScheduleInstant("2027-03-01T10:00", NEW_YORK);
    if (!start.ok || !end.ok) {
      throw new Error("fixture schedule did not resolve");
    }
    const parsed = blockVisibilitySchema.parse({
      startsAt: start.instant,
      endsAt: end.instant,
      timeZone: start.timeZone,
    });
    expect(parsed).toEqual({
      hidden: false,
      pinned: false,
      startsAt: "2027-03-01T14:00:00.000Z",
      endsAt: "2027-03-01T15:00:00.000Z",
      timeZone: NEW_YORK,
    });
    if (parsed.startsAt === undefined || parsed.timeZone === undefined) {
      throw new Error("expected a stored window and zone");
    }
    expect(formatScheduleForZone(parsed.startsAt, parsed.timeZone)).toBe(
      "2027-03-01T09:00",
    );
    expect(formatScheduleForZone(parsed.startsAt, "Europe/Berlin")).toBe(
      "2027-03-01T15:00",
    );
  });

  it("applies the window rule to both draft and publish envelopes", () => {
    const reversed = envelope({
      hidden: false,
      pinned: false,
      startsAt: "2027-03-01T15:00:00Z",
      endsAt: "2027-03-01T14:00:00Z",
    });
    const published = blockPublishSchema.safeParse(reversed);
    expect(published.success).toBe(false);
    if (!published.success) {
      expect(published.error.issues[0]?.path).toEqual(["visibility", "endsAt"]);
    }
    expect(blockDraftSchema.safeParse(reversed).success).toBe(false);

    const unknownZoneKey = envelope({
      hidden: false,
      pinned: false,
      timezone: "Europe/Berlin",
    });
    expect(blockPublishSchema.safeParse(unknownZoneKey).success).toBe(false);
    expect(blockDraftSchema.safeParse(unknownZoneKey).success).toBe(false);
  });
});
