ALTER TABLE "media_holds" ADD COLUMN "page_id" uuid;--> statement-breakpoint
ALTER TABLE "media_holds" ADD CONSTRAINT "media_holds_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_holds_user_page_idx" ON "media_holds" USING btree ("user_id","page_id");