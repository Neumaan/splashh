import { describe, expect, it } from "vitest";

import {
  formatScheduleForZone,
  parseScheduleInstant,
} from "../src/editor/schedule";

/**
 * Behaviors under test — schedule entry semantics (D237, T06.03): schedules
 * are absolute instants entered in the creator's named time zone. UTC and
 * numeric-offset instants are accepted verbatim; local date-times resolve in
 * the creator zone, rejecting nonexistent DST-gap times and asking for an
 * offset on DST-overlap times. Full timezone/DST ownership remains T06.10.
 */
describe("parseScheduleInstant (D237)", () => {
  it("accepts UTC and numeric-offset instants as absolute instants", () => {
    expect(
      parseScheduleInstant("2026-07-15T13:30:00Z", "America/New_York"),
    ).toStrictEqual({
      ok: true,
      instant: "2026-07-15T13:30:00.000Z",
    });
    expect(
      parseScheduleInstant("2026-01-15T09:30-05:00", "Asia/Tokyo"),
    ).toStrictEqual({ ok: true, instant: "2026-01-15T14:30:00.000Z" });
  });

  it("resolves a local date-time in the creator's named time zone", () => {
    expect(
      parseScheduleInstant("2026-07-15T09:30", "America/New_York"),
    ).toStrictEqual({ ok: true, instant: "2026-07-15T13:30:00.000Z" });
    expect(
      parseScheduleInstant("2026-01-15T09:30", "America/New_York"),
    ).toStrictEqual({ ok: true, instant: "2026-01-15T14:30:00.000Z" });
    expect(parseScheduleInstant("2026-07-15T09:30", "UTC")).toStrictEqual({
      ok: true,
      instant: "2026-07-15T09:30:00.000Z",
    });
  });

  it("rejects a nonexistent local time in the DST spring-forward gap", () => {
    expect(
      parseScheduleInstant("2026-03-08T02:30", "America/New_York"),
    ).toStrictEqual({ ok: false, reason: "nonexistent" });
  });

  it("asks for an offset on an ambiguous local time in the DST fall-back overlap", () => {
    expect(
      parseScheduleInstant("2026-11-01T01:30", "America/New_York"),
    ).toStrictEqual({ ok: false, reason: "ambiguous" });
    expect(
      parseScheduleInstant("2026-11-01T01:30-04:00", "America/New_York"),
    ).toStrictEqual({ ok: true, instant: "2026-11-01T05:30:00.000Z" });
  });

  it.each([
    "",
    "   ",
    "not-a-date",
    "2026-02-30T10:00",
    "2026-13-01T10:00",
    "2026-07-15T25:00",
    "2026-07-15",
    "2026-07-15T10:00+25:00",
  ])("rejects invalid input %j", (raw) => {
    expect(parseScheduleInstant(raw, "UTC")).toStrictEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("rejects an unknown time zone rather than guessing", () => {
    expect(parseScheduleInstant("2026-07-15T09:30", "Not/AZone")).toStrictEqual(
      { ok: false, reason: "invalid" },
    );
  });
});

describe("formatScheduleForZone (D237)", () => {
  it("formats a stored UTC instant in the creator time zone", () => {
    expect(
      formatScheduleForZone("2026-07-15T13:30:00.000Z", "America/New_York"),
    ).toBe("2026-07-15T09:30");
    expect(
      formatScheduleForZone("2026-01-15T14:30:00.000Z", "America/New_York"),
    ).toBe("2026-01-15T09:30");
  });

  it("returns unparseable input unchanged", () => {
    expect(formatScheduleForZone("not-an-instant", "UTC")).toBe(
      "not-an-instant",
    );
  });
});
