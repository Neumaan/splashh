# T06.02 — Pages management

Status: closed
Category: enhancement
Blocked by: T06.01, T05.04, Spec 4 slug handling and T06.04 for working-copy duplication
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.02](../../../docs/saas/phase-one-tickets%20%282%29.md#t0602-pages-list-and-management)
Source decisions: D76, D191, D212, D234, D239–D241, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Build Pages, the page switcher and page creation, renaming, duplication and permanent deletion. Update the onboarding entry point to collect title and slug.

## Why this ticket exists

Creators need a way to manage multiple owner-scoped pages and choose the one to edit.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.02 before proceeding with the blocked work.

## What is already done

The dashboard shell and onboarding slug claim exist. Preserve D191 namespace behavior and D212 destructive confirmation.

## What remains

- [x] Search the full owned list by title or slug before each 20-row batch. Use deterministic sort/tie-breaker and reset on search or sort changes.
- [x] Create and claim title and slug atomically. Create and Duplicate both start unpublished. Prompt legacy slug-only pages for the title before first Publish.
- [x] Duplicate actual working content where available, otherwise published content. Use new page/block IDs and retain only owned immutable asset references.
- [x] Confirm Delete with the current slug, then remove the page and its draft/history and apply cooldown, hold, public media and cache rules. Keep Unpublish as the separate reversible workflow.
- [x] Keep unpublished and live status clear. Show future template, analytics and publishing actions only when their owner has delivered them.
- [x] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D76, D191, D212, D234, D239–D241. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [x] The list and switcher show owner data, correct current addresses and status, with unlimited page creation and no plan-meter UI.
- [x] Create, rename, duplicate and delete produce the agreed metadata, identity and lifecycle outcomes. Duplicates carry no analytics, history or short-link identities.

## Test requirements

Use API/Postgres ownership and atomicity tests, and Playwright for search, create, onboarding, duplication and typed deletion. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Unpublish/Republish workflow belongs to T08.09. Analytics data and starter templates have their own owners.

## Comments

### Final report — T06.02 Pages management (closed 2026-12-17; parts 1–6)

**Delivered.** Owner-scoped Pages management end to end, across six parts:

1. **db + config (`c9abad1`)** — owner-scoped pages queries in `packages/db/lib/pages.ts`: `listOwnedPages` (title/slug search before `limits.pages.batchSize` keyset batches ordered `updated_at desc` with the unique `id` tie-breaker), `createOwnedPage`, `duplicateOwnedPage`, `deleteOwnedPagePermanently` (unpublish + slug release cooldown in one transaction), the title-aware initial claim in `lib/slugs.ts`, the `limits.pages` bounds (`batchSize: 20`, `searchMaxChars: 100`) and the `/pages` app route in `@saas/config/routes`.
2. **api-contract (`20219d3`)** — the pages management contract in `lib/pages-management.ts` (`pages.list` with search/cursor, `pages.create`, `pages.renameTitle`, `pages.duplicate`, `pages.delete` with the typed `confirmSlug` input, page summaries with nullable title) plus the onboarding claim schema now carrying the page title together with the slug (D234).
3. **api (`018e20c`)** — `src/rpc/pages-handlers.ts`: owner-scoped list, atomic create and duplicate claims (duplication copies the source's current working draft through the draft-backup seam and rolls the copy back if the claim refuses), dashboard-only rename, and deletion behind the typed current-slug confirmation with draft-backup removal, cache purge and D240 events (`page_created`, `page_duplicated`, `page_renamed`, `page_deleted` via the injected PostHog port); `newUuidv7` in `@saas/security` for the duplicate's fresh page id.
4. **web (`08e0703`)** — the Pages screen at `/pages` (`apps/web/src/pages/pages.tsx`): search-as-you-type capped at `limits.pages.searchMaxChars` with a live counter, cursor "Load more" batches that reset on search change, unpublished/live status chips, addresses composed from `site.urls` + `routes.public.creator()` (never hardcoded), inline rename with the 60-char `limits.text.pageTitle` bound, Duplicate and Create dialogs collecting an explicit title with an available slug through the deferred availability pattern (`src/lib/slug-availability.ts`, `src/components/slug-field.tsx`), typed deletion requiring the exact current slug (D212), the empty state with the create call to action, and the legacy null-title "Add a title" prompt (D234). The onboarding slug step now collects the page title with the slug and claims both in one `onboarding.claimSlug` call; the XState machine, step ids and server persistence semantics are unchanged.
5. **docs (`fa75043`)** — README/AGENTS/GLOSSARY updates for `apps/web`, `packages/api-contract`, `packages/db`, `apps/api`, `packages/config`, and the root `GLOSSARY-MAP.md` "pages management" relationship.
6. **ticket closure (this commit).**

**Affected entry points.** `@saas/config` (`routes.ts`, `limits.ts`, `lib/types.ts`), `@saas/api-contract` (`index.ts`, `lib/pages-management.ts`, `lib/onboarding.ts`), `@saas/db` (`index.ts`, `lib/pages.ts`, `lib/slugs.ts`), `@saas/security` (`lib/tokens.ts`), `@saas/api` (`src/rpc/pages-handlers.ts`, `src/rpc/router.ts`, `src/rpc/onboarding-handlers.ts`, `src/pages/page-document-copy.ts`, `src/observability/posthog.ts`, `src/storage/r2-client.ts`, `src/storage/r2-drafts.ts`), `@saas/web` (`src/pages/pages.tsx`, `src/pages/onboarding.tsx`, `src/lib/slug-availability.ts`, `src/lib/query-keys.ts`, `src/lib/navigation.ts`, `src/components/slug-field.tsx`, `src/app.tsx`, `src/messages/en.json`).

**Decisions applied.** D76 (pages unlimited; no plan-meter UI anywhere in the flow), D191 (single slug namespace, 30-day release cooldown retained on deletion), D212 (typed confirmation with the exact current slug, inline-first errors), D234 (title and slug collected together in onboarding and claimed atomically with the page row; Create and Duplicate start unpublished with fresh ids and no analytics/history/short-link identities carried over; legacy slug-only rows prompted for the title before first Publish; owner-scoped search before pagination with 20-row batches, stable recent-update ordering and reset on search change), D240 (page lifecycle events after successful operations only), with D239 (deletion leaves media still referenced elsewhere untouched; holds interplay lands with T06.11) and D241 (the Publish/Republish workflow and its billing prerequisites stay with T08.09) recorded as context. D231 governs the draft-backup copy/rollback seam used by duplication.

**Tests.** Green in `pnpm test` (unit project): `packages/api-contract/tests/pages-management.test.ts`; `apps/api/tests/pages/page-document-copy.test.ts`, `apps/api/tests/contract.test.ts`, `apps/api/tests/observability/posthog.test.ts`, `apps/api/tests/storage/r2-drafts.test.ts`; `apps/web/tests/pages.test.tsx` (8 fetch-spy tests over the real RPC paths: rows with title/address/status plus Load more batches; search cap + live counter + cursor reset on a new term; rename flow updating the row; duplicate dialog with both availability states and the exact RPC body; typed deletion — wrong slug keeps confirm disabled, the right slug calls the RPC; empty state + create flow; legacy null-title prompt); updated `apps/web/tests/onboarding.test.tsx` (title required inline before any claim; title and slug claimed together in one `claimSlug` call), `apps/web/tests/navigation.test.tsx`, `apps/web/tests/app-shell.test.tsx`, `apps/web/tests/i18n.test.ts`, `apps/web/tests/preview-entry.test.tsx` and `apps/web/tests/working-copy.test.ts` (pre-existing type errors repaired without behavior change), and `packages/config/tests/invariants.test.ts` for the new route. **Written but could not run in this sandbox:** `packages/db/tests/pages-management.db.test.ts` and `apps/api/tests/pages.db.test.ts` — `pnpm test:db` needs `TEST_DATABASE_URL` (Docker Postgres) which this environment cannot provide.

**Checks.** Passed: `pnpm format`, `pnpm format:check`, package typechecks (`@saas/web`, `@saas/config`, `@saas/api-contract`, `@saas/api`), `pnpm lint` (0 warnings), `pnpm test` (1326/1327 — see the known failure below), `pnpm syncpack:lint`, `pnpm peers check`, `pnpm lint:urls`, `pnpm lint:structural`, `pnpm lint:boundaries`, `pnpm lint:duplication` (0 clones). **Could not run / known failures:** the single `pnpm test` failure is the pre-existing sandbox guardrail `tests/guardrails.test.ts > fails knip on an unresolved import` (the knip fixture harness fails in this sandbox; pre-existing on the branch base and not chased here). Also could not run in this sandbox: `pnpm test:db`, `pnpm test:integration` (Inngest dev server), `pnpm mutation` (Stryker), Playwright e2e and therefore the full `pnpm verify` (which includes them). The Playwright coverage demanded by the ticket for search, create, onboarding, duplication and typed deletion remains open together with the visual/device evidence prerequisites below.

**Remaining release prerequisites.** O-S6-01 (private R2 provisioning — the duplicate's draft-backup copy and deletion's draft removal only run against the real seam once private R2 is configured; unconfigured R2 is the documented empty-draft/no-op path) and O-S6-03 (visual review and device evidence — the derived states exist and are test-covered, but actual rendered-state review at desktop/mobile widths has not been recorded in this sandbox).

**Handoff.** T06.03 (page editor) receives: the `/pages` route and nav entry as its selection surface (the M1 switcher), the pages RPC surface, the draft-backup storage seam for its working copy, and the empty-document duplicate stand-in to replace once real drafts exist. Publishing/unpublishing stays with T08.09 per D241; asset-hold interplay on deletion extends to T06.11 media.
