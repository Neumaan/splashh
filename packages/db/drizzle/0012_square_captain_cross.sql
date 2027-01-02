-- Purpose: add the T08.03 font asset kind to media_assets — the 'font' enum value with its licence-acknowledgement constraint, plus the sanitized-key/byte-length pair recording the rebuilt WOFF2 deliverable a ready font asset carries (the original upload is never public).
-- Rollback: drop the three checks, then the sanitized_key, sanitized_byte_length and licence_acknowledged_at columns; the 'font' enum value stays in media_asset_kind (Postgres enum values cannot be removed).
-- Deploy order: apply in CI with DIRECT_URL before deploying apps/api font upload handling.
ALTER TYPE "public"."media_asset_kind" ADD VALUE 'font';--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "sanitized_key" text;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "sanitized_byte_length" integer;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "licence_acknowledged_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_sanitized_pair" CHECK (("media_assets"."sanitized_key" is null) = ("media_assets"."sanitized_byte_length" is null));--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_sanitized_positive" CHECK ("media_assets"."sanitized_key" is null or "media_assets"."sanitized_byte_length" > 0);--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_font_licence_acknowledged" CHECK ("media_assets"."kind" <> 'font' or "media_assets"."licence_acknowledged_at" is not null);