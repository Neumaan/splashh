ALTER TABLE "user" ADD COLUMN "clerk_user_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "user_clerk_user_id_unique" ON "user" USING btree ("clerk_user_id");