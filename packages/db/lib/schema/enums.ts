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

export const userRole = pgEnum("user_role", ["creator", "admin"]);

export const onboardingStep = pgEnum("onboarding_step", [
  "account",
  "slug",
  "theme",
  "links",
  "publish",
  "completed",
]);

export const slugClaimStatus = pgEnum("slug_claim_status", [
  "active",
  "cooldown",
]);

/** Spec 6 page lifecycle (D234): unpublished by default, live while published. */
export const pageLifecycleStatus = pgEnum("page_lifecycle_status", [
  "unpublished",
  "live",
]);

export const exportStatus = pgEnum("export_status", [
  "pending",
  "processing",
  "ready",
  "failed",
]);
