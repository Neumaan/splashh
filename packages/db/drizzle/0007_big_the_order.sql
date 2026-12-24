-- Purpose: add Spec 7 immutable published revisions (`page_revisions`), publication operations (`page_publications`), idempotent step state (`page_publication_steps`), the `pages.published_version_id` snapshot reference and the live-page snapshot check (T07.02, D234, D241).
-- Rollback: drop the live snapshot check and `pages.published_version_id`, then the three publication tables in dependency order and the three publication enums. Forward-only in deployment.
-- Deploy order: apply in CI with DIRECT_URL before deploying apps/api publication RPCs or jobs that write publication operations (D127, D151).
CREATE TYPE "public"."page_publication_status" AS ENUM('queued', 'publishing', 'published', 'failed', 'superseded');--> statement-breakpoint
CREATE TYPE "public"."page_publication_step_kind" AS ENUM('short_links', 'origin_activation', 'cache_purge', 'share_image', 'sitemap');--> statement-breakpoint
CREATE TYPE "public"."page_publication_step_status" AS ENUM('pending', 'completed', 'failed');--> statement-breakpoint
CREATE TABLE "page_publication_steps" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"publication_id" uuid NOT NULL,
	"page_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "page_publication_step_kind" NOT NULL,
	"required" boolean NOT NULL,
	"status" "page_publication_step_status" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "page_publication_steps_attempts_nonnegative" CHECK ("page_publication_steps"."attempts" >= 0),
	CONSTRAINT "page_publication_steps_required_kind_consistent" CHECK ("page_publication_steps"."required" = ("page_publication_steps"."kind" in ('short_links', 'origin_activation', 'cache_purge'))),
	CONSTRAINT "page_publication_steps_last_error_length" CHECK ("page_publication_steps"."last_error" is null or char_length("page_publication_steps"."last_error") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "page_publications" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"page_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"revision_id" uuid NOT NULL,
	"revision_number" integer NOT NULL,
	"status" "page_publication_status" DEFAULT 'queued' NOT NULL,
	"attempt_started_at" timestamp with time zone,
	"attempt_deadline_at" timestamp with time zone,
	"last_attempt_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "page_publications_revision_number_positive" CHECK ("page_publications"."revision_number" > 0),
	CONSTRAINT "page_publications_attempt_window_consistent" CHECK (("page_publications"."attempt_started_at" is null and "page_publications"."attempt_deadline_at" is null) or ("page_publications"."attempt_started_at" is not null and "page_publications"."attempt_deadline_at" is not null and "page_publications"."attempt_deadline_at" >= "page_publications"."attempt_started_at")),
	CONSTRAINT "page_publications_failure_reason_length" CHECK ("page_publications"."failure_reason" is null or char_length("page_publications"."failure_reason") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "page_revisions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"page_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"revision_number" integer NOT NULL,
	"document" jsonb NOT NULL,
	"content_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "page_revisions_number_positive" CHECK ("page_revisions"."revision_number" > 0),
	CONSTRAINT "page_revisions_content_hash_present" CHECK (char_length("page_revisions"."content_hash") > 0)
);
--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "published_version_id" uuid;--> statement-breakpoint
-- Backfill (nullable -> backfill -> constrain): legacy rows marked live before
-- immutable revisions existed have no snapshot to serve; demote them so the
-- live-page snapshot check can never reject pre-existing data.
UPDATE "pages" SET "status" = 'unpublished', "published_at" = NULL WHERE "status" = 'live' AND "published_version_id" IS NULL;--> statement-breakpoint
ALTER TABLE "page_publication_steps" ADD CONSTRAINT "page_publication_steps_publication_id_page_publications_id_fk" FOREIGN KEY ("publication_id") REFERENCES "public"."page_publications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_publication_steps" ADD CONSTRAINT "page_publication_steps_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_publication_steps" ADD CONSTRAINT "page_publication_steps_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_publications" ADD CONSTRAINT "page_publications_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_publications" ADD CONSTRAINT "page_publications_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_publications" ADD CONSTRAINT "page_publications_revision_id_page_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."page_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_revisions" ADD CONSTRAINT "page_revisions_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_revisions" ADD CONSTRAINT "page_revisions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "page_publication_steps_publication_kind_unique" ON "page_publication_steps" USING btree ("publication_id","kind");--> statement-breakpoint
CREATE INDEX "page_publication_steps_page_kind_idx" ON "page_publication_steps" USING btree ("page_id","kind");--> statement-breakpoint
CREATE INDEX "page_publication_steps_user_idx" ON "page_publication_steps" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "page_publications_revision_unique" ON "page_publications" USING btree ("revision_id");--> statement-breakpoint
CREATE UNIQUE INDEX "page_publications_page_revision_unique" ON "page_publications" USING btree ("page_id","revision_number");--> statement-breakpoint
CREATE UNIQUE INDEX "page_publications_one_publishing" ON "page_publications" USING btree ("page_id") WHERE "page_publications"."status" = 'publishing';--> statement-breakpoint
CREATE INDEX "page_publications_page_status_idx" ON "page_publications" USING btree ("page_id","status");--> statement-breakpoint
CREATE INDEX "page_publications_user_idx" ON "page_publications" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "page_revisions_page_number_unique" ON "page_revisions" USING btree ("page_id","revision_number");--> statement-breakpoint
CREATE INDEX "page_revisions_page_created_idx" ON "page_revisions" USING btree ("page_id","created_at");--> statement-breakpoint
CREATE INDEX "page_revisions_user_idx" ON "page_revisions" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_published_version_id_page_revisions_id_fk" FOREIGN KEY ("published_version_id") REFERENCES "public"."page_revisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_live_requires_published_snapshot" CHECK ("pages"."status" <> 'live' or "pages"."published_version_id" is not null);