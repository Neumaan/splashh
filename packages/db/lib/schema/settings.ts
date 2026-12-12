import { limits } from "@saas/config/limits";
import { sql } from "drizzle-orm";
import { check, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Runtime operational switches and small durable state, one row per key.
 * `updated_by` has no foreign key until the `user` table arrives in Spec 4
 * (D124). Each value is validated by a Zod map in the API, not here.
 */
export const settings = pgTable(
  "settings",
  {
    key: text("key").primaryKey(),
    value: jsonb("value").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedBy: text("updated_by"),
  },
  (table) => [
    check(
      "settings_key_length",
      sql`char_length(${table.key}) between 1 and ${sql.raw(String(limits.webhooks.eventTypeMaxLength))}`,
    ),
  ],
);
