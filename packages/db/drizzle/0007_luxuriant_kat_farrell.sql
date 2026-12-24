-- Purpose: add published_page_snapshots to hold the immutable public snapshot of a live page (D231, T07.01).
-- Deploy order: apply in CI with DIRECT_URL before deploying API public-profile reads (D127, D151).
-- Rollback: DROP TABLE "published_page_snapshots";
CREATE TABLE "published_page_snapshots" (
	"page_id" uuid PRIMARY KEY NOT NULL,
	"document" jsonb NOT NULL,
	"published_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "published_page_snapshots" ADD CONSTRAINT "published_page_snapshots_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;