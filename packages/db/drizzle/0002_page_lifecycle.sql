-- Purpose: add Spec 6 page lifecycle metadata to pages: the dashboard management title (nullable, legacy slug-only rows stay null until the creator first publishes) and the page_lifecycle_status enum (unpublished|live) defaulting to unpublished, plus the check that a live page always carries published_at (D234, T06.01). Draft and published content stays outside Postgres (D231).
-- Rollback: drop the check, the status and title columns, then the page_lifecycle_status enum type. Forward-only in deployment.
-- Deploy order: apply in CI with DIRECT_URL before deploying apps/api or the Spec 6 page management endpoints (D127, D151).
CREATE TYPE "public"."page_lifecycle_status" AS ENUM('unpublished', 'live');--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "status" "page_lifecycle_status" DEFAULT 'unpublished' NOT NULL;--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_live_requires_published_at" CHECK ("pages"."status" <> 'live' or "pages"."published_at" is not null);
