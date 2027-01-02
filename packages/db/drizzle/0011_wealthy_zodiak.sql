-- Purpose: create the private theme snapshot tables (theme_snapshots, theme_asset_references) with their owner-scoped indexes, name-length check and cascade/restrict foreign keys (T08.01, CUS-01, D239).
-- Rollback: drop theme_asset_references then theme_snapshots. Forward-only in deployment.
-- Deploy order: apply in CI with DIRECT_URL before deploying apps/api theme snapshot RPC.
CREATE TABLE "theme_asset_references" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"theme_snapshot_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "theme_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"theme" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "theme_snapshots_name_length" CHECK (char_length("theme_snapshots"."name") between 1 and 80)
);
--> statement-breakpoint
ALTER TABLE "theme_asset_references" ADD CONSTRAINT "theme_asset_references_theme_snapshot_id_theme_snapshots_id_fk" FOREIGN KEY ("theme_snapshot_id") REFERENCES "public"."theme_snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "theme_asset_references" ADD CONSTRAINT "theme_asset_references_asset_id_media_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "theme_asset_references" ADD CONSTRAINT "theme_asset_references_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "theme_snapshots" ADD CONSTRAINT "theme_snapshots_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "theme_asset_references_theme_asset_unique" ON "theme_asset_references" USING btree ("theme_snapshot_id","asset_id");--> statement-breakpoint
CREATE INDEX "theme_asset_references_asset_idx" ON "theme_asset_references" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "theme_asset_references_user_idx" ON "theme_asset_references" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "theme_snapshots_user_name_unique" ON "theme_snapshots" USING btree ("user_id","name");--> statement-breakpoint
CREATE INDEX "theme_snapshots_user_updated_idx" ON "theme_snapshots" USING btree ("user_id","updated_at","id");