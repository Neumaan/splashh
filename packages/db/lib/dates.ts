const HOURS_PER_DAY = 24;
const MS_PER_HOUR = 3_600_000;

export function addHours(base: Date, hours: number): Date {
  return new Date(base.getTime() + hours * MS_PER_HOUR);
}

export function addDays(base: Date, days: number): Date {
  return addHours(base, days * HOURS_PER_DAY);
}
