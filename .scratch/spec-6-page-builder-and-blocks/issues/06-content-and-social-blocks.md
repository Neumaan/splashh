# T06.06 — Header, Text, Divider, Image and Social icons

Status: done
Category: enhancement
Blocked by: T06.01, T06.03–04 and T06.11 for Image
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.06](../../../docs/saas/phase-one-tickets%20%282%29.md#t0606-text-divider-image-and-social-icons-blocks)
Source decisions: D229, D233–D235, D238, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Build five content block types with typed inspector forms and public-compatible rendering.

## Why this ticket exists

The editor requires accessible content blocks and predictable validation across surfaces.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.06 before proceeding with the blocked work.

## What is already done

Shared UI tokens and icons exist. D233 and D235 define content bounds and destinations.

## What remains

- [x] Make Header a repeatable `h2` section label with text and alignment. Render Divider with the base appearance.
- [x] Render Text from the approved structured paragraphs, bold, italic, lists and links. Enforce node/depth/text limits and shared URL validation.
- [x] Image uses ready owned assets, per-placement crop, optional caption and link, meaningful alt or explicit decorative choice.
- [x] Social icons uses the configured networks, Website, Email and Phone choices with independent ordered lists, accessible names, and explicit public contact disclosure.
- [x] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D229, D233–D235, D238. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [x] Each block adds, edits, recovers and renders in both frame widths. An invalid field stays identifiable after reload.
- [x] An Image with missing meaningful alt can autosave and fails publish readiness. Decorative rendering uses empty alt.

## Test requirements

Cover the real block schemas, renderer output, inline links, nested lists, image alt policy and independent social placements. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Theme customization, arbitrary rich content and extra block types remain outside this ticket.

## Comments

### Final report (T06.06)

**Delivered outcome.** Implemented the T06.06 slice for Header, Text, Divider, Image and Social icons across the shared contract, config policy, icons, renderer and editor fields:

- Header: `{ text }` data with alignment carried on `placement.alignment` (`left`/`center`/`right`), rendered as a repeatable `h2` with `spr-align-*`; Divider renders a base `<hr class="spr-divider">`.
- Text: structured paragraphs, bold/italic runs, inline links and ordered/unordered lists capped at three levels (outer = 1), 1,000 recursive nodes and `limits.content.textBlock` (10,000) visible characters per block (text + link labels), with shared destination validation.
- Image: ready owned assets, per-placement `original|1:1|4:5|16:9` crop and optional 0–1 focal point, optional caption and linked destination, explicit `meaningful|decorative` role, and nonblank meaningful alt (max 300) or `alt: ""` for decorative. Missing meaningful alt remains draft-safe but blocks publish readiness.
- Social icons: all twelve configured networks (Instagram, YouTube, TikTok, LinkedIn, X, Facebook, Threads, GitHub, Spotify, Website, Email, Phone) with independent ordered placements, host/kind validation from `@saas/config/social` (`socialNetworkPolicy`), normalized `mailto:`/`tel:+` destinations, accessible names/visible labels, and explicit public contact disclosure for Email and Phone (D235).
- Editor fields: `ContentFields` mounts Header/Divider, Text, Image and Social forms, validates against shared contract rules, stages invalid/unfinished input as pending entries so it stays identifiable after reload and blocks publish (D232), uses catalog copy only (`editor.content.*`), and renders via `@saas/page-renderer` at both `phone` and `desktop` widths.
- State seam: `useEditorState` gains `clearPendingInput(blockId, field?)` to clear recovered pending entries once valid input persists.

**Affected entry points.**

- `apps/web/src/editor/content-blocks.ts` (draft creation, normalization, publish-readiness helpers), `content-fields.tsx` (`ContentFields` mount point), `content-fields-common.tsx`, `content-header-fields.tsx`, `content-text-fields.tsx`, `content-image-fields.tsx`, `content-social-fields.tsx`; `use-editor-state.ts`; `src/messages/en.json`.
- `@saas/config/social` (`packages/config/social.ts`, `socialNetworkPolicy`).
- `@saas/api-contract` (`packages/api-contract/lib/page-document.ts` and root exports: text, image and social schemas/normalizers, `TEXT_LIST_MAX_DEPTH`, `countTextNodes`, `countVisibleTextCharacters`).
- `@saas/ui/icons` (social/contact glyph exports).
- `@saas/page-renderer` (`lib/blocks.tsx`, `styles.css`).
- Docs updated in `apps/web`, `packages/config`, `packages/api-contract`, `packages/ui`, `packages/page-renderer` (`README.md`, `AGENTS.md`, `GLOSSARY.md`).

**Decisions.** D229, D232, D233–D235, D238. No new open decisions were required. Handoff seam to T06.03: `ContentFields` accepts `BlockInspectorProps` plus optional `onUpdatePlacement(blockId, patch)` for Header alignment; T06.03's inspector can mount `ContentFields` directly or alongside its rudimentary editors. Product social host/kind policy is owned by `@saas/config/social` and consumed by the contract, editor and renderer rather than duplicated.

**Tests.** Added/updated Vitest coverage:

- `apps/web/tests/content-fields.test.tsx` (15 tests): valid empty drafts for all types, destination/email/phone normalization, Header text + pending recovery + alignment seam, Divider, Text runs/marks/links/nested lists, Image alt policy/draft-vs-publish/crop/focal/caption/destination, Social network hosts/ordering/limits/public disclosure, and phone + desktop rendering for all five blocks including decorative empty alt.
- `apps/web/tests/use-editor-state.test.tsx`: `clearPendingInput` behavior and revision handling.
- `packages/api-contract/tests/page-document.test.ts`: text node/character/depth bounds, image schema/alt policy/crop/focal point/destination, social draft/publish split, host and email/phone normalization rules.
- `packages/config/tests/social.test.ts`: all twelve networks, hosts and address kinds.
- `packages/page-renderer/tests/render.test.tsx`: Header/Text/Divider/Image/Social markup, styles, inert/enabled links, decorative alt, labels and ordering.
- `apps/web/tests/i18n.test.ts` remains green with `editor.content.*` catalog entries.

Targeted run after merging `ben-spec6`: `pnpm exec vitest run apps/web/tests/content-fields.test.tsx apps/web/tests/use-editor-state.test.tsx apps/web/tests/i18n.test.ts packages/page-renderer/tests packages/api-contract/tests packages/config/tests/social.test.ts packages/config/tests/types.test.ts packages/config/tests/invariants.test.ts -c vitest.unit.config.ts` → 13 files / 307 tests passed. Full root `pnpm test` earlier in this worktree: 82 files / 927 tests passed; remaining failures were confined to unrelated packages with missing workspace dependencies (not T06.06 files).

**Checks and `pnpm verify`.** Targeted checks all pass: `@saas/web`, `@saas/config`, `@saas/api-contract`, `@saas/page-renderer`, `@saas/ui` typechecks; targeted `oxlint --type-aware --deny-warnings` on changed files; `pnpm format:check`; `pnpm lint:urls`; `pnpm lint:structural`; `pnpm lint:boundaries`; `pnpm lint:duplication`; `pnpm --filter @saas/web build`; `pnpm syncpack:lint`; `pnpm peers check`. Full root `pnpm verify` cannot complete in this sandbox because unrelated workspace dependencies are absent/broken: `@saas/security` cannot resolve `ky`, `undici`, `nanoid`, `@upstash/ratelimit`, `dodopayments`; `@saas/db` cannot resolve `drizzle-kit`; `@saas/email` cannot resolve `@react-email/components`, React and `@saas/i18n`; `apps/marketing` cannot resolve `astro/client`; `apps/api` cannot resolve `@fastify/cors` / linked `@saas/api-contract`; root `pnpm lint` and `pnpm knip` likewise fail only on those unrelated missing deps (`esbuild`, `astro`, `drizzle-kit` unlisted binaries). No T06.06 file reported an error in those runs.

**Visual/device evidence.** jsdom tests assert rendered markup and scoped classes at both `phone` and `desktop` frame widths for all five blocks; no browser/device or visual screenshot pass was possible because T06.03 editor workspace wiring is unmerged and full Playwright/root verification is blocked by the missing unrelated dependencies above. Manual visual/device review remains for the integration owner once T06.03 and T06.11 land.

**Remaining release prerequisites and handoff.**

- T06.03 (`block-inspector.tsx` / editor workspace) and T06.11 (image media pipeline/owned asset picker) are unmerged. `ContentFields` is ready to mount from the T06.03 inspector with the documented props; `onUpdatePlacement` must be wired by the editor workspace owner to enable Header alignment editing. `ImageAssetOption[]` / ready owned asset options are supplied by the T06.11 media layer; when none are passed, the editor validates a typed asset UUID directly.
- T06.12 publish handoff should call `evaluateDocumentPublishReadiness`/`publishableDocument` so pending input, meaningful Image alt and social destination failures block publish consistently.
- After dependency install completes in CI, run the full root `pnpm verify` (including Playwright) and visual/device review before release sign-off.
