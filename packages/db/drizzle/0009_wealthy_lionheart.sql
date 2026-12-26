-- Purpose: add Spec 7 T07.05 link-safety tables (`destination_safety_verdicts`, `link_safety_appeals`, `safety_feed_state`, `safety_feed_entries`) with enums, check constraints, one-pending-appeal-per-flag partial unique index, and D192 user/page cascades.
-- Rollback: drop `safety_feed_entries`, `safety_feed_state`, `link_safety_appeals`, `destination_safety_verdicts`, `safety_feed_kind` and `safety_appeal_status`; forward-only in deployment.
-- Deploy order: apply in CI with DIRECT_URL before deploying apps/api link-safety checks, 6-hourly rechecks, hourly supplemental refreshes, or appeal review handlers (D127, D151).
CREATE TYPE "public"."safety_appeal_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."safety_feed_kind" AS ENUM('primary', 'supplemental');--> statement-breakpoint
CREATE TABLE "destination_safety_verdicts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"page_id" uuid NOT NULL,
	"target_url" text NOT NULL,
	"status" "link_safety_status" DEFAULT 'unknown' NOT NULL,
	"flag_id" uuid,
	"reason_code" text,
	"checked_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"observed_urls" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"last_attempt_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "destination_safety_verdicts_target_url_valid" CHECK (char_length(btrim("destination_safety_verdicts"."target_url")) > 0 and char_length("destination_safety_verdicts"."target_url") <= 2048),
	CONSTRAINT "destination_safety_verdicts_evidence_consistent" CHECK (("destination_safety_verdicts"."status" = 'unknown' and "destination_safety_verdicts"."flag_id" is null and "destination_safety_verdicts"."checked_at" is null and "destination_safety_verdicts"."expires_at" is null) or ("destination_safety_verdicts"."status" = 'blocked' and "destination_safety_verdicts"."flag_id" is not null and "destination_safety_verdicts"."reason_code" is not null and char_length(btrim("destination_safety_verdicts"."reason_code")) > 0 and "destination_safety_verdicts"."checked_at" is not null and "destination_safety_verdicts"."expires_at" is null) or ("destination_safety_verdicts"."status" = 'allow' and "destination_safety_verdicts"."flag_id" is null and "destination_safety_verdicts"."reason_code" is null and "destination_safety_verdicts"."checked_at" is not null and "destination_safety_verdicts"."expires_at" is not null and "destination_safety_verdicts"."expires_at" > "destination_safety_verdicts"."checked_at")),
	CONSTRAINT "destination_safety_verdicts_reason_code_length" CHECK ("destination_safety_verdicts"."reason_code" is null or char_length("destination_safety_verdicts"."reason_code") <= 64),
	CONSTRAINT "destination_safety_verdicts_last_attempt_error_length" CHECK ("destination_safety_verdicts"."last_attempt_error" is null or char_length("destination_safety_verdicts"."last_attempt_error") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "link_safety_appeals" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"page_id" uuid NOT NULL,
	"verdict_id" uuid NOT NULL,
	"block_id" uuid,
	"target_url" text NOT NULL,
	"flag_id" uuid NOT NULL,
	"flag_reason_code" text NOT NULL,
	"creator_note" text NOT NULL,
	"status" "safety_appeal_status" DEFAULT 'pending' NOT NULL,
	"reviewed_by_user_id" uuid,
	"reviewed_at" timestamp with time zone,
	"decision_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "link_safety_appeals_target_url_valid" CHECK (char_length(btrim("link_safety_appeals"."target_url")) > 0 and char_length("link_safety_appeals"."target_url") <= 2048),
	CONSTRAINT "link_safety_appeals_flag_reason_valid" CHECK (char_length(btrim("link_safety_appeals"."flag_reason_code")) > 0 and char_length("link_safety_appeals"."flag_reason_code") <= 64),
	CONSTRAINT "link_safety_appeals_creator_note_valid" CHECK (char_length(btrim("link_safety_appeals"."creator_note")) > 0 and char_length("link_safety_appeals"."creator_note") <= 1000),
	CONSTRAINT "link_safety_appeals_resolution_consistent" CHECK (("link_safety_appeals"."status" = 'pending' and "link_safety_appeals"."reviewed_by_user_id" is null and "link_safety_appeals"."reviewed_at" is null and "link_safety_appeals"."decision_reason" is null) or ("link_safety_appeals"."status" in ('approved', 'rejected') and "link_safety_appeals"."reviewed_by_user_id" is not null and "link_safety_appeals"."reviewed_at" is not null and "link_safety_appeals"."decision_reason" is not null and char_length(btrim("link_safety_appeals"."decision_reason")) > 0 and char_length("link_safety_appeals"."decision_reason") <= 500))
);
--> statement-breakpoint
CREATE TABLE "safety_feed_entries" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"feed_key" text NOT NULL,
	"entry_key" text NOT NULL,
	"threat_type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "safety_feed_entries_entry_key_not_blank" CHECK (char_length(btrim("safety_feed_entries"."entry_key")) > 0),
	CONSTRAINT "safety_feed_entries_threat_type_valid" CHECK (char_length(btrim("safety_feed_entries"."threat_type")) > 0 and char_length("safety_feed_entries"."threat_type") <= 64)
);
--> statement-breakpoint
CREATE TABLE "safety_feed_state" (
	"feed_key" text PRIMARY KEY NOT NULL,
	"kind" "safety_feed_kind" NOT NULL,
	"version_token" text,
	"last_verified_at" timestamp with time zone,
	"valid_until" timestamp with time zone,
	"last_attempt_at" timestamp with time zone,
	"last_error" text,
	"degraded" boolean DEFAULT false NOT NULL,
	"degraded_alerted_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "safety_feed_state_key_not_blank" CHECK (char_length(btrim("safety_feed_state"."feed_key")) > 0),
	CONSTRAINT "safety_feed_state_last_error_length" CHECK ("safety_feed_state"."last_error" is null or char_length("safety_feed_state"."last_error") <= 2000),
	CONSTRAINT "safety_feed_state_valid_window" CHECK ("safety_feed_state"."valid_until" is null or "safety_feed_state"."last_verified_at" is null or "safety_feed_state"."valid_until" >= "safety_feed_state"."last_verified_at")
);
--> statement-breakpoint
ALTER TABLE "destination_safety_verdicts" ADD CONSTRAINT "destination_safety_verdicts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "destination_safety_verdicts" ADD CONSTRAINT "destination_safety_verdicts_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_safety_appeals" ADD CONSTRAINT "link_safety_appeals_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_safety_appeals" ADD CONSTRAINT "link_safety_appeals_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_safety_appeals" ADD CONSTRAINT "link_safety_appeals_verdict_id_destination_safety_verdicts_id_fk" FOREIGN KEY ("verdict_id") REFERENCES "public"."destination_safety_verdicts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_safety_appeals" ADD CONSTRAINT "link_safety_appeals_reviewed_by_user_id_user_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "safety_feed_entries" ADD CONSTRAINT "safety_feed_entries_feed_key_safety_feed_state_feed_key_fk" FOREIGN KEY ("feed_key") REFERENCES "public"."safety_feed_state"("feed_key") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "destination_safety_verdicts_page_target_unique" ON "destination_safety_verdicts" USING btree ("page_id","target_url");--> statement-breakpoint
CREATE INDEX "destination_safety_verdicts_user_id_idx" ON "destination_safety_verdicts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "destination_safety_verdicts_page_id_idx" ON "destination_safety_verdicts" USING btree ("page_id");--> statement-breakpoint
CREATE INDEX "destination_safety_verdicts_status_expires_idx" ON "destination_safety_verdicts" USING btree ("status","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "link_safety_appeals_one_pending_per_flag" ON "link_safety_appeals" USING btree ("page_id","flag_id") WHERE "link_safety_appeals"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "link_safety_appeals_user_id_idx" ON "link_safety_appeals" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "link_safety_appeals_status_created_idx" ON "link_safety_appeals" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "safety_feed_entries_feed_entry_unique" ON "safety_feed_entries" USING btree ("feed_key","entry_key");--> statement-breakpoint
CREATE INDEX "safety_feed_entries_entry_key_idx" ON "safety_feed_entries" USING btree ("entry_key");