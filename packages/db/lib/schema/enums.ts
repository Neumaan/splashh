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

/** Spec 7 publication operation states (T07.02): queued revisions wait for the
 * active attempt; superseded revisions can never alter the live state again. */
export const pagePublicationStatus = pgEnum("page_publication_status", [
  "queued",
  "publishing",
  "published",
  "failed",
  "superseded",
]);

/** Required publication work plus non-blocking async side effects. */
export const pagePublicationStepKind = pgEnum("page_publication_step_kind", [
  "short_links",
  "origin_activation",
  "cache_purge",
  "share_image",
  "sitemap",
]);

export const pagePublicationStepStatus = pgEnum(
  "page_publication_step_status",
  ["pending", "completed", "failed"],
);

/** Spec 7 short links: a published link is active, a removed one disabled. */
export const shortLinkStatus = pgEnum("short_link_status", [
  "active",
  "disabled",
]);

/** Spec 7 safety evidence: unknown blocks eligibility until a check verdict. */
export const linkSafetyStatus = pgEnum("link_safety_status", [
  "unknown",
  "allow",
  "blocked",
]);

/** Spec 7 T07.05 safety appeal lifecycle (creator queue -> admin review). */
export const safetyAppealStatus = pgEnum("safety_appeal_status", [
  "pending",
  "approved",
  "rejected",
]);

/** Spec 7 T07.05 threat-list feed kind (primary provider vs supplemental). */
export const safetyFeedKind = pgEnum("safety_feed_kind", [
  "primary",
  "supplemental",
]);
export const exportStatus = pgEnum("export_status", [
  "pending",
  "processing",
  "ready",
  "failed",
]);

export const abuseReportCategory = pgEnum("abuse_report_category", [
  "phishing-malware",
  "scam-spam",
  "impersonation",
  "harassment",
  "prohibited-content",
  "other",
]);

export const abuseReportTargetKind = pgEnum("abuse_report_target_kind", [
  "page",
  "block",
  "link",
]);

export const abuseReportRevisionStatus = pgEnum(
  "abuse_report_revision_status",
  ["verified", "unknown"],
);

export const abuseReportCaseStatus = pgEnum("abuse_report_case_status", [
  "open",
  "resolved",
  "merged",
]);

export const abuseReportSubmissionKind = pgEnum(
  "abuse_report_submission_kind",
  ["report", "follow_up"],
);

export const abuseReportOutcome = pgEnum("abuse_report_outcome", [
  "no_action",
  "link_disabled",
  "page_suspended",
]);

export const abuseReportDecision = pgEnum("abuse_report_decision", [
  "no_action",
  "link_disabled",
  "page_suspended",
  "merged",
  "reopened",
  "erased",
]);

export const mediaAssetStatus = pgEnum("media_asset_status", [
  "processing",
  "ready",
  "failed",
]);

/** T08.03 adds the sanitized font kind: static WOFF2 uploads with licence acknowledgement. */
export const mediaAssetKind = pgEnum("media_asset_kind", [
  "image",
  "avatar",
  "font",
]);

export const mediaReferenceKind = pgEnum("media_reference_kind", [
  "draft",
  "live",
]);

export const mediaHoldScopeKind = pgEnum("media_hold_scope_kind", [
  "working_copy",
  "page",
]);

export const mediaHoldReleaseMode = pgEnum("media_hold_release_mode", [
  "reconciled",
  "discarded",
]);
