# T06.05 — Link block

Status: closed
Category: enhancement
Blocked by: T06.01, T06.03–04. Thumbnail integration requires T06.11.
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.05](../../../docs/saas/phase-one-tickets%20%282%29.md#t0605-link-block)
Source decisions: D160, D233, D235, D238, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Allow creators to author and preview a Link using the shared destination and asset contracts.

## Why this ticket exists

Link authoring needs a stable destination contract before the public tracking integration.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.05 before proceeding with the blocked work.

## What is already done

Config supplies the 80-character Link title ceiling and `@saas/ui/icons` is the shared Phosphor entry.

## What remains

- [x] Require title and destination at Publish. Allow one curated Phosphor icon or ready thumbnail, and decorative visuals with visible link text.
- [x] Default Highlight and Open in new tab off. Offer the latter for web destinations and indicate it accessibly.
- [x] Apply the four-scheme validator to Link, linked images and inline links, with the restricted email and phone shapes. Preserve invalid partial input through the local buffer.
- [x] Expose the typed handoff for Spec 7 public tracking, redirect identities, link checks, optional unfurls and QR. Keep direct contact links separate from redirect handling.
- [x] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D160, D233, D235, D238. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [x] The editor validates accepted schemes, reports malformed destinations and shows the selected visual correctly.
- [x] Preview retains visual fidelity while disabling navigation. The Spec 7 handoff distinguishes tracked web destinations from direct contact targets.

## Test requirements

Exercise schema boundaries, labels, accessible new-tab behavior, icon/thumbnail exclusivity and preview. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Live redirects, unfurls and QR are Spec 7 work. Theme options belong to Spec 8.

## Comments

**Final report — T06.05 Link block (branch `spec6/t0605`)**

- **Delivered:** A self-contained Link block vertical slice. `@saas/config` gains the `./link-visuals` root entry (`linkIconKeys`: `link`, `globe`, `envelope`, `share-network`, `calendar`, `credit-card`, `chart-bar`, `file-text`, `image`, `users`, `house`, `question`; `LinkIconKey`). `@saas/ui/icons` maps every key exhaustively through `curatedLinkIcons`. `@saas/api-contract` extends `lib/page-document.ts` so Publish requires Link `title` and `destination`, allows one curated `icon` or ready `thumbnailAssetId` exclusively in draft and publish, defaults `highlight` and `openInNewTab` off, and rejects `openInNewTab: true` for non-web destinations; linked images accept the shared optional `destination`; inline links reuse the four-scheme validator; `linkDestinationKind` classifies `web`/`email`/`phone`. `lib/link-handoff.ts` exposes the typed Spec 7 handoff (`linkHandoffSchema`, `linkBlockHandoff`) separating tracked web redirect identities (link check required, optional unfurl, link-short-URL QR) from direct untracked email/phone targets. `@saas/page-renderer` renders a Link block with its decorative visual (curated icon or ready thumbnail through `MediaPresentation`, local fallback when unresolved), visible title, Highlight, web-only accessible `opensInNewTab` indication and inert/enabled anchors, plus linked image anchors and inline links. `apps/web` adds the standalone `src/editor/link-fields.tsx` (required title/destination, curated icon or UUID thumbnail visual exclusive, default-off Highlight, web-only Open in new tab that clears when the destination leaves web, pending staging for invalid partial input, read-only disabling) matching T06.03 inspector callbacks, the `editor.inspector.*` catalog copy, and `labels.opensInNewTab` in the preview message protocol. README, AGENTS and GLOSSARY updated for `packages/config`, `@saas/ui`, `@saas/api-contract`, `@saas/page-renderer` and `apps/web`.
- **Affected entry points:** `@saas/config/link-visuals`; `@saas/ui/icons`; `@saas/api-contract` root (`lib/page-document.ts`, `lib/link-handoff.ts`); `@saas/page-renderer` root + `./styles.css`; `apps/web` `src/editor/link-fields.tsx`, `src/preview/preview-message.ts`, `src/messages/en.json`.
- **Decisions applied:** D160 (link title 80-character ceiling), D233 (strict draft/publish shared validators), D235 (required title/destination, curated icon or ready thumbnail decorative visual, default-off Highlight and web-only new-tab with accessible indication, four-scheme destinations, tracked web vs direct untracked contact links), D238 (media presentation seam for ready thumbnail).
- **Tests:** `packages/api-contract/tests/page-document.test.ts` (four-scheme destinations on Link, linked images and inline links; icon/thumbnail exclusivity; web-only new-tab; host/credential rejections), `packages/api-contract/tests/link-handoff.test.ts` (web redirect vs direct contact handoff and kind/destination cross-check), `packages/page-renderer/tests/render.test.tsx` (curated icon mapping, decorative visuals, Highlight/new-tab classes, accessible new-tab text, inert mode, linked image anchors), `packages/ui/tests/guardrails.test.ts`, `apps/web/tests/link-fields.test.tsx` (7 tests covering validation, partial pending input, exclusive visual and selected status, default-off/web-only new-tab, clearing on destination change, read-only), `apps/web/tests/i18n.test.ts`, and the preview entry/frame suites. Also repaired pre-existing branch-merge drift in `apps/web/tests/pages.test.tsx` typecheck and `e2e/auth.spec.ts` (T06.02's onboarding title/slug button and the `Pages` primary nav link) with no product-code change.
- **Checks:** `pnpm verify` passed all 13 steps (format, syncpack, peers, typecheck, lint, hardcoded URLs, structural, boundaries, duplication, knip, unit tests, build, Playwright e2e).
- **Integration handoff and remaining prerequisites:** T06.03's editor shell and block inspector are not present on `ben-spec6` yet, so `LinkFields` ships standalone against the documented `onBlockInspector` callback shape and is mounted when T06.03 integrates; T06.11's media picker supplies a ready `thumbnailAssetId`; Spec 7 consumes `linkBlockHandoff` for public tracking and keeps email/phone direct; O-S6-03 rendered-state visual review remains open for the milestone gate.
