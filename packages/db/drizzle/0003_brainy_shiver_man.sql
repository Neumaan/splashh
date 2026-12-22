-- Purpose: create Spec 6 image media tables (media_assets, media_asset_variants, media_placements, media_holds), their enums, checks, owner indexes and foreign keys (D228, D234, D238, D239, T06.11).
-- Rollback: drop the four tables and indexes in reverse dependency order, then the five media enum types. Forward-only in deployment.
-- Deploy order: apply in CI with DIRECT_URL before deploying apps/api media RPC or the unconfirmed cleanup job (D127, D151).
CREATE TYPE "public"."media_asset_kind" AS ENUM('image');--> statement-breakpoint
CREATE TYPE "public"."media_asset_status" AS ENUM('processing', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."media_hold_release_mode" AS ENUM('reconciled', 'discarded');--> statement-breakpoint
CREATE TYPE "public"."media_hold_scope_kind" AS ENUM('working_copy', 'page');--> statement-breakpoint
CREATE TYPE "public"."media_reference_kind" AS ENUM('draft', 'live');--> statement-breakpoint
CREATE TABLE "media_asset_variants" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"asset_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"byte_length" integer NOT NULL,
	"format" text DEFAULT 'webp' NOT NULL,
	"storage_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_variants_dimensions_positive" CHECK ("media_asset_variants"."width" > 0 and "media_asset_variants"."height" > 0),
	CONSTRAINT "media_variants_byte_length_positive" CHECK ("media_asset_variants"."byte_length" > 0)
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"filename" text NOT NULL,
	"kind" "media_asset_kind" DEFAULT 'image' NOT NULL,
	"status" "media_asset_status" DEFAULT 'processing' NOT NULL,
	"content_type" text,
	"byte_length" integer NOT NULL,
	"width" integer,
	"height" integer,
	"failure_reason" text,
	"suggested_alt" text DEFAULT '' NOT NULL,
	"upload_key" text NOT NULL,
	"original_key" text,
	"confirmed_at" timestamp with time zone,
	"ready_at" timestamp with time zone,
	"deletion_claimed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_byte_length_positive" CHECK ("media_assets"."byte_length" > 0),
	CONSTRAINT "media_assets_dimensions_positive" CHECK (("media_assets"."width" is null or "media_assets"."width" > 0) and ("media_assets"."height" is null or "media_assets"."height" > 0))
);
--> statement-breakpoint
CREATE TABLE "media_holds" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"scope_kind" "media_hold_scope_kind" NOT NULL,
	"scope_id" text NOT NULL,
	"acquired_at" timestamp with time zone DEFAULT now() NOT NULL,
	"released_at" timestamp with time zone,
	"release_mode" "media_hold_release_mode",
	CONSTRAINT "media_holds_release_consistency" CHECK (("media_holds"."released_at" is null and "media_holds"."release_mode" is null) or ("media_holds"."released_at" is not null and "media_holds"."release_mode" is not null))
);
--> statement-breakpoint
CREATE TABLE "media_placements" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"page_id" uuid NOT NULL,
	"block_id" uuid NOT NULL,
	"kind" "media_reference_kind" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "media_asset_variants" ADD CONSTRAINT "media_asset_variants_asset_id_media_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_asset_variants" ADD CONSTRAINT "media_asset_variants_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_holds" ADD CONSTRAINT "media_holds_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_holds" ADD CONSTRAINT "media_holds_asset_id_media_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_placements" ADD CONSTRAINT "media_placements_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_placements" ADD CONSTRAINT "media_placements_asset_id_media_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_placements" ADD CONSTRAINT "media_placements_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "media_asset_variants_asset_width_unique" ON "media_asset_variants" USING btree ("asset_id","width");--> statement-breakpoint
CREATE INDEX "media_asset_variants_user_idx" ON "media_asset_variants" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "media_assets_user_created_idx" ON "media_assets" USING btree ("user_id","created_at","id");--> statement-breakpoint
CREATE INDEX "media_assets_user_status_idx" ON "media_assets" USING btree ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "media_holds_active_unique" ON "media_holds" USING btree ("asset_id","scope_kind","scope_id") WHERE "media_holds"."released_at" is null;--> statement-breakpoint
CREATE INDEX "media_holds_user_asset_idx" ON "media_holds" USING btree ("user_id","asset_id");--> statement-breakpoint
CREATE UNIQUE INDEX "media_placements_page_block_kind_unique" ON "media_placements" USING btree ("page_id","block_id","kind");--> statement-breakpoint
CREATE INDEX "media_placements_user_asset_idx" ON "media_placements" USING btree ("user_id","asset_id");--> statement-breakpoint
CREATE INDEX "media_placements_asset_idx" ON "media_placements" USING btree ("asset_id");