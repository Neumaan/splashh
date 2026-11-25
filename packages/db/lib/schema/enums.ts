import { pgEnum } from "drizzle-orm/pg-core";

/** A new provider or status is a migration, not a free-form string (D125). */
export const webhookProvider = pgEnum("webhook_provider", ["dodo", "resend"]);

export const webhookStatus = pgEnum("webhook_status", [
  "received",
  "processing",
  "processed",
  "failed",
]);

export const jobRunStatus = pgEnum("job_run_status", [
  "running",
  "succeeded",
  "failed",
]);
