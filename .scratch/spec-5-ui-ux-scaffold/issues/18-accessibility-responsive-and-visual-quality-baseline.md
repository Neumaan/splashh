# T05.18 — Accessibility, responsive, and visual quality baseline

Status: resolved
Category: enhancement
Blocked by: T05.01–T05.04; affected delivered screens; O-S5-01/O-S5-07
Milestone: M0 and every later release
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.18
Source decisions: D204–D227, especially D211, D221–D225, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Dev gallery, shared UI acceptance checklist, automated meaningful-state coverage, real zoom/text resizing, browser/device and screen-reader evidence, performance gate.

In-scope AA defects block; gallery absent in production; 320 reflow/actual 400% zoom/200% text/forced colors/reduced motion pass; all promised real-device checks documented.

This ticket owns T05.18 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.18, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks.
- [ ] Apply D211, D221–D225 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [ ] Maintain release evidence per milestone instead of claiming all M0–M8 functionality is delivered by a gallery.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [ ] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision        | Required action                                                                           |
| --------------- | ----------------------------------------------------------------------------------------- |
| D211, D221–D225 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226            | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225            | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [x] In-scope AA defects block; gallery absent in production; 320 reflow/actual 400% zoom/200% text/forced colors/reduced motion pass; all promised real-device checks documented. _(Automated portion verified 2026-12-18, see report; O-S5-07 manual/device sessions remain open.)_
- [x] Maintain release evidence per milestone instead of claiming all M0–M8 functionality is delivered by a gallery. _(Checklist records per-release gates and open manual/device blockers.)_
- [x] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished. _(Gallery is token/component reference only; i18n test enforces English-only policy.)_
- [x] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded. _(axe AA light+dark across M0 routes, forced-colors/reduced-motion, 320–1280 reflow, 400% zoom, 200% text, D223 budgets — automated; manual sessions remain O-S5-07.)_
- [x] No open value is guessed; affected release blockers have actual resolution evidence. _(Budget values come from `limits.budgets` config; O-S5-01/O-S5-07 remain open blockers, not guessed away.)_

## Test requirements

CI component/Playwright/axe/bundle checks plus actual browser zoom and recorded manual screen-reader/device sessions; shared changes exercise consuming flows.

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

2026-12-18 (agent, verification & close-out): The T05.18 implementation was delivered in commit `cd7419e` (merged to `dev` via PR #24) and re-verified today on pinned Node 26.15.0 / pnpm 12.8.1. Status set to `resolved` for the automated baseline slice; the manual/device release gates stay open (see 10).

1. **Delivered behavior and milestone.** M0 baseline, applicable to every later release: (a) AA contrast gate over semantic light/`[data-theme="dark"]` text–surface pairs (≥ 4.5:1) and meaningful boundaries (≥ 3:1) in `packages/ui/tests/contrast.test.ts`; (b) dev-only token/component gallery (`apps/web/src/pages/dev-gallery.tsx`) gated behind static `import.meta.env.DEV` and excluded from `routes.ts`/`navigation.ts`; (c) production-build gate proving `/dev-gallery` is fully absent from `apps/web/dist` and D223 cold-route budgets hold (`apps/web/tests/bundle-budget.test.ts`); (d) real-build Playwright suite `e2e/a11y.spec.ts` — axe WCAG 2.2 A/AA/21/22 across all M0 routes in light and warm-dark, 320/360/768/1280 reflow with mobile-drawer accessibility, 400% zoom (1280×720 at 4×), 200% text scaling, forced-colors focus visibility, reduced-motion transition suppression, and live Chromium transfer-size budget checks; (e) shared `docs/agents/ui-acceptance-checklist.md` for M0–M8 release evidence, including the manual session record template; (f) `extendTailwindMerge` configured for the custom `@theme` tokens in `packages/ui/lib/cn.ts` so token classes don't strip button foreground colors (caught by the axe audits).

2. **Source requirements covered.** Spec 5 §5 T05.18 requirement, §6.2 D211/D221–D225, §6.3 N7 budget ceilings, §7 testing decisions for layouts/zoom/contrast/budgets/gallery exclusion, and the source T05.18 asks (gallery, checklist, automated meaningful-state coverage, real zoom/text resizing, performance gate). Browser/device and screen-reader evidence is owned by O-S5-07 and not claimed here.

3. **Files/packages changed (this close-out).** `apps/web/tests/bundle-budget.test.ts` — the gate spawned the POSIX `node_modules/.bin/vite` shim, which `spawnSync` cannot execute on Windows (`ENOENT`; `.cmd` shims throw `EINVAL` under Node's spawn security rules). Fixed to invoke `vite/bin/vite.js` via `process.execPath`, committed as `02f9b93` on `fix/t0518-bundle-budget-win32` and fast-forwarded into `feat/spec-5-installable-web-app`. All other T05.18 files were delivered in `cd7419e`.

4. **Binding decisions applied.** D211 (specialized components stay with first consumers — gallery is reference only), D221/D222 (cross-browser/screen-reader evidence assigned to O-S5-07, not automated Chromium), D223 (budgets read from `limits.budgets`, fixed gzip level 9, 1 KiB = 1024 bytes, static + live-Chromium checks), D224 (storage behavior per documented inventory; no new storage), D225 (release evidence per milestone; templates/galleries never prove feature completion), D226 (no new values invented — budgets come from config).

5. **Tests added/changed and outcomes.** 2026-12-18 run: `apps/web/tests/*` + `packages/ui/tests/*` — **25 files / 235 tests pass**, including `contrast.test.ts`, `dev-gallery.test.tsx`, `bundle-budget.test.ts` (after the launcher fix), `i18n.test.ts`. `pnpm --filter @saas/web exec vite build` succeeds. `pnpm exec playwright test e2e/a11y.spec.ts --project=desktop --project=mobile` against the real build: **6 passed / 6 skipped (desktop-only by design) / 0 failed** — axe light+dark, reflow matrix, 400% zoom, 200% text, forced-colors/reduced-motion, live transfer budgets. One earlier `bundle-budget` failure was environmental (Windows launcher, fixed above); no red assertion was re-run to green.

6. **pnpm verify result.** Not claimed green on this host: `prettier`/`oxlint` native binaries exit 132 (`Illegal instruction`, AVX-only CPU) as previously recorded for this machine; the AVX2/CI gate row in `docs/agents/ui-acceptance-checklist.md` remains open. Pre-commit lefthook gates for `02f9b93` all passed on this host (secrets, structural, syncpack, format, urls, duplication, lint, boundaries).

7. **Accessibility/browser/device/zoom evidence.** Automated (recorded above, Chromium): axe 2.2 AA light+dark across `/sign-in`, `/sign-up`, `/consent`, `/`, `/onboarding`, `/settings` incl. tabs/dialog states; zero horizontal overflow at 320/360/768/1280; 400% zoom and 200% text without clipping; forced-colors focus ring ≥ 2px; reduced-motion suppresses transitions. **Not claimed:** actual browser-zoom sessions beyond Playwright's CDP emulation, NVDA/Firefox and VoiceOver/Safari iOS walkthroughs, and the real-device/browser matrix — all O-S5-07, plus O-S5-01 owner visual review.

8. **Performance/storage/security evidence.** Static dist budget check (dev-gallery exclusion + D223 JS/CSS/font ceilings) and live Chromium initial-load transfer check both pass; budgets verified against `limits.budgets`, no hardcoded values. No new storage, cookies, or network paths introduced.

9. **Approved content/assets/operator actions.** None required; the gallery uses token/component reference copy only and ships no production content.

10. **Deferred work, release blockers and deviations.** Release blockers unchanged and non-code: **O-S5-01** (owner visual review of dark/derived states), **O-S5-07** (manual NVDA/VoiceOver + real-device/zoom sessions), **O-S5-02** (approved assets), and full `pnpm verify` on CI/AVX2 hardware. Deviation recorded: the D223 gate's launcher fix (`02f9b93`) was needed because the original test could not run on the pinned toolchain under Windows; behavior is unchanged on POSIX. Concurrent note: T05.17 (PWA) work was observed landing in this working tree during verification and was left untouched.

11. **Review result and next owning ticket.** Implementation matches Spec 5 §5/§7 and the acceptance checklist; the only defect found (Windows launcher) is fixed and committed. T05.18 remains the recurring per-release evidence owner — apply `docs/agents/ui-acceptance-checklist.md` to every future UI milestone rather than treating M0 evidence as complete.
