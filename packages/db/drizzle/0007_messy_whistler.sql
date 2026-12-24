CREATE TABLE "published_page_snapshots" (
	"page_id" uuid PRIMARY KEY NOT NULL,
	"document" jsonb NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "published_page_snapshots" ADD CONSTRAINT "published_page_snapshots_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "published_page_snapshots_published_at_idx" ON "published_page_snapshots" USING btree ("published_at");