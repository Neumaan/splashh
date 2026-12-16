# T05.03 — Feedback and data patterns

Status: resolved
Category: enhancement
Blocked by: T05.02; T02.03; T05.15 message core
Milestone: M0 foundation; specialized additions by consuming milestone
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.03
Source decisions: D204–D227, especially D210, D212, D214, D221, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Shared form wiring, API-code-to-message mapping, inline status/errors/banners, destructive dialogs, dirty-work coordinator and query conventions.

Failed validation preserves input and points to fields; inline-first status announces politely; off-screen confirmation toast follows 8-second paused timer policy; deleting account/page requires typed confirmation.

This ticket owns T05.03 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.03, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks.
- [ ] Apply D210, D212, D214, D221 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [ ] Table/pagination patterns join T06.02; chart wrapper with accessible table alternative joins T14.06. Optimistic rollback applies only where owning API semantics permit it.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [ ] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision               | Required action                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| D210, D212, D214, D221 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                   | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                   | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [ ] Failed validation preserves input and points to fields; inline-first status announces politely; off-screen confirmation toast follows 8-second paused timer policy; deleting account/page requires typed confirmation.
- [ ] Table/pagination patterns join T06.02; chart wrapper with accessible table alternative joins T14.06. Optimistic rollback applies only where owning API semantics permit it.
- [ ] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded.
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Component tests for validation, persistent errors, dialogs, toast timeout/pause/dismiss, dirty versus saved draft, recovery and keyboard focus.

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

2026-12-14 (agent, T05.03 close-out): Status `resolved` for the M0 feedback/forms/dirty-work slice. Release acceptance of the surfaces that consume it still depends on O-S5-01 and O-S5-07.

1. **Delivered behavior and milestone.** M0. The authenticated app now has one shared feedback/forms/data seam: `useAppForm` + `ControlledFormField` + `FormSubmitButton` + `FormRootError` (React Hook Form + Zod locally), `parseApiError`/`applyServerErrorsToForm` (oRPC/`AppError`/Better Auth/HTTP to localized copy by error code), `StatusFlash` (`role="status"` polite inline status), `QueryStateView` (loading/offline/forbidden/plan-locked/error+retry/empty), `DestructiveConfirmDialog` + `TypedConfirmDialog` (confirm disabled until the exact phrase), `AppToaster`/`ToastBanner` (config 8s timer, pause on hover/focus, dismiss), the `DirtyWorkProvider`/`useDirtyWork` coordinator (unsaved vs pending vs failed vs saved-unpublished, `beforeunload` only while unresolved), and `queryKeys`/`shouldRetryQuery`/`createAppQueryClient`/`applyOptimisticUpdate`. Delivered at `d22e964`.
2. **Source requirements covered.** Source T05.03: shared form wiring, API-code-to-message mapping, inline status/errors/banners, destructive dialogs, dirty-work coordinator, and query conventions. Spec 5 §5 T05.03 acceptance: failed validation preserves input and points to fields; inline-first status announces politely; off-screen confirmation toast follows the **8-second paused** timer policy; deleting account/page requires typed confirmation.
3. **Files/packages changed.** `apps/web`: `src/components/feedback.tsx`, `src/components/forms.tsx`, `src/lib/dirty-work.tsx`, `src/lib/error-map.ts`, `src/lib/i18n.ts`, `src/lib/query-keys.ts`, `src/messages/en.json` (feedback/form/error/dirty copy), `tests/feedback.test.tsx`, `tests/dirty-work.test.tsx`, `tests/i18n.test.ts`, `tsconfig.json`, `README.md`, `AGENTS.md`, `GLOSSARY.md` (Error map, Query keys). Toast duration and theme policy come from `@saas/config/defaults`/`site`; no new package or config value was invented.
4. **Binding decisions applied.** D210 (feedback stays inline-first; toasts are for off-screen confirmation, essential actions never live only in a toast), D212 (single-press typed confirmation replaces two-press destructive confirmation; 8s configurable pause-aware toast), D214 (keep-editing is the default dirty action; saved-unpublished draft is not dirty; beforeunload is a warning, not storage), D221 (polite announcements, labelled fields, focus management, keyboard/Escape). D226 holds: words in `en.json`, policy in config, no app literals. API data still crosses `@saas/api-contract`; the query layer does not add an unscoped read.
5. **Tests added/changed and outcomes (this session, pinned Node 26.13.1 / pnpm 12.8.1).** `apps/web/tests/{feedback,dirty-work,i18n}.test.tsx` — **3 files / 24 tests pass**. They cover: values preserved + invalid field focused + `aria-describedby`/`aria-invalid` on Zod failure; `VALIDATION_FAILED` `details.fields` mapped to fields with a root summary; submit disabled/`aria-busy`; `parseApiError` across oRPC/`AppError`/Better Auth/HTTP with no raw server prose and localized `RATE_LIMITED`/`QUOTA_EXCEEDED`; 4xx non-retry vs capped 5xx retry and optimistic rollback; `StatusFlash` polite status; `QueryStateView` states; typed-confirm disabled until exact phrase; Escape close/reset/focus return; toaster `8000ms` with hover/focus pause and immediate dismiss; and dirty-work (saved-unpublished leaves silently, unsaved opens the dialog with keep-editing default, pending/failed block, `beforeunload` only while unresolved). `@saas/web` typecheck passes.
6. **`pnpm verify` result.** Not runnable on this host (environmental, not a red assertion): `prettier --check` and `oxlint` both exit **132 (`Illegal instruction`)** on this AVX-only Intel CPU. The individual steps above were run instead; no red assertion was retried to reach green.
7. **Accessibility/browser/device/zoom evidence.** Automated: polite `role="status"` status, `role="alert"`/`aria-invalid`/`aria-describedby` field errors, labelled typed-confirm input, disabled confirm with hint text, Escape/focus restoration on dialogs, pause-on-hover/focus toast. Real-build axe/forced-colors/reduced-motion evidence for the screens that consume this seam lives in `e2e/a11y.spec.ts` (T05.05/06/18). **Not claimed:** manual NVDA/VoiceOver and real-device sessions (O-S5-07).
8. **Performance/storage/security evidence.** Feedback/forms/error/query modules are route-chunked, not in the cold entry; `AppToaster`/Sonner loads on first interaction behind `ToastHost`. No raw server/driver error prose reaches the client (`parseApiError` maps to shared codes), no secret is stored, and the only browser storage touched by this ticket is the existing draft/`beforeunload` warning path owned elsewhere. Optimistic rollback is applied only behind `applyOptimisticUpdate` where owning API semantics permit.
9. **Approved content/assets/operator actions.** None required; all copy lives in `apps/web/src/messages/en.json` and the feature-specific billing destination is read from `@saas/config/routes`, not invented.
10. **Deferred work, release blockers and deviations.** Per the ticket, `Table`/pagination/filter patterns join T06.02 and the chart wrapper with an accessible table alternative joins T14.06; optimistic rollback stays gated on owning API semantics. No defect was found in this slice during close-out. Remaining release blockers: O-S5-01 (owner visual review of dark/derived states) and O-S5-07 (manual device/zoom/screen-reader evidence).
11. **Review result and next owning ticket.** Verified green where this host allows; no code changes were needed. Next owning tickets on the frontier: T05.08 (utility template, M3) and T05.17 (PWA, M3); the T06.02/T14.06 join points remain with their consumers.
