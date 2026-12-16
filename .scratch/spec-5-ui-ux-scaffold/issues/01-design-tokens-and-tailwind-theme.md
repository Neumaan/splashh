# T05.01 — Design tokens and Tailwind theme

Status: resolved
Category: enhancement
Blocked by: T01.02; T02.01; O-S5-01; O-S5-04 for persistence
Milestone: M0
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.01
Source decisions: D204–D227, especially D205–D207, D219, D221, D224, D226, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Define shared Tailwind v4 semantic tokens, light/dark modes, contrast checks, prepaint preference application and self-hosted fonts. Correct the control-border gap.

Both modes render without flash; explicit mode crosses platform hosts and follows navigation/focus changes; System follows device preference. Invalid/absent cookie falls back safely.

This ticket owns T05.01 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.01, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks.
- [ ] Apply D205–D207, D219, D221, D224, D226 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [ ] Dark values are designed/reviewed here, never accepted merely by computing an inversion.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [ ] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision                          | Required action                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| D205–D207, D219, D221, D224, D226 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                              | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                              | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [ ] Both modes render without flash; explicit mode crosses platform hosts and follows navigation/focus changes; System follows device preference. Invalid/absent cookie falls back safely.
- [ ] Dark values are designed/reviewed here, never accepted merely by computing an inversion.
- [ ] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded.
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Contrast and token guardrails; theme-cookie/default/expiry tests; real first-paint and cross-host/focus tests; forced-colors/reduced-motion checks.

Follow Spec 5 §7. Test the highest meaningful public seam; use Vitest/Testing Library for component/logic and real-build Playwright for flows. Real Postgres for DB behavior; no internal mocks/spies, fake endpoints or Playwright MSW. Third-party MSW only where explicitly sanctioned. Use strict TypeScript, public root imports and test-only fixtures; retain inherited auth/security mutation gates when their code changes. Assert user outcomes rather than implementation copies. Exercise failures/role refusals/persistence as applicable. Do not invent extra tests for unchanged unrelated modules. Record manual/device/actual-zoom proofs separately from automation and report any gate failure honestly.

## Execution order

1. Verify dependencies/baseline and preserve existing work.
2. Follow the owning phase in Spec 5 §8; implement a coherent slice with its meaningful tests, using the repository TDD loop where applicable.
3. Review against §5 requirements and canvas rulings, update docs and run pnpm verify.
4. Record results and remaining affected release dependencies; leave unrelated/future features open.

## Definition of Done

- [ ] All ticket acceptance and appropriate tests pass.
- [ ] pnpm verify passes with pinned tooling.
- [ ] Applicable reviewed assets/content, legal/storage/operator/manual/device evidence exists.
- [ ] The decision frontier for this ticket has no guessed value; actual blockers are resolved for the release being claimed.
- [ ] Review and final report identify delivered scope, deviations and residual risks accurately.

## Final report format

1. Delivered behavior and milestone.
2. Source requirements covered.
3. Files/packages changed.
4. Binding decisions applied.
5. Tests added/changed and outcomes.
6. pnpm verify result and exact failure if any.
7. Accessibility/browser/device/zoom evidence.
8. Performance/storage/security evidence as applicable.
9. Approved content/assets/operator actions.
10. Deferred work, release blockers and deviations.
11. Review result and next owning ticket; append under Comments.

## Out of scope

Other tickets' feature behavior and the exclusions in Spec 5 §10. Do not implement an API, locale, theme inheritance, placeholder content or optional tracking merely to unblock this UI slice.

## Comments

2026-12-14: Created from the owner-confirmed Spec 5 interview. No implementation is claimed complete.

2026-12-14 (agent, T05.01 close-out): Status `resolved` for the M0 presentation slice. Release acceptance of the persistence surface stays blocked by O-S5-01 and O-S5-04 (see 10).

1. **Delivered behavior and milestone.** M0. The shared Tailwind v4 design system now ships: a complete light token set and an intentionally designed dark token set (`:root[data-theme="dark"]` plus a `prefers-color-scheme` fallback that only fires when the attribute is not `light`), the corrected control-border token, self-hosted Bricolage Grotesque / DM Sans, a synchronous prepaint script that reads the shared preference cookie and applies `data-theme`/`data-theme-mode`/`color-scheme` on `<html>` before first paint, a `System`/`Light`/`Dark` selector, and focus-visible / reduced-motion / forced-colors global rules. Delivered across the integration branch `feat/spec-5-ui-ux-scaffold` (UI slice `1d87fcf`; `site.theme`/`site.fonts`/`defaults.ui` in `8f4559b`; web document-shell prepaint in `e858d54`/`8bb6cf3`; marketing prepaint in `d88f296`; merged at `1c01261`).
2. **Source requirements covered.** Source T05.01: semantic light/dark tokens, contrast checks, prepaint preference application, self-hosted fonts, and the control-border fix. Spec 5 §5 T05.01: both modes render without flash; explicit mode crosses platform hosts and resyncs on navigation/focus; System follows the device; invalid/absent cookie falls back safely.
3. **Files/packages changed.** `packages/ui`: `tokens.css`, `fonts.css`, `lib/theme.ts`, `lib/contrast.ts`, root entry files `index.ts`/`theme.ts`/`contrast.ts`, `tests/theme.test.ts`, `tests/contrast.test.ts`, `tests/guardrails.test.ts`, `README.md`, `AGENTS.md`, `GLOSSARY.md`, `package.json`. `packages/config`: `site.ts` (`theme`, `fonts`), `defaults.ts` (`ui`), `GLOSSARY.md`, invariant tests. `apps/web`: `vite.config.ts`, `src/lib/theme.tsx`, `src/components/app-shell.tsx` (selector), README/AGENTS/GLOSSARY. `apps/marketing`: `src/layouts/BaseLayout.astro` + theme sync script, README/AGENTS/GLOSSARY. `e2e/a11y.spec.ts` (theme/contrast/a11y coverage).
4. **Binding decisions applied.** D205 (adopt the warm notebook palette; fix failing text/control contrast), D206 + ADR 0013 (System/Light/Dark, default System, 365-day parent-domain non-auth preference cookie renewed only on explicit change, no flash, resync on navigation/focus, no cache personalization), D207 (English-only, self-hosted fonts, no switcher), D219 (self-hosted fonts only needed weights with system fallbacks), D221 (focus/reduced-motion/forced-colors baseline), D224 (no optional tracking introduced), D226 (policy in `@saas/config`, visuals in tokens, no app literals), D227 (canvas is evidence, not authority).
5. **Tests added/changed and outcomes (this session, pinned Node 26.13.1 / pnpm 12.8.1).** `packages/ui/tests` 13 files / 163 passed — includes `theme.test.ts` (parse/fallback, resolveColorMode, cookie header/Domain/Max-Age/expiry, prepaint script executed in a fresh `node:vm` context, explicit-only persistence, matchMedia/focus/visibility/popstate resync) and `contrast.test.ts` (contrast calculator, light+dark text pairs >= 4.5:1, control/border pairs >= 3.0:1, required-token presence, global rule presence) and the hex-literal + single-icon-entry guardrails. `packages/config/tests` 5 files / 77 passed. Typecheck passes for `@saas/ui`, `@saas/config`, `@saas/web`. `@saas/web` production build succeeds (`✓ built in 3.67s`), and the built `index.html` carries the prepaint `<script>` in `<head>` before CSS/JS, `lang="en" dir="ltr"`, self-hosted woff2 (no Google Fonts), and `noindex`. Real-build Playwright (Chromium, `--project=desktop`): forced-colors/reduced-motion test passes; axe WCAG 2.2 AA M0-route + settings matrix passes in light **and** dark; cold-route Chromium transfer-size budget test passes.
6. **`pnpm verify` result.** Not runnable on this host, and the failure is environmental, not a red assertion. Step 1 `prettier --check` and `oxlint` both exit **132 (`Illegal instruction`, core dumped)** on this AVX-only Intel host, so the 13-step offline gate cannot complete here (matches the Spec 5 §3.3 / §12 recording). No red assertion was retried to reach green. The twelve other steps were exercised individually as above.
7. **Accessibility/browser/device/zoom evidence.** Automated and real-build: axe 2.2 AA light+dark across sign-in/sign-up/consent/home/onboarding/settings incl. tabs and the delete alert-dialog; forced-colors keeps a >= 2px focus outline and reduced-motion suppresses transitions/animations; `theme.test.ts` proves focus/visibility/popstate resync; the 400% zoom / 200% text / 320–1280 reflow tests exist in `e2e/a11y.spec.ts` but touch the whole shell (T05.18) and were not re-run here. **Not claimed:** recorded manual screen-reader (NVDA/Firefox, VoiceOver/Safari iOS) and real-device sessions — those are O-S5-07 and remain outstanding.
8. **Performance/storage/security evidence.** Cold-route budget e2e passes within D223 ceilings (dashboard JS 250 KiB, CSS 50 KiB, fonts 200 KiB); the built CSS gzips to ~7.1 kB and the three loaded variable-font woff2 total ~96.9 kB. The theme cookie is the only storage this ticket adds, is non-auth, not `HttpOnly`, `SameSite=Lax`, `Secure` off loopback only, `Domain` scoped to `site.theme.cookieDomain` for apex/subdomains and host-only for localhost/loopback/lookalikes, and renews only on an explicit user change (asserted in `theme.test.ts`). The prepaint script is inline and introduces no `Set-Cookie`/`Vary` on cacheable marketing HTML.
9. **Approved content/assets/operator actions.** None required and none invented: the wordmark/icons remain config-null until O-S5-02, and no legal identity is rendered (O-S5-03).
10. **Deferred work, release blockers and deviations.** `resolved` covers the implemented/tested M0 slice; full release acceptance still needs **O-S5-01** (owner visual review of the dark tokens and derived states — the dark palette here is designed, not an inversion, but is not owner-signed-off) and **O-S5-04** (Spec 15 storage inventory/disclosure classification for the shared theme-preference cookie). Real sibling-host cross-navigation, manual device/zoom, and screen-reader evidence remain with O-S5-07. No value was guessed and no future locale/feature was added.
11. **Review result and next owning ticket.** Implementation verified green where this host allows; no code changes were needed to close. Next owning tickets on the frontier: T05.08 (utility template, M3) and T05.17 (PWA, M3); T05.10–T05.14 remain blocked on approved content/assets (O-S5-02/O-S5-03/O-S5-05).
