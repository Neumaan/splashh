# Spec 5 — UI/UX scaffold

Status: ready-for-agent
Category: enhancement
Confirmed: 2026-12-14 (Q1–Q37; owner confirmed shared understanding and recording)
Source tickets: `docs/saas/phase-one-tickets (2).md` §10, T05.01–T05.18
Source decisions: `.scratch/stack-reconciliation/decisions_H.md` D204–D227; inherited D8, D54, D95, D97, D108, D115, D117, D121, D133–D135, D158, D168, D182–D203
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9 and Spec 5 planned contract
Implementation tickets: one per T05 ticket under [issues](./issues/)
Milestone: M0–M8, independently accepted releases
Depends on: Specs 1–4 and feature-owned contracts per §5; inspected base `00262e4` with uncommitted Spec 4 work, not a verified Spec 4 completion commit
Builds: the shared UI contract, migrated existing account/auth flows and later non-feature/marketing/utility presentation; feature behavior remains with its owning spec.

## 0. How an agent should read this spec

This is the approved implementation contract, not a claim that any Spec 5 screen is delivered. The full horizon is M0–M8; the initial foundation must be independently verifiable.

1. **Preserve working Spec 4 behavior.** Migrate presentation and messages without rebuilding auth, adding mandatory email verification or guessing that dirty workspace code is a proven handoff.
2. **No guessed values or fake surfaces.** Config owns product policy, theme tokens own visual constants and message files own words. Unimplemented features remain absent.
3. **English only and neutral utilities.** A reusable i18n API does not authorize translated production locales, and public utility pages do not inherit creator appearance in phase one.
4. **Acceptance belongs to each release.** Gallery/template checks do not prove real feature wiring, actual device support, operator-verified identity or approved artwork/content.
5. **Review missing visual states.** Use approved notebook foundations; dark tokens and derived states require actual review evidence, not an invented approval.

### Source of truth and precedence

`.scratch/stack-reconciliation/decisions_H.md` (working authority; D204–D227 also appended to `decisions.md`) → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec and its tickets. Older source documents remain historical inputs; §5 explicitly reconciles their wording instead of silently copying contradictions. What is not overridden remains in scope. Read the decision rows, root AGENTS, architecture, this spec/owning ticket and each touched directory's AGENTS/README/GLOSSARY before code changes.

## 1. Problem Statement

The overview calls Spec 5 M0 and proposes only sample pages as done. The 18 source tickets span M0–M8 and include the entire non-feature interface and marketing website. Canvas screenshots contain obsolete auth/pricing/domain claims and only selected states. Without a reconciled contract, downstream features would invent different UI, copy, ownership and accessibility rules, or ship fake screens to satisfy a scaffold.

## 2. Solution

Ship an independently verified M0 foundation: notebook tokens in two modes, needed primitives/feedback, dashboard shell, source-only i18n and migration of working Spec 4 auth/account flows. Deliver remaining screens/templates by §5 dependencies; each actual screen requires real data/actions and release evidence. Shared utility pages use a lightweight neutral design. Feature routes and Home sections grow only when implemented. Success never means a gallery with fictional users/metrics or an English-only app displaying a nonfunctional language selector.

## 3. Current state

### 3.1 Present in the inspected workspace

Inspected on 2026-12-14 at HEAD `00262e4`, branch `feat/spec-4-auth-accounts`, with substantial pre-existing tracked/untracked Spec 4 changes. That SHA is the inspection base, not a claim that uncommitted changes are included or verified.

- `packages/ui` owns source-only primitives/theme by its local AGENTS; the current entry remains a scaffold, not the approved component system.
- `packages/config` already exposes independent root entries for site/plans/routes/limits/defaults. Languages are en/[en]; current defaults/auth policy exist separately from new UI policy.
- `apps/web` contains Spec 4 router/auth/account/message files in the working tree, including `src/messages/en.ts`. Migrate these after verifying that handoff; do not overwrite its existing work.
- `packages/example` is the permanent source-only package template. No `packages/i18n` was present at inspection.
- The canvas index/design-system and seven mapped image files exist locally. Tokens/control contrast and absent dark designs are documented there.

### 3.2 Recorded but not delivered

D204–D227 are settled. Recording this specification installs no libraries, creates no application package/schema and delivers no new UI. Theme assets/dark states, real device/manual results, legal identity and approved release content remain explicit §11 dependencies.

### 3.3 Verified environment facts

The shell initially resolves Node 24 and a broken pnpm launcher. Installed Node 26.13.1 and cached pnpm 12.8.1 are available; use those without lowering repository pins. Final gate results for this documentation work are recorded separately and never stand in for future feature acceptance.

## 4. User Stories

1. As a creator, I can complete existing auth/account flows using accessible shared controls on desktop and mobile without changed security policy.
2. As a visitor, I receive readable English public utility screens and working links/actions, without inheriting the wrong brand from another page on the account.
3. As a creator, I see only available role-permitted navigation and Home capabilities, with useful states when an implemented feature has no data.
4. As a user, my explicit platform color preference crosses sibling hosts and survives reload without a flash; public creator appearance stays independent.
5. As an editor, I can safely leave a saved draft, refuse discarding unsaved work and postpone an app update without another tab losing edits.
6. As a developer, I use typed ICU messages and shared formatters through root APIs while each surface owns its words.
7. As a release operator, I can identify exactly which content, legal verification, designs, device checks and real API wiring block a particular release.

## 5. Ticket coverage

All source-ticket build/acceptance/test asks remain binding except explicit D204–D227 amendments below. Each item has its own implementation issue; none is closed by this recording task.

### T05.01 — Design tokens and Tailwind theme

- **Requirement / source asks:** source T05.01 remains in scope except the explicit rulings here; Define shared Tailwind v4 semantic tokens, light/dark modes, contrast checks, prepaint preference application and self-hosted fonts. Correct the control-border gap.
- **Milestone / dependencies:** M0. Requires T01.02; T02.01; O-S5-01; O-S5-04 for persistence.
- **Acceptance:** Both modes render without flash; explicit mode crosses platform hosts and follows navigation/focus changes; System follows device preference. Invalid/absent cookie falls back safely.
- **Tests:** Contrast and token guardrails; theme-cookie/default/expiry tests; real first-paint and cross-host/focus tests; forced-colors/reduced-motion checks.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D205–D207, D219, D221, D224, D226. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** Dark values are designed/reviewed here, never accepted merely by computing an inversion.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.01](./issues/01-design-tokens-and-tailwind-theme.md).

### T05.02 — Component library

- **Requirement / source asks:** source T05.02 remains in scope except the explicit rulings here; Deliver source-only shadcn/Radix primitives needed by shell/auth/account, one Phosphor entry, and gallery states. Keep the complete source-ticket component inventory assigned below.
- **Milestone / dependencies:** M0 foundation; specialized additions by consuming milestone. Requires T05.01.
- **Acceptance:** Every delivered interactive primitive supports keyboard, labels, focus, disabled/loading/error states and caller-supplied copy; imports are tree-shakeable.
- **Tests:** Testing Library/user-event through public entry points; production exclusion of gallery; representative consumer checks.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D208, D211, D221, D226. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** T06.02 consumes Table/Pagination/filter controls; T06.03 consumes editor controls/Tag input; T06.11 consumes File dropzone/Progress; T08.07 consumes CSS editor; T12.08 consumes Date picker; T14.06 consumes chart/table wrapper. Deliver before each consumer closes.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.02](./issues/02-component-library.md).

### T05.03 — Feedback and data patterns

- **Requirement / source asks:** source T05.03 remains in scope except the explicit rulings here; Shared form wiring, API-code-to-message mapping, inline status/errors/banners, destructive dialogs, dirty-work coordinator and query conventions.
- **Milestone / dependencies:** M0 foundation; specialized additions by consuming milestone. Requires T05.02; T02.03; T05.15 message core.
- **Acceptance:** Failed validation preserves input and points to fields; inline-first status announces politely; off-screen confirmation toast follows 8-second paused timer policy; deleting account/page requires typed confirmation.
- **Tests:** Component tests for validation, persistent errors, dialogs, toast timeout/pause/dismiss, dirty versus saved draft, recovery and keyboard focus.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D210, D212, D214, D221. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** Table/pagination patterns join T06.02; chart wrapper with accessible table alternative joins T14.06. Optimistic rollback applies only where owning API semantics permit it.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.03](./issues/03-feedback-and-data-patterns.md).

### T05.04 — Dashboard app shell and navigation

- **Requirement / source asks:** source T05.04 remains in scope except the explicit rulings here; Migrate working React Router data routes into shared shell with auth guards, route boundaries/titles, grouped sidebar and drawer, banner slots and page headers.
- **Milestone / dependencies:** M0. Requires T05.01–T05.03; T05.15 core; verified Spec 4 auth/account handoff.
- **Acceptance:** Only registered/implemented/role-permitted routes appear; empty groups vanish; account items remain at bottom; unregistered routes show not-found and API authorization remains authoritative.
- **Tests:** Desktop/mobile Playwright auth/navigation; drawer Escape/navigation/focus restoration; role-based route visibility/refusal; dirty navigation.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D204, D213, D214, D216, D221. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** Page switcher appears when T06.02 supplies a real pages contract, not a fake M0 list. Keep noindex/robots policy.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.04](./issues/04-dashboard-app-shell-and-navigation.md).

### T05.05 — Authentication screens

- **Requirement / source asks:** source T05.05 remains in scope except the explicit rulings here; Move existing Spec 4 signup/signin/reset/2FA/recovery/consent/reactivation flows onto shared components and JSON catalogs without changing backend rules.
- **Milestone / dependencies:** M0 migration; later states only when real behavior exists. Requires T05.04; verified T04.01–T04.03 behavior; T05.15.
- **Acceptance:** All working auth and recent-auth states remain reachable and accessible. Keep 15–128 passwords, 18+/Terms consent, no account-enumerating errors, Google linking guards and deletion-grace gate.
- **Tests:** Real desktop/mobile auth journeys; password-manager-friendly controls; no invented email-verification gate; embedded-browser external-path/copy-link fallback.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D182–D203, D205, D207–D214, D222, D227. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** Source T05.05 verify/resend wording is conditional on actual approved API behavior; D187 removed mandatory sign-up verification. Do not reintroduce it or defer working reset merely because the old ticket said M3.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.05](./issues/05-authentication-screens.md).

### T05.06 — Account, profile, and settings screens

- **Requirement / source asks:** source T05.06 remains in scope except the explicit rulings here; Migrate user account/security/session/export/deletion settings. Add later sections only with their real APIs; keep public-page identity separate.
- **Milestone / dependencies:** M0 existing account/security/data flows; later sections by feature milestone. Requires T05.04; verified Spec 4 account contracts; T09.07 for Sender details.
- **Acceptance:** Changes persist after reload; recovery codes are one-time display; deletion uses recent auth plus typed confirmation; timezone stays IANA. Hide one-language controls and unsupported notification sections.
- **Tests:** Real settings persistence/security/export/deletion flows; data scope and role refusals; keyboard/error states.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D207, D212, D217, D221. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** T06.13 owns public profile fields; T06.11 avatars; T09.07 business sender details; feature tickets own notification preference contracts. No account avatar/bio endpoint invented here.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.06](./issues/06-account-profile-and-settings-screens.md).

### T05.07 — Dashboard home

- **Requirement / source asks:** source T05.07 remains in scope except the explicit rulings here; Build real onboarding/account Home first, progressively adding page status/actions, statistics and useful empty states.
- **Milestone / dependencies:** M0 account/onboarding baseline; M1–M8 sections by capability. Requires T05.04; T04.05 existing onboarding state; T06.02/T08.09 page capabilities; T14.06 analytics/feed follow-up.
- **Acceptance:** Unavailable sections are absent; available empty features have actionable empty states; all links go to working routes; selected-page context applies to page-specific cards.
- **Tests:** New-user/account notices tests; later feature-provided nonempty/empty/error states; owner-scoped Home data and links.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D204, D216, D217. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** T14.06 follow-up owns activity-feed contract, event set, ordering/timestamps/access and wiring. Subscriber/booking summaries wait for Specs 10/12 contracts; exact feature metrics stay with those owners.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.07](./issues/07-dashboard-home.md).

### T05.08 — Public utility page template

- **Requirement / source asks:** source T05.08 remains in scope except the explicit rulings here; Shared lightweight Astro utility layout and success/expired/used/error/rate-limit states with legal/report integration slots.
- **Milestone / dependencies:** M3 template; consuming flows at their feature milestones. Requires T05.01; T05.02; T05.15; feature-owned API contracts.
- **Acceptance:** No theme or branding-preference inheritance in phase one; validated page association still routes submissions/bookings. Zero client JS by default, enhanced only for a working flow.
- **Tests:** Template/state rendering, messages, axe/responsive/performance; consuming feature adds real flow tests.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D207–D210, D218, D221–D225. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** No T08.01 theme dependency. Specs 9/10 own subscription confirmation, Spec 11 quiz, Spec 12 booking, Spec 7 report routing. A template does not close those flows.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.08](./issues/08-public-utility-page-template.md).

### T05.09 — Marketing site shell

- **Requirement / source asks:** source T05.09 remains in scope except the explicit rulings here; Astro header/footer/skip link/menu, SEO metadata, configured canonical/social assets, true 404/500 templates and storage-notice presentation hooks.
- **Milestone / dependencies:** M0 basic shell; M8 complete release. Requires T05.01; T05.15; O-S5-02–O-S5-05 as applicable.
- **Acceptance:** Navigation contains working destinations; shared light/dark mode has no flash; English-only has no switcher; M8 footer renders verified legal identity; unknown routes return 404.
- **Tests:** Real HTTP status/metadata/link tests; accessibility/responsive/bundle checks; deploy compression and approved storage notice evidence.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D206, D207, D219, D220, D223, D224. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** Unapproved marketing content is not published to fill the shell. Site schema/SEO renders only real organization details.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.09](./issues/09-marketing-site-shell.md).

### T05.10 — Landing page

- **Requirement / source asks:** source T05.10 remains in scope except the explicit rulings here; Render source-ticket landing sections from approved English catalogs/content and optimized sized imagery.
- **Milestone / dependencies:** M8. Requires T05.09; T16.01; approved artwork/claims.
- **Acceptance:** Claims match shipped Pages/Newsletter/Quizzes/Booking; CTAs work; no placeholder examples or deferred custom-domain promise; no layout shift from unsized imagery.
- **Tests:** Real links, metadata, responsive/axe and performance checks; T16 content approval.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D207, D219, D223, D225, D227. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** Example gallery/secondary destinations only when approved actual content exists; do not publish canvas demo identities/metrics.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.10](./issues/10-landing-page.md).

### T05.11 — Features pages

- **Requirement / source asks:** source T05.11 remains in scope except the explicit rulings here; Features overview and shared detail-page template for Pages/customization, Newsletter, Quizzes, Booking and Analytics, with approved claims/images/related links.
- **Milestone / dependencies:** M8. Requires T05.09; T16.01; implemented owning product capabilities.
- **Acceptance:** Every published claim matches real phase-one behavior; pages are reachable/in sitemap; destinations work and approved content exists.
- **Tests:** Content approval evidence, link/sitemap/metadata checks, accessibility/responsive/budget checks.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D219, D223, D225. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** Spec 16 owns positioning and final publication inventory; the feature-detail template can pass separately from content release.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.11](./issues/11-features-pages.md).

### T05.12 — Pricing page

- **Requirement / source asks:** source T05.12 remains in scope except the explicit rulings here; One Pro plan card from config, monthly/yearly prices/limits and message-layer inclusive-tax/FX/interval labels, billing FAQ and real signup CTA.
- **Milestone / dependencies:** M8. Requires T05.09; T02.01; T13.01; approved billing FAQ.
- **Acceptance:** Reflect D97/config values, no free plan or trial/comparison table; en-US formatting; no guessed exchange rates or claims about unimplemented payment behavior.
- **Tests:** Config-driven rendering and limits/format tests; links/accessibility; approved billing FAQ and budget evidence.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D97, D207–D210, D219, D223. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** Checkout adaptive currency remains Spec 13/Dodo behavior; do not invent a frontend currency converter.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.12](./issues/12-pricing-page.md).

### T05.13 — Blog templates

- **Requirement / source asks:** source T05.13 remains in scope except the explicit rulings here; Astro MDX collections/schema, index/pagination/post/category/related/RSS/social metadata and typography.
- **Milestone / dependencies:** M8. Requires T05.09; T16.01 approved real posts for publication.
- **Acceptance:** Drafts excluded; unknown posts 404; approved posts have correct metadata/RSS/sitemap and readable print/prose treatment.
- **Tests:** Schema/build/RSS/draft-exclusion tests and responsive/accessibility/performance checks; samples in test fixtures only.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D207, D219, D223, D225. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** Spec 16 owns authors/categories/topics/schedule/content; no sample post in production to satisfy acceptance.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.13](./issues/13-blog-templates.md).

### T05.14 — Legal and information page templates

- **Requirement / source asks:** source T05.14 remains in scope except the explicit rulings here; Long-text template with TOC/date/version/print styles, approved legal documents, and configured Contact/support surface.
- **Milestone / dependencies:** M8; earlier legal presentation where existing auth needs it. Requires T05.09; T15.06 approved content/version policy; O-S5-03.
- **Acceptance:** Required Terms/Privacy/Content/Cookie/Refund/Contact pages contain approved real text and working links; verified platform legal identity renders where applicable.
- **Tests:** Content-present/version/date/link/print/accessibility checks and operator identity evidence.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D219, D220, D224, D225. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** No invented legal text or address. Spec 15 resolves notice/categories/consent and legal release content.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.14](./issues/14-legal-and-information-page-templates.md).

### T05.15 — Localization infrastructure

- **Requirement / source asks:** source T05.15 remains in scope except the explicit rulings here; Create @saas/i18n core before shell integration; English JSON catalogs, typed message keys/ICU slots, thin surface adapters, Intl helpers and validation/guardrails.
- **Milestone / dependencies:** M0. Requires T02.01; source-only package/template conventions.
- **Acceptance:** React/Astro/email share root API with surface-owned copy; complete English and safe fallback; pseudo/add-language test works without changing runtime policy.
- **Tests:** ICU/key/argument/rich-slot/format/fallback tests; type checks; source scanner fixtures; minimal Astro rendering plus React consumer; no global mutable request locale.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D207–D210, D226. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** Break old circular T05.04 dependency: implement core, then shell integration. Copy packages/example only during implementation; no i18n package/code/dependency is created by this documentation work.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.15](./issues/15-localization-infrastructure.md).

### T05.16 — Language and locale handling

- **Requirement / source asks:** source T05.16 remains in scope except the explicit rulings here; Apply en/en-US/LTR configuration and preserve account timezone; hide one-language settings/switchers and keep unprefixed marketing URLs.
- **Milestone / dependencies:** M0 English policy integration; future locales deferred. Requires T05.15; T05.04/T05.09 consumers.
- **Acceptance:** No unsupported language UI or multilingual/RTL promise; pseudo-locale stays dev/test; server/client formatting agree with explicit locale/timezone.
- **Tests:** English/default/fallback/hidden-controls and URL/lang/dir tests; future-language config/catalog scenario stays a test fixture.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D207, D209, D221. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** Do not build dormant locale preference database fields or localized routing for the English-only release. Future language expansion reopens those decisions.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.16](./issues/16-language-and-locale-handling.md).

### T05.17 — Installable web app

- **Requirement / source asks:** source T05.17 remains in scope except the explicit rulings here; Configured manifest/icons/standalone metadata, public-shell-only service worker, offline fallback, install guidance and user-approved cross-tab update flow.
- **Milestone / dependencies:** M3. Requires T05.04; T05.03 dirty-work coordinator; O-S5-02/O-S5-04.
- **Acceptance:** No API/private HTML/data enters caches; web still works without installation; update waits for pending/failed saves and unsaved work in every affected tab.
- **Tests:** Manifest/real service-worker cache inventory tests; fresh/install/offline/update cycles, two tabs with dirty/pending/failed/saved-unpublished work; no forced activation on missing acknowledgement.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D214, D215, D219, D224. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** No push or offline editing. Theme preference cookie is not an auth credential and no cache stores auth responses.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.17](./issues/17-installable-web-app.md).

### T05.18 — Accessibility, responsive, and visual quality baseline

- **Requirement / source asks:** source T05.18 remains in scope except the explicit rulings here; Dev gallery, shared UI acceptance checklist, automated meaningful-state coverage, real zoom/text resizing, browser/device and screen-reader evidence, performance gate.
- **Milestone / dependencies:** M0 and every later release. Requires T05.01–T05.04; affected delivered screens; O-S5-01/O-S5-07.
- **Acceptance:** In-scope AA defects block; gallery absent in production; 320 reflow/actual 400% zoom/200% text/forced colors/reduced motion pass; all promised real-device checks documented.
- **Tests:** CI component/Playwright/axe/bundle checks plus actual browser zoom and recorded manual screen-reader/device sessions; shared changes exercise consuming flows.
- **Current state:** not accepted as Spec 5 implementation; see verified workspace inventory in §3.
- **Settled decisions:** D211, D221–D225. All cross-cutting D204–D227 rules still apply.
- **Work remaining / assigned follow-ups:** Maintain release evidence per milestone instead of claiming all M0–M8 functionality is delivered by a gallery.
- **Decisions needed:** no interview decision remains. Honor named delivery blockers; record any newly discovered missing value before dependent work.
- **Implementation issue:** [T05.18](./issues/18-accessibility-responsive-and-visual-quality-baseline.md).

## 6. Implementation Decisions

### 6.1 Inherited pins

Node 26/pnpm 12.8.1, source-only @saas packages, package-root exports, no cycles and no server-only imports into browsers/Workers. Config stays a pure leaf. shadcn/Radix + Tailwind v4 @theme + Phosphor remain pinned. React Compiler is web-only; preserve the working Spec 4 XState machine rather than installing another machine. API data crosses only @saas/api-contract; use scoped queries, AppError vocabulary and existing authorized outbound transports. Significant actions use the existing event catalog; missing catalog/API decisions belong to their owner, never a temporary browser tracker.

### 6.2 Settled decisions and action

D204–D227 in the decision log are normative; §5 maps them to work. D206 explicitly narrows D133 with a non-auth preference cookie only. D207 extends D158's current policy into an English-only release. D218 overrides the source utility two-mode requirement. D212 overrides blanket toasts/two-press destructive confirmation. D211 moves specialized components to first consumers without deleting them from scope.

### 6.3 Engineering shapes

**N1 — source-only i18n.** Copy packages/example to packages/i18n during T05.15; root entry files expose the small formatter/message APIs and runtime-safe adapters. Keep internals private and React optional to core so Astro/email need not load a dashboard. No global mutable locale in concurrent SSR. Surface-owned English JSON catalogs have semantic namespaced keys; validate syntax, required keys and placeholder types. Type-check typed calls and validate runtime caller values at the formatter seam. ICU rich slots receive safe renderer elements; do not use raw HTML sinks. Request fallback remains supported internally, but production resolution accepts only configured en. Preserve English Unicode user content without pretending automatic translation exists.

**N2 — configuration.** Extend existing independent config entries for theme modes/default, preference cookie name/domain/365-day lifetime, locale en/en-US, approved asset references/font definitions, eight-second toast duration and performance/support policy. These are planned responsibilities, not new runtime config code in this documentation task. UI CSS @theme owns palette/type/spacing/radius/shadow/z-index/motion/breakpoint values; apps consume tokens. Deployment origins remain typed env; operational switches remain settings. Config can name message keys but never becomes a duplicate copy catalog.

**N3 — theme and cache.** Read the small shared cookie before first paint and observe system preference. Persist explicit changes only; validate values and resync on navigation/tab focus. Public HTML/cache keys remain preference-independent; browser-side theme application must not introduce Set-Cookie/Vary into cacheable responses. Authentication cookies remain separately protected and host-only. Inventory the preference cookie and obtain the Spec 15 classification before persistence ships.

**N4 — feedback and forms.** React Hook Form/Zod wiring preserves values on validation failure; localize API errors by shared code. Field errors use aria-describedby, status uses polite announcements and persistent notices stay actionable. Keep editing is the default dirty-work action. A saved unpublished draft is not dirty just because it is unpublished. Timers use configured eight seconds and pause during hover/focus; essential actions never live only in a toast.

**N5 — app update coordinator.** Download without automatic activation; show persistent Update now/Later. Gather actual clean/saved state from affected open clients; dirty, pending, failed or unacknowledged clients prevent forced activation/reload. Re-evaluate when work is resolved or a client closes. Preserve existing draft recovery; beforeunload is a limited warning, not storage. Service-worker allowlists cover public versioned shell assets/fallback only; tests inspect actual caches for private response exclusion.

**N6 — semantic implementation.** Canvas runtime restrictions are not product constraints. Use native semantic tables/controls where appropriate; do not port demo data or div tables merely because the canvas could not loop inside a table. Shared primitives take props, not API clients or app state. Registry visibility does not replace server authorization. Production builds must exclude the gallery and pseudo-locale.

**N7 — measurements.** Config ceilings: initial dashboard JS 250 KiB, ordinary marketing JS 20 KiB, CSS 50 KiB and fonts 200 KiB. For a cold route count every shared/preloaded/automatically fetched pre-interaction resource, including third parties; CSS/fonts are totals for that initial route. Use fixed gzip settings for JS/CSS, compressed font sizes, 1024 bytes/KiB, no headers. Capture the actual resource graph so lazy-after-load automatic fetching cannot evade the limit. Deployed checks verify served compression. Do not claim offline synthetic performance proves D121 p75 field LCP.

**N8 — ownership ports.** Home consumes feature-owned DTOs; it does not add unscoped database reads or mine internal telemetry. T14.06's feed follow-up owns its contract and wiring. T06.13 owns public-page profile data, T06.11 media, T09.07 business sender details. Utility page IDs stay validated/owner-scoped for routing; utility appearance ignores creator theme/branding settings in phase one.

## 7. Testing Decisions

Test at the highest meaningful seam: real auth/account browser journeys for migration, actual public utility flows in their consuming specs, and real service-worker/network/cache behavior for PWA. Component tests exercise keyboard/ARIA/validation/status/focus through public APIs; do not mirror class names or implementation helpers. Vitest logic/formatters, fast-check where fallback/message rules warrant it, real Postgres for owner-scoped API code and Playwright for real builds remain the baseline. No internal mocks/spies or fake production endpoints; MSW is only for approved third-party failure seams and never Playwright.

- Message tests cover missing English key, invalid ICU, missing/wrong arguments, safe fallback logging without values, plural/Intl/date/timezone consistency, rich-slot safety and adding a test locale by catalog/config only.
- Theme tests cover both modes, System changes, explicit/invalid/expired cookie, 365-day retention, sibling-host/navigation/focus synchronization and no first-paint flash/cache personalization.
- Feedback tests cover persistent errors, inline/off-screen routing, eight-second timeout/pause/dismiss, focus and typed confirmations. Dirty-state tests distinguish local unsaved, save pending/failed and saved unpublished drafts.
- Update tests open multiple real tabs, refuse activation with unresolved/unacknowledged work and confirm clean accepted updates; inspect actual Cache Storage to reject private responses.
- Layouts cover 320/360/768/1280, actual 400% browser zoom from 1280 and 200% text resizing. A narrow viewport test alone is not recorded as actual zoom. Include open drawers/dialogs/errors, forced colors and reduced motion.
- Latest-two-major browser promises require evidence beyond current Playwright engine coverage. Real stable iOS/Android Instagram/TikTok/YouTube visitor-flow results record app/OS/browser versions; OAuth/restricted paths have external-browser guidance/copy link.
- Manual screen-reader baseline is NVDA/Firefox desktop and VoiceOver/Safari iOS. Record tester, flow, versions, outcomes and affected representative consumers; confirmed AA failures block release.
- Contrast script tests used text/surface pairs at 4.5:1 and meaningful control boundaries at 3:1; do not compare every arbitrary decorative token pair. Token/literal-copy/icon-import guardrails and production gallery exclusion are real checks.
- Performance budget checks run in CI on production routes and account for third parties. Manual/operator evidence cannot be replaced by a passing test double. A first-use fixture may demonstrate templates but never ships as content.

## 8. Execution order

Each implementation phase leaves pnpm verify green; delivery remains separate from this approved plan.

1. Verify Spec 4 handoff/dependencies and preserve unrelated work. Implement config additions and T05.15 core first; break the old shell/i18n dependency cycle. Record dependency intake.
2. Review dark token/state designs, implement T05.01 and needed T05.02 primitives with dev gallery/contrast. Resolve storage classification before cookie persistence release.
3. Build T05.03 shared feedback/forms/dirty-state seams; integrate T05.04 shell and T05.05–06 working auth/account migration. Deliver English policy/T05.16 and M0 T05.07 account/onboarding Home. T05.18 proves the independently accepted M0 release.
4. M1–M2: first consumers deliver specialized primitives and selected-page context; page status/publishing/theme editor behavior comes from Specs 6–8. Do not build them inside Spec 5.
5. M3: T05.08 neutral utility template and T05.17 PWA with approved icons/storage rules; actual newsletter/quiz/booking/email flows follow their Specs 9–12 milestones/contracts. Each adds its end-to-end evidence.
6. Later feature milestones add sender/notification settings, real Home data and chart wrapper from their owners. Activity feed waits for T14.06 follow-up contract/work.
7. M8: complete T05.09–14 with Spec 13 price data, Spec 15 legal/consent and Spec 16 approved content. Verify actual artwork/legal identity, device/accessibility/performance/release evidence before acceptance.

## 9. Definition of Done

### M0 foundation acceptance

- [ ] Needed tokens/components/feedback, source-only i18n and dev gallery work in light/dark modes; reviewed designs exist and contrast passes.
- [ ] Existing Spec 4 auth/account behavior is migrated through real APIs, with desktop/mobile keyboard and auth evidence.
- [ ] Shell/Home show only available actions; English en-US/timezones, messages, errors and navigation meet the contract.
- [ ] Theme persistence/storage classification, no-flash behavior and applicable config budgets are verified; gallery/pseudo-locale are absent from production.
- [ ] M0 accessibility/responsive/browser/manual evidence is recorded and pnpm verify passes.

### Later release acceptance

- [ ] Each delivered T05 issue passes its §5 acceptance/tests with actual data/actions; specialized components arrive with first consumers.
- [ ] Neutral utilities have no appearance inheritance, while page IDs route functional submissions correctly.
- [ ] PWA caches only public shell/fallback and updates never discard work in another tab; installation works with approved assets.
- [ ] Marketing/blog/legal/pricing use approved content, real config values and working destinations; applicable legal identity is operator-verified.
- [ ] Actual storage inventory/Spec 15 decisions and real screen-reader/device/browser/zoom/budget proofs are present for the affected release.
- [ ] pnpm verify passes; no future screens or external/manual evidence are represented as completed merely by templates.

## 10. Out of Scope

Feature editor/blocks/public renderer/themes/scenes/paper surfaces (Specs 6–8), newsletter/quiz/booking behavior (Specs 9–12), billing (Spec 13), analytics/event collection (Spec 14), legal decisions/text (Spec 15), marketing strategy/blog authoring (Spec 16). No multilingual production, guaranteed RTL, language/region preferences, optional tracking, global command palette, custom domains, offline editing, push, or utility appearance inheritance. Keep deferred specialized components in scope under their first consumers rather than deleting them.

## 11. Further Notes

### Conflicts and rulings

The notebook palette is defined; missing old design.md is no longer a reason to invent a new visual direction. Actual dark design is still required. Control borders must meet contrast despite old screenshots. Source M0/sample-page done is superseded by independent M0 plus per-release acceptance. Source utility creator/platform modes are superseded by D218. Source toasts/two-press deletion, visible language switches/localized URLs, free-tier branding upsells, custom domains, old-slug redirects and 10-character passwords are overridden by the named decisions. Auth reset/account functionality already supplied by Spec 4 is migrated now, not arbitrarily delayed to its old ticket milestone.

### Delivery blockers

O-S5-01 dark/derived-state review, O-S5-02 real approved assets, O-S5-03 verified legal identity, O-S5-04 storage inventory/Spec 15 classification, O-S5-05 approved content, O-S5-06 feed contract/owner detail and O-S5-07 real manual/device evidence are recorded with affected tickets in the decision log. These block affected releases/sections, not unrelated completed work. No unverified legal value or unapproved art is filled in by a guess.

## 12. Handoff

Start at T05.15 core/config and verify the Spec 4 working-tree handoff before migration. Use §5's separate issues for implementation and feature dependency ownership. End each milestone with its own acceptance/evidence and pnpm verify; close only the work actually delivered. New missing decisions go into decisions_H.md with the blocked ticket; pause dependent work. This document closes the interview, not the implementation tickets.

### Documentation recording evidence (2026-12-14)

The recording task created this plan, 18 implementation issues, D204–D227 additions in both decision logs, architecture/canvas reconciliation and ADRs 0012–0013. It did not implement application behavior or change existing Spec 4 code. Historical source tickets remain inputs; §5 records their authoritative amendments.

Document integrity checks passed: all 18 T05 coverage sections/issues exist, local plan links resolve, all Q1–Q37 map to decision rows, and the 24 new decision rows occur once per log with identical new sections. Markdown-only formatting with installed Node 26.13.1/Prettier 3.10.2 and an empty external config passed; the normal config includes the Astro plugin and crashes on this machine.

The required full `pnpm verify` was attempted using installed Node 26.13.1 and cached pinned pnpm 12.8.1. It stopped at the first step, `prettier --check .`, with `Illegal instruction (core dumped)` and exit 132. The other twelve steps did not run. No red assertion was retried and no runtime/dependency pin was lowered. The gate is **blocked**, not passed; markdown-only validation is not a replacement for the full gate or future implementation acceptance.
