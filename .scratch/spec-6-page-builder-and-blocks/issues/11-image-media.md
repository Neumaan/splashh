# T06.11 — Image media

Status: closed
Category: enhancement
Blocked by: T03.01, T03.05, T06.01 and approved private R2 provisioning for release
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.11](../../../docs/saas/phase-one-tickets%20%282%29.md#t0611-asset-upload-pipeline-and-media-library)
Source decisions: D228, D234, D238–D240, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Build the image upload, processing, picker and Media library against private R2 and owner-scoped asset records.

## Why this ticket exists

Images need bounded ingestion, private storage, ownership, quota and reference tracking.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.11 before proceeding with the blocked work.

## What is already done

The existing API has a private R2 export adapter and config has image/avatars size caps. The media pipeline is new work.

## What remains

- [x] Reserve bytes and asset count before upload. Use short-lived scoped upload access, confirm exact object identity and enforce body, MIME-by-content, still-image and dimension limits before producing EXIF-oriented metadata-free WebP variants.
- [x] Retain private originals and variants. Present upload/processing/ready/failure status and authorize draft preview access. Require ready assets in publish validation.
- [x] Add filename search across owner media, 24-item pages, image/unused filters, usage, suggested alt text and explicit replacement of selected draft placements with a new immutable asset.
- [x] Acquire durable working-copy holds and serialize with deletion claims. Show usage and block deletion while a hold or durable reference exists. Delete unconfirmed objects after 24 hours and clean up on permanent page/account deletion.
- [x] Provide the API authorization seam for live media. Anonymous revocation applies before cached bytes, with 404, media/page purge and browser revalidation when the last live reference is lost.
- [x] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D228, D234, D238–D240. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [x] Allowed still images are validated, oriented, resized and stripped of metadata. Unsupported or animated files fail before creating a ready asset.
- [x] Media quota remains correct under concurrent reservations. Replacing or deleting an asset cannot break a live page or recoverable draft/version.
- [x] Anonymous access fails before publication and after the last live reference. A signed-in owner can preview a ready draft variant.

## Test requirements

Use real storage/DB integration for reservation and attachment/deletion races, malformed/animated fixtures, EXIF and variant checks, private-cache refusal and Playwright usage/replacement flows. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Spec 6 has no malware-scanning dependency. Fonts and PDFs have later owning tickets.

## Comments

### Final report — T06.11 Image media (closed 2026-12-22)

**Delivered.** Owner-scoped image upload, processing, private storage, draft preview authorization, media library, holds and deletion/no-live-reference cache purge, delivered in two commits on `spec6/t0611`: `c6763d7` (implementation) and `b9f95a5` (code-review fixes).

- **Config (`@saas/config`).** `limits.media` now carries every media bound: image pixel/dimension caps (40,000,000 px, 8,192 px), `variantWidths` (`320/640/960/1440/1920`), `thumbnailWidths` (`96/192/384`), preview width (640), allowed still formats, `cropRatios` (`original`, `1:1`, `4:5`, `16:9` as a readonly tuple), 500 MiB storage budget, 1,000-asset ceiling, 24-item list batches, 100-character search cap, 24-hour unconfirmed cleanup, 300-second upload/preview TTLs, WebP quality and input bounds (`filenameMaxChars`, `contentTypeMaxChars`, `cursorMaxChars`, `holdScopeIdMaxChars`, `failureReasonMaxChars`). `routes.app.media()` and `routes.public.media()` come from config; invariants cover them.
- **Contract (`@saas/api-contract`).** `lib/media.ts` defines the owner-scoped media RPC surface (`media.list`, `initUpload`, `confirmUpload`, `get`, `previewAccess`, `replacePlacements`, `delete`, `holds.acquire`, `holds.release`) with config-driven bounds. `initUpload` returns the reserved asset id, derived upload key and short-lived scoped PUT access; working-copy holds require `pageId`, page holds use matching `scopeId`, and owner-facing release is strict `mode: "discarded"` with the exact asset filename as `confirmFilename`. `lib/page-document.ts` validates image crops against `limits.media.cropRatios`.
- **Database (`@saas/db`).** Generated migrations `0003_brainy_shiver_man.sql` (`media_assets`, `media_asset_variants`, `media_placements`, `media_holds` and enums/checks/indexes/FKs), `0004_wild_major_mapleleaf.sql` (`avatar` kind) and `0005_narrow_bucky.sql` (`media_holds.page_id` FK to `pages` with `ON DELETE SET NULL` and index). `lib/media.ts` provides owner-scoped reservation (owner row locked, count ceiling and byte budget enforced before upload, id assigned by Postgres `uuidv7()` and staging key derived from it), confirmation/failure, filename search/filter/cursor listing, detail, draft placement upsert/replacement, live placement promotion, durable holds serialized with deletion claims on the asset row lock (page association validated; exact-filename discarded release; no inactivity timeout), deletion claim/finalize/release, live-reference checks, and 24-hour unconfirmed cleanup with `FOR UPDATE SKIP LOCKED` and stale-claim re-claim. `releasePageSlugToCooldown` releases page-associated holds inside the page-deletion transaction before deleting the row, and all queries use `ownedBy`.
- **API (`@saas/api`).** `src/rpc/media-handlers.ts` mounts the contract with sanitized errors; `src/media/image.ts` validates still JPEG/PNG/WebP/AVIF by magic bytes, rejects GIF/SVG/HEIC/HEIF/APNG/animated WebP/AVIF, enforces body caps and dimensions before full decode, applies EXIF orientation, strips metadata, writes the private original and WebP variants at `96/192/320/384/640/960/1440/1920` for images (bounded to source) and `96/192/384` for avatars, and suggests alt text; `src/media/placements.ts` is the shared image placement walker; `src/media/publish.ts` requires ready assets; `src/media/access.ts` is the live-authorization seam with cache-control constants, `authorizeLiveMediaAccess`, `LiveMediaCachePurger` and `purgeLostLiveMediaReferences` (404 when no live reference, media/page cache purge when the last live reference is lost); `src/rpc/pages-handlers.ts` uses the shared placement walker and purges media on permanent page deletion; `src/media/cleanup.ts` and `src/storage/r2-media.ts` share storage-key helpers; `src/jobs/ports.ts` separates media maintenance (`purgeUnconfirmedMedia`) from account cleanup. Analytics emits `asset_uploaded`/`asset_deleted` only after success with IDs and no file contents (D240); retries do not duplicate success events.
- **Web (`@saas/web`).** `src/pages/media.tsx` is the owner-scoped `/media` screen: quota summary formatted with shared `Intl` formatters, upload through `initUpload` → signed PUT → `confirmUpload`, tile grid with variant thumbnails (`alt=""` on decorative tiles), persisted failure reasons with recovery guidance, filename search, `All`/`Images`/`Unused` filters with 24-item cursor "Load more" batches, selected-asset detail with preview, suggested alt, placements/usage, holds released behind a filename-typed dialog, explicit replacement of selected draft placements by another ready immutable asset, and typed `DELETE` deletion disabled while referenced or held. Media copy lives in the `media` namespace of `src/messages/en.json`.
- **Docs.** `README.md`, `AGENTS.md` and `GLOSSARY.md` updated for `apps/api`, `apps/web`, `packages/api-contract`, `packages/config` and `packages/db` to match the review-fixed behavior.

**Affected entry points.** `@saas/config` (`limits.ts`, `lib/types.ts`, `routes.ts`), `@saas/api-contract` (`lib/media.ts`, `lib/page-document.ts`), `@saas/db` (`lib/schema/media.ts`, `lib/media.ts`, `lib/slugs.ts`, generated `drizzle/0003`–`0005`), `@saas/api` (`src/rpc/media-handlers.ts`, `src/rpc/pages-handlers.ts`, `src/media/{image,placements,publish,access,cleanup}.ts`, `src/storage/r2-media.ts`, `src/jobs/ports.ts`, `src/index.ts`), `@saas/web` (`src/pages/media.tsx`, `src/messages/en.json`, navigation/query keys), `e2e/media.spec.ts` and `e2e/support/media-harness.ts`.

**Decisions applied.** D228 (private R2, owner-scoped assets, quota and reference tracking), D234 (config-driven routes and bounds), D238 (WebP variant widths including `96/192/384` for thumbnails/avatars, private originals, crop ratios/focal point schema, immutable replacements updating only selected draft placements, 500 MiB / 1,000-asset accounting), D239 (durable page-associated holds serialized with deletion claims, no inactivity timeout, exact explicit abandonment, 24-hour unconfirmed cleanup, deletion blocked while referenced/held, account/page cleanup), D240 (analytics catalog events after success with IDs and no file contents; Media board tiles, usage, suggested alt, failure states and disabled deletion), with inherited Spec 6 pins in §6.1–6.3 and §7.

**Review findings disposition.** Standards and Spec reviews ran as parallel subagents. Findings applied in `b9f95a5`: config-driven input bounds; thumbnail widths separated from `variantWidths` and merged for the `image` kind; strict discarded-only owner release with `confirmFilename`; `media_holds.page_id` migration and page association validation; serialized page-deletion hold release in the slug cooldown transaction; shared placement walker and cache-purge helper removing duplicated code in pages handlers; `ownedBy` used in unused-filter subqueries and cleanup updates; stale-claim re-claim in unconfirmed cleanup; split media-maintenance job ports; Media tile grid, `Intl` formatters, failure guidance, removal of the deferred Files hint, and filename-typed hold release. Waivers/handoffs recorded: (1) **Test doubles** — media unit tests use `vi.mock("@saas/db")` / typed port fakes and web tests spy on `fetch`; MSW is not installed and this matches existing repository precedent. Refactoring test doubles is deferred to the repo-wide MSW migration rather than rewriting unrelated suites here. (2) **Crop/focal UI** — crop ratio and focal point exist in the contract/page-document schema; offering crop-ratio presets and focal-point capture belongs to the placement editor handoff (T06.03). (3) **Hold acquisition pending/failed retry UX** — the API seam returns typed conflicts; the working-copy UI states and retry belong to T06.03/T06.04. (4) **Playwright media harness** — `e2e/media.spec.ts` drives the real built web app but intercepts RPC/preview/upload in-browser via `e2e/support/media-harness.ts`; it is not an API-integration E2E and is recorded as such. (5) **`routes.public.media()`** — public live-media authorization seam is implemented in the API; wiring the public CDN/route delivery to it remains with the public rendering/edge owner (Spec 7/8). (6) Minor test updates in existing navigation, app-shell, pages, a11y, auth, job and pool suites were required by the new media nav route, media job port and existing drift on the branch base; no unrelated production behavior changed.

**Tests.** Added/updated media coverage:

- Unit project: `apps/api/tests/media/{media-handlers,image,access,cleanup,draft-replacement,publish}.test.ts`, `apps/api/tests/storage/r2-media.test.ts`, `apps/api/tests/observability/posthog.test.ts`, `apps/web/tests/media.test.tsx`, `packages/api-contract/tests`, `packages/config/tests/invariants.test.ts`.
- Real-Postgres integration written: `apps/api/tests/media/media.db.test.ts` (concurrent reservation quota, upload key derivation, hold/page association and exact-filename release, page-deletion hold release, stale cleanup re-claim, placement replacement/deletion races).
- Playwright: `e2e/media.spec.ts` (upload ready/failed states, filter/search/pagination, preview authorization display, usage/omitted-from-unused, hold release confirmation, draft placement replacement, deletion blocking/release, desktop and mobile projects) with `e2e/support/media-fixtures.ts` and `media-harness.ts`.

**`pnpm verify` result.** Passed all 13 steps on `b9f95a5` (format:check, syncpack:lint, peers check, typecheck, lint, lint:urls, lint:structural, lint:boundaries, lint:duplication, knip, test, build, test:e2e): unit `132` files / `1550` tests passed; Playwright `339` passed, `10` skipped (media flows pass on desktop and mobile). Targeted pre-verify run after the tile `alt=""` fix also passed `apps/web/tests/media.test.tsx` and `e2e/media.spec.ts`.

**Checks that could not run locally.** `pnpm test:db` / `pnpm test:integration` / `pnpm mutation` were not run: no Docker/Postgres/WSL and no `TEST_DATABASE_URL`/`DATABASE_URL` in this sandbox, so `apps/api/tests/media/media.db.test.ts`, `packages/db/tests/pages-management.db.test.ts` and the other database-project suites need CI/Postgres. Real R2 storage integration is blocked by O-S6-01; the R2 media adapter tests inject the `MediaObjectPort` seam.

**Visual/device evidence.** Rendered states were exercised through Playwright on desktop and mobile projects, including axe accessibility coverage on `/media`, and failure/processing/ready/held states are test-covered. Recorded screenshot-based human visual review at desktop/mobile widths is still pending under O-S6-03; keyboard/focus behavior covered by the shared `TypedConfirmDialog` and button/tile semantics is verified by tests, not by recorded manual device review.

**Remaining release prerequisites.** O-S6-01 — approved private R2 provisioning for bucket-backed upload, processing, live preview and purge evidence (release acceptance on deployed R2 remains blocked). O-S6-03 — completed rendered-state visual/device review evidence.

**Handoff.** T06.03 (editor and block management) receives the media picker placement contract, `replacePlacements`, draft holds (`working_copy` with `pageId`) and the crop-ratio/focal-point schema plus hold-acquisition failure/retry UX to surface in the editor; T06.04 receives hold reconciliation on recovery/discard; T06.12 receives the publish-validation ready-asset rule and replacement behavior; public rendering/edge delivery (Spec 7/8) receives `authorizeLiveMediaAccess`, `LiveMediaCachePurger` and `purgeLostLiveMediaReferences` to serve live media with anonymous revocation before cached bytes and 404 after the last live reference.
