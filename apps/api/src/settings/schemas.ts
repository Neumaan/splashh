import { z } from "zod";

/** The one typed settings map (D124): an unknown key is a code bug. */
export const SETTINGS_KEYS = {
  neonAlerts: "ops.alerts.neon",
} as const;

const neonAlertSchema = z.strictObject({
  billingCycle: z.string(),
  fired: z.array(z.enum(["warn", "critical"])),
});

type NeonAlertSetting = z.infer<typeof neonAlertSchema>;

/** Parses a stored value with the schema for its key, never an untyped read. */
export function parseSetting(key: string, value: unknown): NeonAlertSetting {
  switch (key) {
    case SETTINGS_KEYS.neonAlerts:
      return neonAlertSchema.parse(value);
    default:
      throw new Error(`unknown settings key: ${key}`);
  }
}

const YEAR_MONTH_LENGTH = 7;

/** The UTC calendar month that identifies the current billing cycle. */
export function billingCycle(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, YEAR_MONTH_LENGTH);
}
