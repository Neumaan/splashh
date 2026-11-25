import { limits } from "@saas/config/limits";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { jobRunStatus } from "./enums";

/**
 * One row per Inngest run. The unique run id is the idempotency guard against
 * a duplicate delivery; D140 sets no retention period for this table at M0.
 */
export const jobRuns = pgTable(
  "job_runs",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    jobName: text("job_name").notNull(),
    runId: text("run_id").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    status: jobRunStatus("status").notNull().default("running"),
    error: text("error"),
  },
  (table) => [
    uniqueIndex("job_runs_run_id_unique").on(table.runId),
    index("job_runs_job_name_started_at_idx").on(
      table.jobName,
      table.startedAt,
    ),
    check(
      "job_runs_terminal_has_finished_at",
      sql`${table.status} = 'running' or ${table.finishedAt} is not null`,
    ),
    check(
      "job_runs_job_name_length",
      sql`char_length(${table.jobName}) between 1 and ${sql.raw(String(limits.webhooks.eventTypeMaxLength))}`,
    ),
    check(
      "job_runs_run_id_length",
      sql`char_length(${table.runId}) between 1 and ${sql.raw(String(limits.webhooks.providerEventIdMaxLength))}`,
    ),
    check(
      "job_runs_error_length",
      sql`${table.error} is null or char_length(${table.error}) <= ${sql.raw(String(limits.ops.errorMaxChars))}`,
    ),
  ],
);
