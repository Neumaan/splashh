# T05.05 — Authentication screens

Status: resolved
Category: enhancement
Blocked by: T05.04; verified T04.01–T04.03 behavior; T05.15
Milestone: M0 migration; later states only when real behavior exists
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.05
Source decisions: D204–D227, especially D182–D203, D205, D207–D214, D222, D227, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Move existing Spec 4 signup/signin/reset/2FA/recovery/consent/reactivation flows onto shared components and JSON catalogs without changing backend rules.

All working auth and recent-auth states remain reachable and accessible. Keep 15–128 passwords, 18+/Terms consent, no account-enumerating errors, Google linking guards and deletion-grace gate.

This ticket owns T05.05 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.05, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks.
- [ ] Apply D182–D203, D205, D207–D214, D222, D227 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [ ] Source T05.05 verify/resend wording is conditional on actual approved API behavior; D187 removed mandatory sign-up verification. Do not reintroduce it or defer working reset merely because the old ticket said M3.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [ ] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision                               | Required action                                                                           |
| -------------------------------------- | ----------------------------------------------------------------------------------------- |
| D182–D203, D205, D207–D214, D222, D227 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                                   | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                                   | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [ ] All working auth and recent-auth states remain reachable and accessible. Keep 15–128 passwords, 18+/Terms consent, no account-enumerating errors, Google linking guards and deletion-grace gate.
- [ ] Source T05.05 verify/resend wording is conditional on actual approved API behavior; D187 removed mandatory sign-up verification. Do not reintroduce it or defer working reset merely because the old ticket said M3.
- [ ] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded.
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Real desktop/mobile auth journeys; password-manager-friendly controls; no invented email-verification gate; embedded-browser external-path/copy-link fallback.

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

2026-12-14 (agent, T05.05 close-out): Status `resolved` for the M0 auth-screen migration. Release acceptance of the visual surface still depends on O-S5-01 (owner visual review) and O-S5-07 (manual device/screen-reader evidence).

1. **Delivered behavior and milestone.** M0 migration. Sign-in, sign-up, forgot-password, reset-password, consent and reactivation now render inside a shared `AuthLayout` built from `@saas/ui` primitives and the `en.json` catalog, with no change to backend auth rules. Delivered at `d95e32a` (merged at `a9c15c7`).
2. **Source requirements covered.** Source T05.05: move the existing Spec 4 flows onto shared components and JSON catalogs. Retained: 15–128 password bounds, 18+/Terms consent, no account-enumerating errors, Google linking guards (settings-side; T05.06) and the deletion-grace gate. No invented email-verification gate (D187). Password-manager-friendly `autoComplete` attributes and the embedded-browser external-path/copy-link fallback (D222) are preserved.
3. **Files/packages changed.** `apps/web/src/components/auth-layout.tsx`, `src/pages/{sign-in,sign-up,forgot-password,reset-password,consent,reactivate}.tsx`, `tests/auth-screens.test.tsx`, `tests/auth-gates.test.tsx`; close-out doc refresh in `apps/web/README.md` and `apps/web/AGENTS.md` (the `apps/web/GLOSSARY.md` already carried the Consent gate, Reactivation gate and Session terms).
4. **Binding decisions applied.** D182–D203, especially D184 (18+/Terms), D187 (no mandatory sign-up verification), D188 (15–128 passwords), D200 (Google consent gate), D202a (deletion grace), D222 (embedded-browser fallback); plus D205, D207–D212 (inline-first feedback, non-enumerating copy), D214, D221 (labels/focus/keyboard) and D227 (canvas is evidence, not authority).
5. **Tests added/changed and outcomes (this session, pinned Node 26.13.1 / pnpm 12.8.1).** `apps/web/tests/auth-screens.test.tsx` + `auth-gates.test.tsx` — **2 files / 13 tests pass**: `AuthLayout` (skip link, configured product name, theme selector, no language switcher, embedded copy-link fallback); sign-in (`autoComplete`, visibility toggle, keyboard, TOTP + recovery-code 2FA with non-enumerating errors); sign-up (15–128 policy, blocks email/Google submission until 18+/Terms, preserves typed input, no email-verification gate); forgot-password non-enumerating status; reset-password missing-token banner + bounds; consent/reactivate gates formatting the deletion-grace date in `en-US` with `session.timezone`; `nextGateRoute` routing (reactivate > consent > onboarding). `@saas/web` typecheck passes. Real production build, Chromium Playwright: the full **"sign-up, onboarding, sign-in, session management, export, soft-delete and reactivate"** journey passes (desktop).
6. **`pnpm verify` result.** Not runnable on this host (environmental, not a red assertion): `prettier --check` and `oxlint` both exit **132 (`Illegal instruction`)** on this AVX-only Intel CPU. The steps above were run individually; no red assertion was retried to reach green.
7. **Accessibility/browser/device/zoom evidence.** Automated: labelled controls, password-manager `autoComplete`, keyboard-driven toggles/submit, focus handling, `role="status"` non-enumerating flashes, error association on validation. Real-build axe 2.2 AA covers sign-in/sign-up/consent in light and dark via `e2e/a11y.spec.ts`. **Not claimed:** manual NVDA/VoiceOver and real-device sessions (O-S5-07); actual 400%/200% zoom reflow lives with T05.18.
8. **Performance/storage/security evidence.** No backend/security policy change; sessions remain cookie-only (`D133`/`D185`), and errors are localized through `@saas/api-contract`/the shared error map without leaking raw server prose or enabling account enumeration. No secret or new storage is introduced; the theme cookie read here is the existing non-auth preference (`D206`).
9. **Approved content/assets/operator actions.** None required; all copy is in `apps/web/src/messages/en.json` and the product name comes from `@saas/config/site`. No legal text or artwork was invented.
10. **Deferred work, release blockers and deviations.** No defect found. The old source "verify/resend" wording stays conditional on actual approved API behavior (D187) and is not reintroduced. Residual release blockers are non-code: O-S5-01 (owner visual review of dark/derived states) and O-S5-07 (manual device/zoom/screen-reader evidence). Documentation gap from the implementation commit (README/AGENTS not refreshed) was corrected during close-out; GLOSSARY already covered the auth gates.
11. **Review result and next owning ticket.** Verified green where this host allows plus a small docs refresh; no behavior changed. Next owning tickets on the frontier: T05.06 (account/settings, already merged) and T05.08/T05.17 (M3).
