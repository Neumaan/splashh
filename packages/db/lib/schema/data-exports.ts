import { limits } from "@saas/config/limits";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { exportStatus } from "./enums";

/** Asynchronous creator data exports (ACC-05, D193). */
export const dataExports = pgTable(
  "data_exports",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: exportStatus("status").notNull().default("pending"),
    r2Key: text("r2_key"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    error: text("error"),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    index("data_exports_user_requested_idx").on(
      table.userId,
      table.requestedAt,
    ),
    check(
      "data_exports_error_length",
      sql`${table.error} is null or char_length(${table.error}) <= ${sql.raw(String(limits.ops.errorMaxChars))}`,
    ),
  ],
);
