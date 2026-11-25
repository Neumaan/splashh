import { limits } from "@saas/config/limits";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { webhookProvider, webhookStatus } from "./enums";

/**
 * An inbound provider event. Append-only except for the processing columns;
 * the trigger that enforces that lives in the generated migration (D125).
 * There is deliberately no `signature_verified` column: a bad signature never
 * reaches the insert, so every stored row is verified by construction.
 */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    provider: webhookProvider("provider").notNull(),
    providerEventId: text("provider_event_id").notNull(),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").notNull(),
    status: webhookStatus("status").notNull().default("received"),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
  },
  (table) => [
    uniqueIndex("webhook_events_provider_event_unique").on(
      table.provider,
      table.providerEventId,
    ),
    index("webhook_events_received_at_idx").on(table.receivedAt),
    check(
      "webhook_events_terminal_has_processed_at",
      sql`${table.status} in ('received', 'processing') or ${table.processedAt} is not null`,
    ),
    check(
      "webhook_events_provider_event_id_length",
      sql`char_length(${table.providerEventId}) between 1 and ${sql.raw(String(limits.webhooks.providerEventIdMaxLength))}`,
    ),
    check(
      "webhook_events_event_type_length",
      sql`char_length(${table.eventType}) between 1 and ${sql.raw(String(limits.webhooks.eventTypeMaxLength))}`,
    ),
    check(
      "webhook_events_last_error_length",
      sql`${table.lastError} is null or char_length(${table.lastError}) <= ${sql.raw(String(limits.ops.errorMaxChars))}`,
    ),
    check("webhook_events_attempts_non_negative", sql`${table.attempts} >= 0`),
  ],
);
