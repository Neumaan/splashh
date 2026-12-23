-- Purpose: Add nullable unique clerk_user_id mapping column on "user" for Clerk auth.
-- Deploy order: Apply before deploying API code that queries user.clerk_user_id (safe additive column).
-- Rollback: DROP INDEX "user_clerk_user_id_unique"; ALTER TABLE "user" DROP COLUMN "clerk_user_id";
ALTER TABLE "user" ADD COLUMN "clerk_user_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "user_clerk_user_id_unique" ON "user" USING btree ("clerk_user_id");