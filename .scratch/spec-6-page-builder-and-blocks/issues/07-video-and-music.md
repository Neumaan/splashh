# T06.07 — Video and Music

Status: closed
Category: enhancement
Blocked by: T06.01, T06.03–04. Public activation requires Spec 7 and applicable Spec 15 decisions.
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.07](../../../docs/saas/phase-one-tickets%20%282%29.md#t0607-video-and-music-embed-blocks)
Source decisions: D20, D224, D236, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Build Video and Music block authoring, parser, preview and public player presentation.

## Why this ticket exists

Creators need supported media players without embedding arbitrary markup or contacting providers during editing.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.07 before proceeding with the blocked work.

## What is already done

The shared renderer contract comes from T06.04. The provider allowlist is settled in D236.

## What remains

- [x] Accept the exact HTTPS hosts and paths in D236. Parse locally or at the API boundary with no provider request on save. Preserve only required content identifiers, including Vimeo hash and Apple track selector.
- [x] Use accessible titles, local posters or placeholders and persistent provider links. Keep preview free of third-party activation.
- [x] Give the public host enough data to activate the official iframe after visitor action and applicable consent, using a scoped CSP and a feature-local interaction.
- [x] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D20, D224, D236. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [x] Only the approved URL forms resolve to an embed. Unsupported paths receive field errors.
- [x] The public representation has zero provider network activity before activation and consent. The provider link remains visible.

## Test requirements

Use table-driven provider URL fixtures and real-browser network observation for activation and preview. Keep provider-restricted playback separate from parser acceptance. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Arbitrary embeds, provider SDKs, background metadata calls and wider provider catalogs are excluded.

## Comments

**Final report — T06.07 Video and Music (branch `spec6/t0607`)**

- **Delivered:** A Video/Music block vertical slice for authoring, parsing, preview and the public-host activation seam. `@saas/config` gains the `./provider-embeds` root entry (`providerEmbedPolicy`, `providerEmbedFrameOrigins`, `providerEmbedKinds`, `providerEmbedProviderIds`, plus types) as the single D236 allowlist of exact HTTPS hosts, supported paths and official frame origins. `@saas/api-contract` gains `lib/provider-embeds.ts` (pure local `parseProviderShareUrl`, `videoShareUrlSchema`, `musicShareUrlSchema`, `ProviderEmbed`) wired into draft/publish `page-document.ts`; it accepts only approved URL forms, rejects non-HTTPS, credentials, ports including `:443`, fragments, over-length or untrimmed input, duplicate required parameters, unsupported paths and reserved SoundCloud segments, preserves Vimeo privacy hashes and Apple's `i` track selector, and derives only official iframe URLs with unrelated tracking and playlist context stripped. `lib/embed-handoff.ts` exposes the typed `embedBlockHandoffSchema`/`embedBlockHandoff` to the public host, re-parsing the canonical URL and checking provider, official `embedUrl` and exact `frameOrigin`. `@saas/page-renderer` renders Video/Music through `MediaPresentation` with provider-specific accessible titles from `RendererLabels.embedTitles`, local placeholders and persistent provider links, and remains inert (no `href`, `target` or `rel`) in inert mode. `apps/web` adds standalone `src/editor/embed-fields.tsx` (`VideoFields`, `MusicFields`) with trimmed URL validation against the contract schemas, field errors, pending staging for partial input, read-only disabling and the existing `onUpdateData` callback shape, plus `editor.inspector.videoUrl*`/`musicUrl*` catalog copy; the preview protocol now requires complete `embedTitles` and renders local inert presentation with zero provider activation. `@saas/security` adds optional `frameSources` to `contentSecurityPolicy`, emitting scoped `frame-src` only when non-empty while preserving the previous eight-directive output otherwise. `apps/marketing` adds the `EmbedActivation.astro` public-host seam: server-rendered accessible provider title, local placeholder, activation control and persistent canonical provider link, strict handoff validation, fail-closed `consentGranted = false` default, and a feature-local vanilla activation script (no host player SDK or React hydration) that re-checks HTTPS and the exact allowlisted frame origin before creating the official iframe only after visitor action when the host supplies consent; catalog copy lives under `embed.*` with mapping in `src/lib/embed.ts`. Profile pages remain zero-JS by default; README, AGENTS and GLOSSARY were updated for `packages/config`, `packages/api-contract`, `packages/page-renderer`, `packages/security`, `apps/web` and `apps/marketing`. O-S6-02 remains open and is recorded in `.scratch/stack-reconciliation/decisions_H.md` naming T06.07/T07.01; no Spec 15 consent category, copy or production grant was invented.
- **Affected entry points:** `@saas/config/provider-embeds`; `@saas/api-contract` root (`lib/provider-embeds.ts`, `lib/embed-handoff.ts`, `lib/page-document.ts`); `@saas/page-renderer` root (`lib/blocks.tsx`, `lib/props.ts`); `@saas/security` root (`lib/headers.ts`); `apps/web` `src/editor/embed-fields.tsx`, `src/preview/preview-message.ts`, `src/messages/en.json`; `apps/marketing` `src/components/EmbedActivation.astro`, `src/lib/embed.ts`, `src/messages/en.json`, test-only `tests/fixtures/embed/`; root `playwright.config.ts`, `playwright.embed.config.ts`, `e2e/embed.spec.ts`, `e2e/support/embed-server.ts`.
- **Decisions applied:** D20 (server-rendered public HTML, feature-local interaction without host SDK/React hydration), D224 (Video/Music blocks and media presentation seam), D236 (settled provider allowlist, exact URL parsing, official iframe URLs, persistent provider link, visitor action plus consent with scoped `frame-src`). O-S6-02 recorded as an open prerequisite rather than guessing Spec 15 consent.
- **Tests:** `packages/config/tests/provider-embeds.test.ts` (allowlist invariants), `packages/api-contract/tests/provider-embeds.test.ts` (table-driven share-URL fixtures, identifier preservation, tracking/playlist stripping and rejection cases), `packages/api-contract/tests/page-document.test.ts` (Video/Music draft/publish and handoff), `packages/page-renderer/tests/render.test.tsx` (accessible titles, placeholders, provider links, inert mode), `packages/security/tests/headers.test.ts` (scoped `frame-src` and unchanged default policy), `apps/web/tests/embed-fields.test.tsx` (18 tests: URL validation, field errors, pending staging, read-only), `apps/marketing/tests/embed.test.ts` and i18n tests (catalog/provider mapping), and `e2e/embed.spec.ts` (4 real-browser tests across Chromium, Firefox and WebKit = 12 runs: fixture CSP scopes `frame-src` to configured provider origins without wildcard; denied consent makes zero provider requests before and after click with persistent provider links visible; test-only granted consent makes zero provider requests before keyboard/click activation, then loads official YouTube and Apple Music iframes with tracking/playlist stripped and Apple `i` preserved; published preview renders inert groups/placeholders with zero provider requests). Provider playback restrictions remain separate from parser acceptance; provider hosts are intercepted locally in the browser tests (no live provider dependency).
- **Checks:** `pnpm verify` passed all 13 steps (format, syncpack, peers, typecheck, lint, hardcoded URLs, structural, boundaries, duplication, knip, unit tests, build, Playwright e2e). Unit tests: 130 files, 1,682 tests passed. Playwright e2e: 341 passed, 10 pre-existing skipped, 0 failed.
- **Visual and device evidence:** Real-browser network observation and keyboard activation were exercised in Chromium, Firefox and WebKit via the test-only fixture and the built preview artifact. This fixture/template is test-only and does not prove a consuming public creator route; no manual accessibility audit, actual device acceptance or production consent flow is claimed. O-S6-03 rendered-state visual review remains open for the milestone gate.
- **Integration handoff and remaining prerequisites:** T06.03's editor shell and block inspector are not on this branch, so `VideoFields`/`MusicFields` ship standalone against the documented inspector callback shape and are mounted when T06.03 integrates. Spec 7/T07.01 consumes `embedBlockHandoff` on the public creator route, wires the approved Spec 15 consent gate (O-S6-02), applies the scoped `frame-src` policy for the exact `providerEmbedFrameOrigins` on the public response, and replaces or augments the test-only fixture evidence with a real public-route network observation; the production host remains fail-closed until then. Preview activation remains intentionally unwired. O-S6-02 (Spec 15 disclosure/consent categories, copy, establishment and storage) blocks T06.07 release and T07.01 public host wiring; O-S6-03 blocks the milestone rendered-state review.
