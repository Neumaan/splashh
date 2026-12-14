import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

/**
 * Single-use emailed one-time codes for passwordless Google-only users who
 * lack enrolled 2FA when passing a 10-minute recent-auth gate (D202c).
 */
export const reauthChallenges = pgTable(
  "reauth_challenges",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("reauth_challenges_user_created_idx").on(
      table.userId,
      table.createdAt,
    ),
    check(
      "reauth_challenges_attempts_non_negative",
      sql`${table.attempts} >= 0`,
    ),
    check(
      "reauth_challenges_expires_after_create",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
  ],
);
