/**
 * Behaviors under test — shared `Intl` and `date-fns` formatting helpers:
 *
 * 1. `createFormatters()` defaults to `site.languages.formattingLocale` (`en-US`) and `UTC`.
 * 2. `formatNumber` and `formatCurrency` format integers, decimals, percents, and USD amounts.
 * 3. `formatDate`, `formatTime`, and `formatDateTime` respect explicit IANA timezones
 *    consistently across server and client regardless of host timezone, and reject invalid dates.
 * 4. `formatRelativeTime` uses `date-fns` + `Intl.RelativeTimeFormat` across seconds, minutes,
 *    hours, days, months, and years (past and future).
 * 5. `formatList`, `formatPluralCategory`, `formatRegionName`, and `formatLanguageName`
 *    delegate cleanly to standard `Intl` APIs with the configured locale.
 * 6. Concurrent formatter instances with different locales/timezones do not interfere.
 */
import { describe, expect, it } from "vitest";

import { I18nError, createFormatters } from "../index";

describe("createFormatters", () => {
  it("defaults to en-US and UTC from policy", () => {
    const fmt = createFormatters();
    expect(fmt.locale).toBe("en-US");
    expect(fmt.timeZone).toBe("UTC");
  });

  it("formats numbers and currencies cleanly", () => {
    const fmt = createFormatters({ locale: "en-US" });
    expect(fmt.formatNumber(12480)).toBe("12,480");
    expect(
      fmt.formatNumber(0.313, { style: "percent", maximumFractionDigits: 1 }),
    ).toBe("31.3%");
    expect(fmt.formatCurrency(5, "USD")).toBe("$5.00");
    expect(fmt.formatCurrency(48, "USD", { maximumFractionDigits: 0 })).toBe(
      "$48",
    );
  });

  it("formats dates and times deterministically by explicit IANA timezone", () => {
    // 2026-12-15T01:30:00Z is Dec 14 8:30 PM in New York (-05:00) and Dec 15 7:00 AM in Kolkata (+05:30).
    const instant = "2026-12-15T01:30:00.000Z";
    const ny = createFormatters({
      locale: "en-US",
      timeZone: "America/New_York",
    });
    const kolkata = createFormatters({
      locale: "en-US",
      timeZone: "Asia/Kolkata",
    });

    expect(ny.formatDate(instant)).toBe("Dec 14, 2026");
    expect(ny.formatTime(instant)).toBe("8:30 PM");
    expect(kolkata.formatDate(instant)).toBe("Dec 15, 2026");
    expect(kolkata.formatTime(instant)).toBe("7:00 AM");
    expect(
      ny.formatDateTime(instant, { dateStyle: "short", timeStyle: "short" }),
    ).toBe("12/14/26, 8:30 PM");

    // Custom field options do not collide with default dateStyle/timeStyle.
    expect(
      ny.formatDate(instant, {
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
    ).toBe("December 14, 2026");
    expect(
      ny.formatTime(instant, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
    ).toBe("20:30");

    // Per-call timezone override works without mutating formatter state.
    expect(ny.formatDate(instant, { timeZone: "Asia/Tokyo" })).toBe(
      "Dec 15, 2026",
    );
    expect(ny.formatDate(instant)).toBe("Dec 14, 2026");

    // Explicit UTC vs America/New_York vs Asia/Kolkata parity for date+time.
    const utc = createFormatters({ locale: "en-US", timeZone: "UTC" });
    expect(utc.formatDateTime(instant)).toBe("Dec 15, 2026, 1:30 AM");
    expect(ny.formatDateTime(instant)).toBe("Dec 14, 2026, 8:30 PM");
    expect(kolkata.formatDateTime(instant)).toBe("Dec 15, 2026, 7:00 AM");
  });

  it("throws I18nError on invalid dates without leaking raw input", () => {
    const fmt = createFormatters();
    expect(() => fmt.formatDate("not-a-date-secret")).toThrow(I18nError);
    try {
      fmt.formatDate("not-a-date-secret");
    } catch (error) {
      expect(error).toBeInstanceOf(I18nError);
      if (error instanceof Error) {
        expect(error.message).not.toContain("not-a-date-secret");
      }
    }
  });

  it("formats relative times across units in past and future", () => {
    const fmt = createFormatters({ locale: "en-US" });
    const base = new Date("2026-12-14T12:00:00.000Z");

    expect(
      fmt.formatRelativeTime("2026-12-14T12:00:00.000Z", { baseDate: base }),
    ).toBe("now");
    expect(
      fmt.formatRelativeTime("2026-12-14T11:59:30.000Z", { baseDate: base }),
    ).toBe("30 seconds ago");
    expect(
      fmt.formatRelativeTime("2026-12-14T11:45:00.000Z", { baseDate: base }),
    ).toBe("15 minutes ago");
    expect(
      fmt.formatRelativeTime("2026-12-14T15:00:00.000Z", { baseDate: base }),
    ).toBe("in 3 hours");
    expect(
      fmt.formatRelativeTime("2026-12-13T12:00:00.000Z", { baseDate: base }),
    ).toBe("yesterday");
    expect(
      fmt.formatRelativeTime("2026-12-17T12:00:00.000Z", { baseDate: base }),
    ).toBe("in 3 days");
    expect(
      fmt.formatRelativeTime("2026-09-14T12:00:00.000Z", { baseDate: base }),
    ).toBe("3 months ago");
    expect(
      fmt.formatRelativeTime("2028-12-14T12:00:00.000Z", { baseDate: base }),
    ).toBe("in 2 years");
  });

  it("formats lists, plural categories, region names, and language names", () => {
    const fmt = createFormatters({ locale: "en-US" });

    expect(fmt.formatList(["Pages", "Newsletter", "Quizzes"])).toBe(
      "Pages, Newsletter, and Quizzes",
    );
    expect(fmt.formatList(["Email", "Google"], { type: "disjunction" })).toBe(
      "Email or Google",
    );

    expect(fmt.formatPluralCategory(0)).toBe("other");
    expect(fmt.formatPluralCategory(1)).toBe("one");
    expect(fmt.formatPluralCategory(2)).toBe("other");
    expect(fmt.formatPluralCategory(1, { type: "ordinal" })).toBe("one");
    expect(fmt.formatPluralCategory(2, { type: "ordinal" })).toBe("two");
    expect(fmt.formatPluralCategory(3, { type: "ordinal" })).toBe("few");

    expect(fmt.formatRegionName("US")).toBe("United States");
    expect(fmt.formatRegionName("IN")).toBe("India");
    expect(fmt.formatLanguageName("en")).toBe("English");
  });
});
