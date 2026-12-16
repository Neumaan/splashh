# Spec 6 — Page builder and blocks

Status: ready-for-agent
Category: enhancement
Source tickets: [Phase-one tickets §11](../../docs/saas/phase-one-tickets%20%282%29.md#11-spec-6-page-builder-and-blocks), T06.01–T06.13
Source decisions: [D228–D241](../stack-reconciliation/decisions_H.md#spec-6-decisions), with inherited D18, D19, D20, D23, D76, D95, D160, D182, D191–D192, D202 and D204–D227 as amended
Architecture: [§6, Public creator pages](../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths) and [ADR 0014](../../docs/adr/0014-shared-creator-page-renderer.md)
Implementation tickets: [T06.01 through T06.13](#5-ticket-coverage)
Milestone: M1 builder and cross-spec publishing proof. T06.08 belongs to M3. Growth block delivery belongs to Specs 10–12.
Depends on: verified Specs 3–5 handoffs. M1 public acceptance also requires the T13.01 billing schema and entitlement check and the Spec 7/T08.09 integration.
Builds: owner-scoped page management, a local-first editor, a shared renderer, eight core blocks, validation and image media.

## 0. How an agent should read this spec

This is the approved design and implementation map. Ticket readiness describes the requirements. Verify prerequisites against the current checkout before taking a ticket.

1. Treat the working draft, remote draft revision and published snapshot as separate records. Use private R2 to confirm a remote save and full validated state to Publish.
2. Render previews and public pages through the same source-only package. Protect draft data and media independently of the iframe.
3. Use only the approved eight core block types for M1. Display feature controls when their implementation and dependencies are present.
4. Authorize media before serving cached bytes. Preserve assets reachable through supported recovery or a retained version.
5. Keep publish eligibility enforced by the server in every environment. M1 seeds entitlement only through isolated test data.

Precedence is [the working decision log](../stack-reconciliation/decisions_H.md) → [architecture](../../docs/ARCHITECTURE.md) → the sources under `docs/saas/` → this spec and its tickets. Read the decisions, root AGENTS, architecture and this spec, followed by the owning ticket, mapped canvas and each touched app or package's AGENTS, README and glossary.

## 1. Problem Statement

The authenticated dashboard has a shell and onboarding, and the database can claim a slug. Creators need a page editor that persists work, an accurate preview, a way to manage pages and media, and a stable document that publication can consume. The original tickets disagree with approved decisions on draft storage, iframe ownership, scheduling, media scanning, and publishing order.

## 2. Solution

Creators can create or duplicate unpublished pages, rename their internal titles, select a page, and permanently delete it after confirmation. They can configure all eight block types, reorder them by pointer or keyboard, hide, pin, schedule, duplicate and remove them, and recover saved work. Public profile editing covers an avatar, display name, bio and explicitly entered contact links. Preview shows the current local working draft with public layout and no visitor side effects. Media uploads become usable after server validation and re-encoding. Publishing becomes available through T08.09 and follows the live contract implemented by Spec 7.

## 3. Current state

### 3.1 Present

At the planning base `9b074cc`, [pages.ts](../../packages/db/lib/schema/pages.ts) and [slugs.ts](../../packages/db/lib/slugs.ts) supply page identity and atomic slug claims. [Onboarding](../../apps/web/src/pages/onboarding.tsx) has a slug step. The dashboard has auth, feedback, dirty-work and navigation foundations from Specs 4–5. [The exports adapter](../../apps/api/src/storage/r2-exports.ts) implements private export ZIP upload and signed retrieval. [Plan config](../../packages/config/plans.ts) defines `pro` and its entitlements. Verify the dirty workspace and the applicable dependency proofs before implementation.

### 3.2 Recorded but not applied

The page content schema, renderer, editor, conditional R2 draft saves, image processor, media usage/authorization, and Spec 6 page management endpoints are planned. The existing export adapter does not establish a draft/media bucket policy. The billing fixtures require actual T13.01 billing migrations and a real entitlement evaluator.

### 3.3 Verified planning inputs

The mapped Pages, Page editor and Media library boards were inspected. [The canvas index](../../docs/canvas/INDEX.md#spec-6-approval) identifies the current interpretation. The decision log records differences, including obsolete page quotas, nested addresses, future blocks, file kinds and publish controls.

## 4. User Stories

1. As a creator, I can choose a page title and slug, open the editor, and edit public profile fields separately from the dashboard title.
2. I can create, configure and arrange each supported block by keyboard or pointer and undo or redo edits within the session.
3. I can reopen a draft on this device or recover a confirmed backup elsewhere, and I can resolve a conflict without silently losing either draft.
4. I can continue editing in an already-open writer tab after losing connectivity and see what has reached remote storage.
5. I can review the draft in a phone or desktop frame without dispatching live navigation, tracking or submissions.
6. I can upload, crop, replace and delete images with clear processing and usage feedback. Published pages and recoverable drafts retain the correct image.
7. As an entitled creator, I can publish full validated state and open the live page. As an unsubscribed creator, I retain my draft when the real API refuses Publish.
8. As a visitor, I get the published revision and the correct visible blocks at the current instant. I can activate supported players under the applicable consent rules.

## 5. Ticket coverage

| Ticket                                                                                           | Scope and acceptance seam                                                                                                                          | Decisions             |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| [T06.01 — Page data and schema](issues/01-page-data-and-schema.md)                               | Strict v1 draft/publish contracts, page metadata and owner scopes. Reject invalid and oversized documents while preserving incomplete safe drafts. | D233, D234            |
| [T06.02 — Pages management](issues/02-pages-management.md)                                       | Real owner-scoped list/switcher and create, rename, duplicate and delete flows. Atomic slug claims and isolated duplication.                       | D234, D240–D241       |
| [T06.03 — Editor and block management](issues/03-editor-and-block-management.md)                 | Block registry, inspector and editing commands. All eight types and pointer/keyboard controls verified in the editor.                              | D229, D232, D240      |
| [T06.04 — Preview, draft recovery and undo](issues/04-preview-draft-recovery-and-undo.md)        | Shared renderer, local sandboxed preview, real R2 recovery, lock handoff, conflicts and bounded undo.                                              | D230–D232, D239       |
| [T06.05 — Link block](issues/05-link-block.md)                                                   | Fields, curated icon/thumbnail and shared destination rules. Hand off live tracking and link safety to Spec 7.                                     | D235, D238            |
| [T06.06 — Header, Text, Divider, Image and Social icons](issues/06-content-and-social-blocks.md) | Structured content, accessible renderer and independent lists. Validate and render each block at both widths.                                      | D229, D233–D235, D238 |
| [T06.07 — Video and Music](issues/07-video-and-music.md)                                         | Exact provider share URLs, official player derivation, local poster and persistent fallback. No provider contact before activation and consent.    | D236                  |
| [T06.08 — Contact form](issues/08-contact-form.md)                                               | M3 feature handoff. Its editor, renderer and real Messaging-backed service must ship together.                                                     | D229                  |
| [T06.09 — Growth block boundaries](issues/09-growth-block-boundaries.md)                         | Only fully registered capabilities show in the picker. Specs 10–12 own the actual blocks.                                                          | D229                  |
| [T06.10 — Visibility and scheduling](issues/10-visibility-and-scheduling.md)                     | Pure precedence and schedule boundary rules. DST and reordering evidence, with live cache integration in Spec 7.                                   | D237                  |
| [T06.11 — Image media](issues/11-image-media.md)                                                 | Private R2, server validation and variants, quota, usage, immutable replacement, holds and authorization.                                          | D228, D238–D240       |
| [T06.12 — Validation and Publish handoff](issues/12-validation-and-publish-handoff.md)           | Readiness errors preserve drafts and link to the field. Real Publish and entitlement acceptance stays with the M1 integration.                     | D231–D233, D237–D241  |
| [T06.13 — Public page profile](issues/13-public-page-profile.md)                                 | One fixed, page-scoped profile with avatar, display name, bio and separate contact list.                                                           | D230, D234–D235, D238 |

All slices are implementation work. T06.08 has M3 service decisions assigned to its owning tickets. T06.09 completes M1 registry behavior and records the later handoff. It does not grant permission to enable unfinished features.

## 6. Implementation Decisions

### 6.1 Inherited pins

Use Node 26 and pnpm 12.8.1. Use source-only root package entries, owner-scoped database queries, strict Zod across oRPC and shared AppError vocabulary. Put policy values in `@saas/config`, deployment values in typed env, copy in catalog files, and platform tokens in `@saas/ui`. Use existing security and outbound transport boundaries. Follow D204–D227 for approved shell, responsive behavior, focus, storage inventory, performance and review evidence.

### 6.2 Settled decisions with action

- **Draft and revision:** D231 supersedes the Upstash authority and timestamp-only interpretation of D19. The authenticated API is responsible for owner scope, conditional R2 writes, verification after ambiguous responses and cache freshness. Upstash is asynchronous cache. No background activity writes draft content to Postgres. Owner and page deletion or explicit discard must prevent a late request from restoring deleted work. Do not treat Upstash unavailability or a failed R2 read as an empty recoverable draft.
- **Page and schema:** Use distinct identities for a page, a block, its schema version, a draft revision and a published version. `Page title` and slug are management metadata. Public profile, blocks and their placement options form the draft document. Spec 7 resolves published references and Spec 8 owns the Publish workflow and later version-history controls.
- **Media:** The authorization source belongs to the API. Check for a live reference before any anonymous cache response. Fail closed when entitlement to the bytes cannot be established. Keep originals and variants private. Prevent cleanup from claiming a held asset, and prevent attachment from succeeding after a deletion claim. Revalidate ownership and readiness at Publish.
- **Accessibility:** Every control and refusal needs a keyboard path and screen-reader-readable state. Use one `h1` for the profile and `h2` for Header. Preview, list and inspector must keep focus predictable at narrow widths. Record actual rendered states and review them before claiming visual acceptance.

### 6.3 Engineering shapes

- **Renderer seam:** `@saas/page-renderer` exposes a typed props entry point and scoped stylesheet through package-root exports. Each host passes content, media presentation and visibility at a chosen instant. Preview interactions belong to the editor host and its sandbox boundary. Public link and provider behavior uses the public host adapter. Build fixtures render identical validated content at the same width and time.
- **Working copy:** Keep the bounded local recovery buffer alongside validated page data. Distinguish pending local saves, confirmed local-only work, confirmed remote revisions and conflicts. Treat tab handoff as a save-and-reload operation. When invalid field input exists at sign-out, explain that it cannot be backed up and preserve it until the user resolves or explicitly discards it.
- **Visibility:** Filter manually hidden and out-of-window blocks first, then stable-partition visible pinned items. Public HTML can use long edge caching up to the next visibility boundary and must revalidate browser responses according to the public policy. Spec 7 measures this on a deployed route.
- **Phased live integration:** First prove the editor and renderer without relying on live endpoints. Spec 7 integrates rendering, published snapshots, caching, link safety and redirect tracking. T08.09 calls the live operation through the real entitlement, consumes the draft and validation contract, and emits publication success. M2 adds scheduled publication, customization and version history UI.

## 7. Testing Decisions

Use Vitest for contract, renderer, command-history, scheduling, image validation and failure logic. Use fast-check where many URL shapes, editing sequences, schedules or dimensions matter. Verify relational owner scopes, revision and asset races through the highest useful API seam with real Postgres and a real R2-compatible service where applicable. Deployed checks verify actual R2 and Cloudflare behavior. Follow repo test-double and mutation rules.

Use Playwright for every supported block's authoring flow, phone and desktop equivalence, keyboard reordering and focus, restored input, recovery across sessions, two tabs, offline-to-online conflicts, usage and media replacement, typed deletion and distinct source/copy pages. Include failures such as a timed-out R2 write that did commit, a stale client attempting to overwrite another revision, an unreadable local store, a handoff where saving fails, and unauthorized access to cached media. Use still/animated fixtures for PNG, WebP and AVIF, malformed/oversized inputs and GPS metadata. Capture accessibility and visual review evidence as D240 requires.

For M1 use separately signed-in creators against separately owned drafts in a migrated isolated database. Seed active `pro` only through T13.01 billing tables. Assert a signed-out visitor can load the entitled creator's published page and the unsubscribed creator's Publish is refused without destroying the draft. Keep live checkout tests in M7.

## 8. Execution order

1. Verify the Spec 3–5 handoff and adopt the page document, page metadata, registry contract and renderer package boundary.
2. Build real Pages, profile and editor flows with working draft persistence, local preview and image media. Integrate blocks with their actual data and validation.
3. Verify editor recovery, schedules, media lifecycle, derived states and documented acceptance. Leave each independently reviewable slice with `pnpm verify` green.
4. Integrate Spec 7's published snapshot, public route, link services, media authorization and cache evidence. Add the M1 part of T08.09 and the D241 acceptance with T13.01.
5. Deliver M2 and M3+ functions from their owning tickets. Keep future controls hidden until their corresponding integration operates.

## 9. Definition of Done

- [ ] All eight core types can be added, configured, ordered, removed, recovered and previewed from real editor entry points.
- [ ] Local and remote save statuses, failures, conflicts, locks and undo match D231–D232. Draft data stays private until validated publication.
- [ ] Page lists, metadata, duplication/onboarding and deletion satisfy D234. Every database/asset operation is owner scoped.
- [ ] Images respect format/dimension/byte limits, private originals, holds and cache authorization. Media usage shows why a used asset cannot be deleted.
- [ ] Keyboard, narrow layout, contrast, focus, reduced motion and reviewed visual states have actual evidence.
- [ ] Appropriate events emit only for completed actions. T08.09 and the public integration carry independent M1 acceptance evidence, including the two-account gate and speed budget.
- [ ] `pnpm verify` passes with the approved toolchain. Update README, AGENTS and glossary for each affected app/package and the map for the new renderer.

## 10. Out of Scope

Spec 7 owns public routes, redirects, thumbnail unfurls, link safety, QR, SEO and published snapshot/cache integration. Spec 8 owns Publish and Unpublish at M1, with customized themes, fonts, scheduled publication and version history at M2. Contact and Messaging are M3. Growth blocks, other file kinds, checkout and legal classifications remain with their named owners. Optional templates and blocks require explicit tickets.

## 11. Further Notes

The [decision log](../stack-reconciliation/decisions_H.md#spec-6-decisions) records canvas rulings and O-S6-01–04 delivery prerequisites. T06.08's historical PGE-09 reference does not match the current PRD. Preserve its M3 product scope and use the approved feature contract before implementation. The source's proposed old-version fixture for initial delivery, Postgres draft row, visitor-time-zone promise, scanner states, dummy growth slots and Spec 7 prerequisites for authoring are superseded. Treat the source roadmap as historical where D241 changes publishing placement.

## 12. Handoff

Start at T06.01 after confirming its dependencies. Use each ticket's path to its actual acceptance and wire behavior with the stated owner. Record newly discovered missing requirements in the working decision log with their blocking ticket. The approval closes the interview. Implementation and external provisioning evidence are tracked separately.
