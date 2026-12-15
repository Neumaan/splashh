import { site } from "@saas/config/site";
import { differenceInDays } from "date-fns/differenceInDays";
import { differenceInHours } from "date-fns/differenceInHours";
import { differenceInMinutes } from "date-fns/differenceInMinutes";
import { differenceInMonths } from "date-fns/differenceInMonths";
import { differenceInSeconds } from "date-fns/differenceInSeconds";
import { differenceInYears } from "date-fns/differenceInYears";

import { I18nError } from "./catalog.ts";
import { normalizeTimeZone } from "./locale.ts";
import type {
  DateTimeFormatWithZoneOptions,
  Formatters,
  FormattersOptions,
  RelativeTimeOptions,
} from "./types.ts";

const DEFAULT_CURRENCY = "USD";
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const DAYS_PER_MONTH = 30;
const MONTHS_PER_YEAR = 12;

function toValidDate(value: Date | number | string, locale: string): Date {
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new I18nError({
      code: "FORMAT_ERROR",
      key: "",
      locale,
      message: `Cannot format invalid date value for locale "${locale}".`,
    });
  }
  return parsed;
}

function hasDateFields(options: DateTimeFormatWithZoneOptions): boolean {
  return (
    options.dateStyle !== undefined ||
    options.year !== undefined ||
    options.month !== undefined ||
    options.day !== undefined ||
    options.weekday !== undefined ||
    options.era !== undefined
  );
}

function hasTimeFields(options: DateTimeFormatWithZoneOptions): boolean {
  return (
    options.timeStyle !== undefined ||
    options.hour !== undefined ||
    options.minute !== undefined ||
    options.second !== undefined ||
    options.dayPeriod !== undefined ||
    options.timeZoneName !== undefined
  );
}

function resolveRelativeDelta(
  target: Date,
  base: Date,
): { readonly value: number; readonly unit: Intl.RelativeTimeFormatUnit } {
  const sec = differenceInSeconds(target, base);
  if (Math.abs(sec) < SECONDS_PER_MINUTE) {
    return { value: sec, unit: "second" };
  }
  const min = differenceInMinutes(target, base);
  if (Math.abs(min) < MINUTES_PER_HOUR) {
    return { value: min, unit: "minute" };
  }
  const hrs = differenceInHours(target, base);
  if (Math.abs(hrs) < HOURS_PER_DAY) {
    return { value: hrs, unit: "hour" };
  }
  const days = differenceInDays(target, base);
  if (Math.abs(days) < DAYS_PER_MONTH) {
    return { value: days, unit: "day" };
  }
  const months = differenceInMonths(target, base);
  if (Math.abs(months) < MONTHS_PER_YEAR) {
    return { value: months, unit: "month" };
  }
  return { value: differenceInYears(target, base), unit: "year" };
}

function buildDateTimeFormatters(
  locale: string,
  timeZone: string,
): Pick<
  Formatters,
  "formatDate" | "formatTime" | "formatDateTime" | "formatRelativeTime"
> {
  return {
    formatDate(value, dateOptions = {}) {
      const date = toValidDate(value, locale);
      const zone = normalizeTimeZone(dateOptions.timeZone, timeZone);
      const opts: Intl.DateTimeFormatOptions = hasDateFields(dateOptions)
        ? { ...dateOptions, timeZone: zone }
        : { dateStyle: "medium", ...dateOptions, timeZone: zone };
      return new Intl.DateTimeFormat(locale, opts).format(date);
    },
    formatTime(value, timeOptions = {}) {
      const date = toValidDate(value, locale);
      const zone = normalizeTimeZone(timeOptions.timeZone, timeZone);
      const opts: Intl.DateTimeFormatOptions = hasTimeFields(timeOptions)
        ? { ...timeOptions, timeZone: zone }
        : { timeStyle: "short", ...timeOptions, timeZone: zone };
      return new Intl.DateTimeFormat(locale, opts).format(date);
    },
    formatDateTime(value, dateTimeOptions = {}) {
      const date = toValidDate(value, locale);
      const zone = normalizeTimeZone(dateTimeOptions.timeZone, timeZone);
      const needsDefaults =
        !hasDateFields(dateTimeOptions) && !hasTimeFields(dateTimeOptions);
      const opts: Intl.DateTimeFormatOptions = needsDefaults
        ? {
            dateStyle: "medium",
            timeStyle: "short",
            ...dateTimeOptions,
            timeZone: zone,
          }
        : { ...dateTimeOptions, timeZone: zone };
      return new Intl.DateTimeFormat(locale, opts).format(date);
    },
    formatRelativeTime(value, relativeOptions?: RelativeTimeOptions) {
      const target = toValidDate(value, locale);
      const base = toValidDate(relativeOptions?.baseDate ?? new Date(), locale);
      const delta = resolveRelativeDelta(target, base);
      return new Intl.RelativeTimeFormat(locale, {
        numeric: relativeOptions?.numeric ?? "auto",
        style: relativeOptions?.style ?? "long",
      }).format(delta.value, delta.unit);
    },
  };
}

function buildIntlValueFormatters(
  locale: string,
): Pick<
  Formatters,
  | "formatNumber"
  | "formatCurrency"
  | "formatList"
  | "formatPluralCategory"
  | "formatRegionName"
  | "formatLanguageName"
> {
  return {
    formatNumber(value, numberOptions) {
      return new Intl.NumberFormat(locale, numberOptions).format(value);
    },
    formatCurrency(value, currency = DEFAULT_CURRENCY, currencyOptions) {
      return new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        ...currencyOptions,
      }).format(value);
    },
    formatList(items, listOptions) {
      return new Intl.ListFormat(locale, {
        style: "long",
        type: "conjunction",
        ...listOptions,
      }).format(items);
    },
    formatPluralCategory(value, pluralOptions) {
      return new Intl.PluralRules(locale, pluralOptions).select(value);
    },
    formatRegionName(regionCode, displayOptions) {
      return new Intl.DisplayNames(locale, {
        type: "region",
        ...displayOptions,
      }).of(regionCode);
    },
    formatLanguageName(languageCode, displayOptions) {
      return new Intl.DisplayNames(locale, {
        type: "language",
        ...displayOptions,
      }).of(languageCode);
    },
  };
}

/**
 * Creates stateless locale- and timezone-explicit formatting helpers backed by
 * standard `Intl` APIs and `date-fns` date math.
 */
export function createFormatters(options?: FormattersOptions): Formatters {
  const locale = options?.locale?.trim() || site.languages.formattingLocale;
  const timeZone = normalizeTimeZone(options?.timeZone);

  return {
    locale,
    timeZone,
    ...buildIntlValueFormatters(locale),
    ...buildDateTimeFormatters(locale, timeZone),
  };
}
