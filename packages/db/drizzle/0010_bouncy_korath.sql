-- Purpose: add Spec 7 visitor report and moderation tables (`abuse_cases`, `abuse_reports`, `abuse_report_decisions`, non-identifying `abuse_report_totals` and effective `page_suspensions`) with their enums, checks, indexes and cascades (T07.06, D192, D105).
-- Rollback: drop `page_suspensions`, `abuse_report_totals`, `abuse_report_decisions`, `abuse_reports` and `abuse_cases` in reverse dependency order, then the seven abuse-report enum types. Forward-only in deployment.
-- Deploy order: apply in CI with DIRECT_URL before deploying apps/api public report intake or operator moderation RPCs (D127, D151).
CREATE TYPE "public"."abuse_report_case_status" AS ENUM('open', 'resolved', 'merged');--> statement-breakpoint
CREATE TYPE "public"."abuse_report_category" AS ENUM('phishing-malware', 'scam-spam', 'impersonation', 'harassment', 'prohibited-content', 'other');--> statement-breakpoint
CREATE TYPE "public"."abuse_report_decision" AS ENUM('no_action', 'link_disabled', 'page_suspended', 'merged', 'reopened', 'erased');--> statement-breakpoint
CREATE TYPE "public"."abuse_report_outcome" AS ENUM('no_action', 'link_disabled', 'page_suspended');--> statement-breakpoint
CREATE TYPE "public"."abuse_report_revision_status" AS ENUM('verified', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."abuse_report_submission_kind" AS ENUM('report', 'follow_up');--> statement-breakpoint
CREATE TYPE "public"."abuse_report_target_kind" AS ENUM('page', 'block', 'link');--> statement-breakpoint
CREATE TABLE "abuse_cases" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"page_id" uuid,
	"owner_user_id" uuid,
	"target_kind" "abuse_report_target_kind" DEFAULT 'page' NOT NULL,
	"target_id" text,
	"status" "abuse_report_case_status" DEFAULT 'open' NOT NULL,
	"outcome" "abuse_report_outcome",
	"first_submission_at" timestamp with time zone NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by_user_id" uuid,
	"resolution_reason" text,
	"merged_into_case_id" uuid,
	"erased_at" timestamp with time zone,
	"scrubbed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "abuse_cases_target_consistency" CHECK (("abuse_cases"."target_kind" = 'page' and "abuse_cases"."target_id" is null) or ("abuse_cases"."target_kind" <> 'page' and "abuse_cases"."target_id" is not null and char_length("abuse_cases"."target_id") > 0) or ("abuse_cases"."erased_at" is not null) or ("abuse_cases"."scrubbed_at" is not null)),
	CONSTRAINT "abuse_cases_target_id_length" CHECK ("abuse_cases"."target_id" is null or char_length("abuse_cases"."target_id") <= 128),
	CONSTRAINT "abuse_cases_resolution_consistent" CHECK (("abuse_cases"."status" = 'open' and "abuse_cases"."resolved_at" is null and "abuse_cases"."outcome" is null) or ("abuse_cases"."status" = 'resolved' and "abuse_cases"."resolved_at" is not null and "abuse_cases"."outcome" is not null) or ("abuse_cases"."status" = 'merged' and "abuse_cases"."merged_into_case_id" is not null)),
	CONSTRAINT "abuse_cases_resolution_reason_length" CHECK ("abuse_cases"."resolution_reason" is null or char_length("abuse_cases"."resolution_reason") between 1 and 1000)
);
--> statement-breakpoint
CREATE TABLE "abuse_report_decisions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"case_id" uuid,
	"actor_user_id" uuid,
	"decision" "abuse_report_decision" NOT NULL,
	"reason" text NOT NULL,
	"decided_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "abuse_report_decisions_reason_length" CHECK (char_length("abuse_report_decisions"."reason") between 1 and 1000)
);
--> statement-breakpoint
CREATE TABLE "abuse_report_totals" (
	"day" date NOT NULL,
	"category" "abuse_report_category" NOT NULL,
	"target_kind" "abuse_report_target_kind" NOT NULL,
	"submission_kind" "abuse_report_submission_kind" NOT NULL,
	"submitted" integer DEFAULT 0 NOT NULL,
	"resolved" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "abuse_report_totals_pk" PRIMARY KEY("day","category","target_kind","submission_kind"),
	CONSTRAINT "abuse_report_totals_non_negative" CHECK ("abuse_report_totals"."submitted" >= 0 and "abuse_report_totals"."resolved" >= 0)
);
--> statement-breakpoint
CREATE TABLE "abuse_reports" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"case_id" uuid NOT NULL,
	"page_id" uuid,
	"owner_user_id" uuid,
	"revision_id" uuid,
	"revision_number" integer,
	"revision_status" "abuse_report_revision_status" DEFAULT 'verified' NOT NULL,
	"target_kind" "abuse_report_target_kind" DEFAULT 'page' NOT NULL,
	"target_id" text,
	"category" "abuse_report_category" NOT NULL,
	"details" text,
	"reporter_contact" text,
	"submission_token_hash" text,
	"follow_up_reference_hash" text,
	"follow_up_for_report_id" uuid,
	"reported_destination" text,
	"received_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"resolved_at" timestamp with time zone,
	"scrubbed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "abuse_reports_target_consistency" CHECK (("abuse_reports"."target_kind" = 'page' and "abuse_reports"."target_id" is null) or ("abuse_reports"."target_kind" <> 'page' and "abuse_reports"."target_id" is not null and char_length("abuse_reports"."target_id") > 0) or ("abuse_reports"."scrubbed_at" is not null)),
	CONSTRAINT "abuse_reports_target_id_length" CHECK ("abuse_reports"."target_id" is null or char_length("abuse_reports"."target_id") <= 128),
	CONSTRAINT "abuse_reports_details_length" CHECK ("abuse_reports"."details" is null or char_length("abuse_reports"."details") <= 2000),
	CONSTRAINT "abuse_reports_contact_length" CHECK ("abuse_reports"."reporter_contact" is null or char_length("abuse_reports"."reporter_contact") <= 254),
	CONSTRAINT "abuse_reports_reported_destination_length" CHECK ("abuse_reports"."reported_destination" is null or char_length("abuse_reports"."reported_destination") <= 2048),
	CONSTRAINT "abuse_reports_expiry_after_receipt" CHECK ("abuse_reports"."expires_at" >= "abuse_reports"."received_at"),
	CONSTRAINT "abuse_reports_revision_number_positive" CHECK ("abuse_reports"."revision_number" is null or "abuse_reports"."revision_number" > 0),
	CONSTRAINT "abuse_reports_hashes_before_scrub" CHECK ("abuse_reports"."scrubbed_at" is not null or ("abuse_reports"."submission_token_hash" is not null and "abuse_reports"."follow_up_reference_hash" is not null))
);
--> statement-breakpoint
CREATE TABLE "page_suspensions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"page_id" uuid NOT NULL,
	"suspended_by_user_id" uuid,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lifted_at" timestamp with time zone,
	"lifted_by_user_id" uuid,
	CONSTRAINT "page_suspensions_reason_length" CHECK (char_length("page_suspensions"."reason") between 1 and 1000)
);
--> statement-breakpoint
ALTER TABLE "abuse_cases" ADD CONSTRAINT "abuse_cases_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abuse_cases" ADD CONSTRAINT "abuse_cases_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abuse_cases" ADD CONSTRAINT "abuse_cases_merged_into_case_id_abuse_cases_id_fk" FOREIGN KEY ("merged_into_case_id") REFERENCES "public"."abuse_cases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abuse_report_decisions" ADD CONSTRAINT "abuse_report_decisions_case_id_abuse_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."abuse_cases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_case_id_abuse_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."abuse_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_revision_id_page_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."page_revisions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_follow_up_for_report_id_abuse_reports_id_fk" FOREIGN KEY ("follow_up_for_report_id") REFERENCES "public"."abuse_reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_suspensions" ADD CONSTRAINT "page_suspensions_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "abuse_cases_page_idx" ON "abuse_cases" USING btree ("page_id");--> statement-breakpoint
CREATE INDEX "abuse_cases_owner_idx" ON "abuse_cases" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "abuse_cases_status_idx" ON "abuse_cases" USING btree ("status");--> statement-breakpoint
CREATE INDEX "abuse_cases_first_submission_idx" ON "abuse_cases" USING btree ("first_submission_at");--> statement-breakpoint
CREATE INDEX "abuse_report_decisions_case_idx" ON "abuse_report_decisions" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "abuse_report_decisions_decided_idx" ON "abuse_report_decisions" USING btree ("decided_at");--> statement-breakpoint
CREATE UNIQUE INDEX "abuse_reports_submission_token_unique" ON "abuse_reports" USING btree ("submission_token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "abuse_reports_follow_up_reference_unique" ON "abuse_reports" USING btree ("follow_up_reference_hash");--> statement-breakpoint
CREATE INDEX "abuse_reports_case_idx" ON "abuse_reports" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "abuse_reports_page_idx" ON "abuse_reports" USING btree ("page_id");--> statement-breakpoint
CREATE INDEX "abuse_reports_owner_idx" ON "abuse_reports" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "abuse_reports_expires_idx" ON "abuse_reports" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "abuse_reports_received_idx" ON "abuse_reports" USING btree ("received_at");--> statement-breakpoint
CREATE INDEX "page_suspensions_page_idx" ON "page_suspensions" USING btree ("page_id");--> statement-breakpoint
CREATE UNIQUE INDEX "page_suspensions_one_active_per_page" ON "page_suspensions" USING btree ("page_id") WHERE "page_suspensions"."lifted_at" is null;