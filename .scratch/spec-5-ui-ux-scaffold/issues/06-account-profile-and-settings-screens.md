# T05.06 — Account, profile, and settings screens

Status: resolved
Category: enhancement
Blocked by: T05.04; verified Spec 4 account contracts; T09.07 for Sender details
Milestone: M0 existing account/security/data flows; later sections by feature milestone
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.06
Source decisions: D204–D227, especially D207, D212, D217, D221, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Migrate user account/security/session/export/deletion settings. Add later sections only with their real APIs; keep public-page identity separate.

Changes persist after reload; recovery codes are one-time display; deletion uses recent auth plus typed confirmation; timezone stays IANA. Hide one-language controls and unsupported notification sections.

This ticket owns T05.06 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.06, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks.
- [ ] Apply D207, D212, D217, D221 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [ ] T06.13 owns public profile fields; T06.11 avatars; T09.07 business sender details; feature tickets own notification preference contracts. No account avatar/bio endpoint invented here.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [ ] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision               | Required action                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| D207, D212, D217, D221 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                   | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                   | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [ ] Changes persist after reload; recovery codes are one-time display; deletion uses recent auth plus typed confirmation; timezone stays IANA. Hide one-language controls and unsupported notification sections.
- [ ] T06.13 owns public profile fields; T06.11 avatars; T09.07 business sender details; feature tickets own notification preference contracts. No account avatar/bio endpoint invented here.
- [ ] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded.
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Real settings persistence/security/export/deletion flows; data scope and role refusals; keyboard/error states.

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

2026-12-14 (agent, T05.06 close-out): Status `resolved` for the M0 settings migration. Release acceptance of the visual surface still depends on O-S5-01 (owner visual review) and O-S5-07 (manual device/screen-reader evidence).

1. **Delivered behavior and milestone.** M0. `/settings` now has Account / Security / Data-and-privacy tabs built on `@saas/ui` + the `en.json` catalog: profile + IANA timezone (dirty-tracked, validated with `Intl.DateTimeFormat`, saved via oRPC, inline confirmation); email change and Google link/unlink (unlink disabled until a password exists, with hint); password change/set (15–128) branching on `hasPassword`; two-factor enrollment showing `totpUri` and one-time recovery codes with copy, clear-after-verify, hide-after-dismiss, plus disable/regenerate; active sessions as `ListRow` with a `Current` chip, formatted expiry, per-device sign-out and `QueryStateView` states; Data-and-privacy export status and a `FreshnessModal`, and account deletion through a `TypedConfirmDialog` requiring `"DELETE"` before `requestDeletion` and navigation to `/reactivate`. Delivered at `4a67cb7` (merged at `a9c15c7`).
2. **Source requirements covered.** Source T05.06: migrate the existing account/security/session/export/deletion settings. Spec 5 §5 acceptance: changes persist after reload (oRPC save then refetch), recovery codes are one-time display, deletion uses recent-auth + typed confirmation, timezone stays IANA, and one-language controls plus unsupported notification/section controls stay hidden.
3. **Files/packages changed.** `apps/web/src/components/settings-sections.tsx`, `src/pages/settings.tsx`, `tests/settings.test.tsx`; close-out doc refresh in `apps/web/README.md`, `apps/web/AGENTS.md` and a `Freshness modal` term in `apps/web/GLOSSARY.md`.
4. **Binding decisions applied.** D207 (no language switcher while English-only; unsupported notification/sender sections absent), D212 (inline-first status; single typed destructive confirmation), D217 (public-page identity stays separate — no public avatar/bio control invented here), D221 (labels/keyboard/focus/announcements), D214 (dirty work for unsaved profile/timezone edits), D226 (words in catalog, policy in config). Public-page profile data, media and sender details remain with their owning tickets.
5. **Tests added/changed and outcomes (this session, pinned Node 26.13.1 / pnpm 12.8.1).** `apps/web/tests/settings.test.tsx` — **12 tests pass**: tab navigation by click and keyboard with hidden unsupported controls; profile/timezone dirty registration, IANA validation, `updateProfile` save and inline confirmation; email-change and Google unlink guard on `!hasPassword`; password 15–128 calling `changePassword`/`setPassword`; 2FA `totpUri` + one-time recovery codes, clear-after-verify, hide-after-dismiss, disable/regenerate; sessions `Current` chip/expiry/sign-out + `QueryStateView`; export status; `FreshnessModal` Escape/focus recovery; typed `"DELETE"` deletion then navigate to `reactivate`. `@saas/web` typecheck passes. Real production build: the auth Playwright journey covering **session management, export, soft-delete and reactivate** passes; the earlier `e2e/a11y.spec.ts` light+dark axe run also exercises the Settings Security/Data tabs and the delete alert-dialog.
6. **`pnpm verify` result.** Not runnable on this host (environmental, not a red assertion): `prettier --check` and `oxlint` both exit **132 (`Illegal instruction`)** on this AVX-only Intel CPU. Steps above were run individually; no red assertion was retried.
7. **Accessibility/browser/device/zoom evidence.** Automated: labelled inputs, keyboard tab switching, `aria-current`/tab semantics, dialog Escape + focus restoration, inline/polite status, typed-confirm disabled with hint. Real-build axe 2.2 AA covers the Security/Data tabs and delete dialog in light+dark. **Not claimed:** manual NVDA/VoiceOver and device sessions (O-S5-07); 400%/200% zoom reflow is T05.18.
8. **Performance/storage/security evidence.** All reads/writes go through `@saas/api-contract` oRPC with cookie-only sessions (`D133`/`D185`); the client never queries the database directly and renders localized errors (no raw server prose). Recovery codes are one-time display only; no secret is persisted client-side beyond the existing session cookie. Deletion requires recent auth + typed confirmation.
9. **Approved content/assets/operator actions.** None required; copy is catalog-owned and no public-page identity, sender detail or legal text was invented.
10. **Deferred work, release blockers and deviations.** Deferred to owners: Sender/business details (T09.07), avatars (T06.11), public profile fields (T06.13), notification preference contracts (feature tickets). Residual release blockers are non-code: O-S5-01 (owner visual review of dark/derived states) and O-S5-07 (manual device/zoom/screen-reader evidence). The implementation commit's docs gap was corrected during close-out (README/AGENTS/GLOSSARY).
11. **Review result and next owning ticket.** Verified green where this host allows plus a docs refresh; no behavior changed. Next owning tickets on the frontier: T05.07 (dashboard home, already merged) and T05.08/T05.17 (M3).
