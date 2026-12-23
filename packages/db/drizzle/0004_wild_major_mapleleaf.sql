-- Purpose: extend the media_asset_kind enum with 'avatar' for the 2 MiB avatar pipeline and 96/192/384 variants (D238, T06.11).
-- Rollback: PostgreSQL cannot remove an enum value in place; reverting requires recreating the enum/table without 'avatar' after confirming no avatar rows exist. Forward-only in deployment.
-- Deploy order: apply in CI with DIRECT_URL before deploying apps/api avatar upload support (D127, D151).
ALTER TYPE "public"."media_asset_kind" ADD VALUE 'avatar';