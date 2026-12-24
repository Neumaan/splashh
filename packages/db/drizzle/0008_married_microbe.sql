-- Purpose: add Spec 7 public short links (`short_link` with stable 8-character codes and exact-destination safety evidence), additive click totals (`click_count`) and permanent non-identifying code reservations (`short_code_reservations`) with their enums, checks, indexes and cascades (T07.03, D105, D112-D113, T14.04).
-- Rollback: drop `click_count` and `short_link` with their indexes and cascades, then `short_code_reservations` and the two short-link enum types. Rollback deliberately accepts losing retired-code reservations; forward-only in deployment.
-- Deploy order: apply in CI with DIRECT_URL before deploying apps/api short-link redirects, publication target sync or click-buffer flush jobs (D127, D151).
CREATE TYPE "public"."link_safety_status" AS ENUM('unknown', 'allow', 'blocked');--> statement-breakpoint
CREATE TYPE "public"."short_link_status" AS ENUM('active', 'disabled');--> statement-breakpoint
CREATE TABLE "click_count" (
	"link_id" uuid NOT NULL,
	"period" timestamp with time zone NOT NULL,
	"source" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "click_count_pk" PRIMARY KEY("link_id","period","source"),
	CONSTRAINT "click_count_non_negative" CHECK ("click_count"."count" >= 0),
	CONSTRAINT "click_count_source_allowed" CHECK ("click_count"."source" in ('direct', 'other', 'qr', 'instagram', 'youtube', 'tiktok', 'linkedin', 'x', 'facebook', 'threads', 'github', 'email'))
);
--> statement-breakpoint
CREATE TABLE "short_code_reservations" (
	"code" text PRIMARY KEY NOT NULL,
	"reserved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "short_code_reservations_code_format" CHECK ("short_code_reservations"."code" ~ '^[0-9a-z]{8}$')
);
--> statement-breakpoint
CREATE TABLE "short_link" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"page_id" uuid NOT NULL,
	"block_id" uuid NOT NULL,
	"code" text NOT NULL,
	"target_url" text NOT NULL,
	"status" "short_link_status" DEFAULT 'active' NOT NULL,
	"safety_status" "link_safety_status" DEFAULT 'unknown' NOT NULL,
	"safety_checked_url" text,
	"safety_checked_at" timestamp with time zone,
	"safety_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "short_link_code_format" CHECK ("short_link"."code" ~ '^[0-9a-z]{8}$'),
	CONSTRAINT "short_link_target_url_not_blank" CHECK (char_length(btrim("short_link"."target_url")) > 0),
	CONSTRAINT "short_link_safety_evidence_consistent" CHECK (("short_link"."safety_status" = 'unknown' and "short_link"."safety_checked_url" is null and "short_link"."safety_checked_at" is null and "short_link"."safety_expires_at" is null) or ("short_link"."safety_status" = 'blocked' and "short_link"."safety_checked_url" = "short_link"."target_url" and "short_link"."safety_checked_at" is not null and "short_link"."safety_expires_at" is null) or ("short_link"."safety_status" = 'allow' and "short_link"."safety_checked_url" = "short_link"."target_url" and "short_link"."safety_checked_at" is not null and "short_link"."safety_expires_at" is not null and "short_link"."safety_expires_at" > "short_link"."safety_checked_at"))
);
--> statement-breakpoint
ALTER TABLE "click_count" ADD CONSTRAINT "click_count_link_id_short_link_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."short_link"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "short_link" ADD CONSTRAINT "short_link_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "short_link" ADD CONSTRAINT "short_link_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "short_link_code_unique" ON "short_link" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "short_link_page_block_unique" ON "short_link" USING btree ("page_id","block_id");--> statement-breakpoint
CREATE INDEX "short_link_user_id_idx" ON "short_link" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "short_link_page_id_idx" ON "short_link" USING btree ("page_id");