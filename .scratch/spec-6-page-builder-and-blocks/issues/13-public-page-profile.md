# T06.13 — Public page profile

Status: done
Category: enhancement
Blocked by: T06.01, T06.03–04, T06.06 and T06.11
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.13](../../../docs/saas/phase-one-tickets%20%282%29.md#t0613-page-profile-and-header)
Source decisions: D217, D230, D234–D235, D238, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Build a single fixed profile region with independently editable public display name, avatar, bio and contact links.

## Why this ticket exists

The public identity of each page needs its own content and editing entry point.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.13 before proceeding with the blocked work.

## What is already done

D217 separates account settings from page-specific public profile. Account name/time zone settings are already separate.

## What remains

- [x] Keep profile content in the page draft and separate from internal page title and private account details. Seed public name from the account name once when within limits.
- [x] Require display name before Publish, show initials when avatar is absent and avoid redundant avatar alternative text beside the name.
- [x] Use plain-text bio with no markup, independent profile socials/contact choices and explicit visibility disclosure. Untouched account email is private.
- [x] Render the display name as the page `h1` and keep the profile selectable from the editor canvas and keyboard.
- [x] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D217, D230, D234–D235, D238. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [x] Editing the profile updates preview. A profile-only page can pass content readiness. Renaming the internal title leaves published profile and browser metadata independent.
- [x] Editing a block social list does not alter profile links. Profile defaults never copy a private contact address.

## Test requirements

Use component/browser coverage for edits, focus and initials, contract tests for limits and disclosure behavior and shared render verification. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Header blocks belong to T06.06. SEO fields and public social-card generation belong to Spec 7.

## Comments

### Final report (T06.13)

**Delivered outcome.** Implemented the fixed public page profile across the shared contract, editor, sandboxed preview and renderer:

- **Contract (`@saas/api-contract`).** `pageProfileSchema` / `pageProfileDraftSchema` add one page-scoped `profile` region to the v1 page document: required trimmed public `displayName` bounded by `limits.content.displayName` at publish, optional plain-text `bio` bounded by `limits.text.bio`, optional immutable `avatarAssetId` validated through `blockAssetIdSchema`, and an independent ordered `links` list validated by the shared social-item destination rules and capped by `limits.content.linksPerPlacement`. Draft and publish share the field validators so present values always satisfy the publish bounds, while only omitted creator-facing profile fields are publish-completeness issues; zero body blocks are permitted with a complete profile. The profile contract never carries the internal page title, private account email or sender addresses. Publish review now includes `profile.avatarAssetId` in `collectAssetReferences` (with `blockId: null`) and reports profile issues under the `profile.*` fields.
- **Editor (`apps/web`).** The fixed profile card edits display name, bio, avatar asset reference and independent ordered links; the public name is seeded once from the account name when within the limit and over-limit names remain editable verbatim as pending input until fixed (never truncated). The avatar control uses the `MediaPickerRenderer` seam and stages `avatarAssetId` pending input without inventing a picker or fake asset before T06.11. Profile links add, reorder and remove independently of block social-icon lists, carry explicit public-contact disclosure for Email/Phone, and never default from account email. Profile validation blocks readiness (including the missing display name) while invalid/pending input survives reload. The editor preview can select the profile from pointer or keyboard; the strict `saas.page.preview-ready` handshake lets the host repost the current draft once the preview listener is installed, and both ready and `saas.page.select-profile` messages are validated by exact payload and the frame's own content window before focusing the profile region and announcing `Editing public profile.`.
- **Renderer (`@saas/page-renderer`).** `ProfileContent` renders the display name as the unique `h1`, bio as escaped plain text (no markup), avatar through `MediaPresentation.imageSource` as decorative (`alt=""`, `aria-hidden="true"`, no redundant alt beside the name) with grapheme-safe uppercase initials when absent or unresolved, and the independent ordered profile links with network glyphs/accessible labels following `LinkMode`. Profile-only pages render zero blocks. `profileSelection` is an editor-only opt-in control; public hosts omit it so public markup stays scriptless.
- **Docs and decisions.** README/AGENTS/GLOSSARY updated for `apps/web`, `apps/api`, `packages/api-contract` and `packages/page-renderer`. The working decision log records the T06.11/O-S6-01 avatar-upload handoff and the Spec 7 public browser-metadata/SEO handoff, and updates O-S6-01/O-S6-03 ownership notes to include T06.13.

**Affected entry points.**

- `@saas/api-contract`: `pageProfileSchema`, `pageProfileDraftSchema`, `PageProfile`, `PageProfileDraft` and profile fields on the draft/publish/future document schemas (`lib/page-document.ts`, `index.ts`); `collectAssetReferences` profile-avatar reference (`lib/publish-review.ts`).
- `@saas/page-renderer`: `ProfileContent` / `profileInitials` (`lib/profile.tsx`), `ProfileSelection` (`lib/props.ts`), profile integration and opt-in selection (`lib/page.tsx`, `lib/blocks.tsx`, `styles.css`), root exports (`index.ts`).
- `@saas/web`: profile card and commands (`src/editor/profile-card.tsx`, `workspace-commands.ts`, `block-commands.ts`), readiness/publish-review profile labels (`src/editor/content-blocks.ts`, `publish-review-panel.tsx`), preview protocol/message/entry/frame and workspace selection wiring (`src/preview/preview-protocol.ts`, `preview-message.ts`, `preview-app.tsx`, `src/editor/preview-frame.tsx`, `preview-pane.tsx`, `editor-workspace.tsx`, `renderer-labels.ts`), labels in `src/messages/en.json`.
- `@saas/api`: publish review asset revalidation covers the page-profile avatar reference (`src/rpc/publish-review-handlers.ts` through the shared collector) with the fail-closed resolver seam unchanged.

**Dependency and decision references.** D217 separates account identity from the page-scoped public profile; D230 governs the sandboxed renderer/preview and focus restoration; D234 defines draft-owned public profile content, one-time in-limit account-name seeding, required display name at Publish, zero-block profile-only readiness and internal-title separation; D235 defines plain-text bio, independent reorderable social/contact links and explicit public-contact handling; D238 defines immutable avatar asset references, decorative markup without redundant alt and grapheme-safe initials. Inherited D20/D229/D231–D233 safeguards are preserved (public markup stays scriptless except the editor-only opt-in selection, only the eight core blocks render, and profile edits stay local/draft until Publish). Verified dependencies in the checkout: T06.01, T06.03–04, T06.06 and T06.07 are merged on `ben`; T06.11 (image upload pipeline and media library) is absent and O-S6-01 remains open, so avatar upload is delivered as the documented contract/media-picker seam only. The published public host, browser metadata, SEO and social-card generation belong to Spec 7 and are recorded as a handoff, never derived from the internal page title inside this ticket.

**Tests.**

- `packages/api-contract/tests/page-document.test.ts`: internal title stays outside the profile document; publish requires a complete profile while zero blocks are valid; profile field bounds in draft and publish; page-scoped avatar and independent ordered links; plain-text bio never interpreted as markup; profile field error linkage and draft/publish profile bounds.
- `packages/api-contract/tests/publish-review.test.ts`: complete-profile empty page is ready; profile avatar asset reference is collected with `blockId: null`; profile issues link to their fields.
- `packages/page-renderer/tests/render.test.tsx` / `fixtures.ts`: profile `h1` and ordered blocks; avatar through media seam with no redundant alt; initials when absent/unresolved and grapheme-safe one/two-letter derivation; escaped plain-text bio; independent ordered profile links inert/enabled; profile-only zero-block rendering; opt-in selection control.
- `apps/web/tests/editor-workspace-editing.test.tsx`, `block-commands.test.ts`, `content-fields.test.tsx`: over-limit profile input persisted verbatim until fixed; avatar validation/reload/media-picker seam; independent profile links with public-contact disclosure, reorder/remove and cap; profile-only readiness and missing display name; focus selection from the preview message.
- `apps/web/tests/preview-entry.test.tsx`, `preview-frame.test.tsx`: strict ready announcement and repost, ready/select payload and source-window validation, profile selection tab reachability and focus/announcement wiring.
- `apps/web/tests/publish-review.test.tsx`: profile avatar and link issues labeled under Public profile.
- `apps/api/tests/publish-review.db.test.ts` (11 tests): added fail-closed referenced profile-avatar asset coverage; requires guarded `TEST_DATABASE_URL`/real isolated Postgres and could not run in this local checkout.
- `e2e/editor.spec.ts`: T06.13 edit/seed/bio/initials/independent-link flow and pointer/keyboard profile selection run in the desktop and mobile Playwright projects; `e2e/embed.spec.ts` inert preview runs across Chromium/Firefox/WebKit, asserting zero provider requests and the profile selector as the sole button.

**Checks and `pnpm verify`.** Passed all 13 gate steps on Node v26.15.0 / pnpm 12.8.1: `format:check`, `syncpack:lint`, `peers check`, `typecheck` (14/14 projects), `lint`, `lint:urls`, `lint:structural`, `lint:boundaries`, `lint:duplication`, `knip`, unit `test` (147 files / 1973 tests passed), `build` (3/3 apps), and `test:e2e` (359 passed, 10 skipped). The database test suite (`apps/api/tests/publish-review.db.test.ts`, including the new profile-avatar case) could not run here because it needs the guarded `TEST_DATABASE_URL` with Docker Postgres; it follows the established real-Postgres pattern and remains for the repository environment.

**Visual/device evidence.** Playwright exercises T06.13 profile editing and pointer/keyboard selection in desktop and Pixel 7 mobile projects and the inert preview in Chromium, Firefox and WebKit with zero provider requests; the full e2e run regenerates the desktop/360px responsive `test-results/editor-evidence/` captures from the editor suite. Manual rendered-state and device review beyond the automated browser/axe coverage remains O-S6-03.

**Remaining release prerequisites and handoff.**

- T06.11 and O-S6-01: implement the image upload pipeline/media library and provision private R2; supply a real `MediaPickerRenderer` so the existing `avatarAssetId` field and resolver validate ready owned avatar assets and complete the upload flow without a profile-contract change. Until then the editor intentionally exposes no upload UI or placeholder asset and publish review fails closed for any referenced avatar asset.
- Spec 7 (T07.01/T07.08/T07.09): render the public profile and published document through `@saas/page-renderer` on the live host without hydration; derive browser metadata, SEO and share images from the public profile fields and slug, never the internal page title or private account details. This is recorded in `.scratch/stack-reconciliation/decisions_H.md`.
- T08.09/T13.01 and D241: the real Publish workflow must consume the shared readiness contract before publication (required display name, profile/avatar asset readiness) and run the two-account M1 live acceptance with real entitlement; that remains outside this ticket.
