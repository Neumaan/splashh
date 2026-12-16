# T05.02 — Component library

Status: resolved
Category: enhancement
Blocked by: T05.01
Milestone: M0 foundation; specialized additions by consuming milestone
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.02
Source decisions: D204–D227, especially D208, D211, D221, D226, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Deliver source-only shadcn/Radix primitives needed by shell/auth/account, one Phosphor entry, and gallery states. Keep the complete source-ticket component inventory assigned below.

Every delivered interactive primitive supports keyboard, labels, focus, disabled/loading/error states and caller-supplied copy; imports are tree-shakeable.

This ticket owns T05.02 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.02, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks.
- [ ] Apply D208, D211, D221, D226 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [ ] T06.02 consumes Table/Pagination/filter controls; T06.03 consumes editor controls/Tag input; T06.11 consumes File dropzone/Progress; T08.07 consumes CSS editor; T12.08 consumes Date picker; T14.06 consumes chart/table wrapper. Deliver before each consumer closes.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [ ] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision               | Required action                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| D208, D211, D221, D226 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                   | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                   | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [ ] Every delivered interactive primitive supports keyboard, labels, focus, disabled/loading/error states and caller-supplied copy; imports are tree-shakeable.
- [ ] T06.02 consumes Table/Pagination/filter controls; T06.03 consumes editor controls/Tag input; T06.11 consumes File dropzone/Progress; T08.07 consumes CSS editor; T12.08 consumes Date picker; T14.06 consumes chart/table wrapper. Deliver before each consumer closes.
- [ ] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded.
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Testing Library/user-event through public entry points; production exclusion of gallery; representative consumer checks.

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

2026-12-14 (agent, T05.02 close-out): Status `resolved` for the M0 component-library slice, with one corrective fix found during verification. Release acceptance of the shared surface still depends on O-S5-01 (owner visual review) and O-S5-07 (manual evidence).

1. **Delivered behavior and milestone.** M0. `@saas/ui` now exports source-only shadcn/Radix primitives consumed by the shell/auth/account screens: button (`Button`, `IconButton`, `buttonVariants`), display (`Avatar*`, `Badge`, `Card*`, `ListRow`, `QuietPanel`, `SelectableRow`, `StatTile`, `StatusChip`), feedback (`AlertBanner`, `Breadcrumb*`, `CopyButton`, `EmptyState`, `ScrollArea`, `Separator`), form controls (`FormField`, `Input`, `Label`, `PasswordInput`, `Textarea`, `useFormFieldContext`), overlays (`Dialog*`, `AlertDialog*`, `Drawer*`, `Sheet*`, `DropdownMenu*`, `Tooltip*`), selection controls (`Checkbox`, `ChoicePills`, `RadioGroup*`, `Select*`, `Switch`), shell (`PageHeader`, `SidebarNav`, `SidebarShell`, `ThemeSelector`), loading (`Progress`, `Skeleton`, `Spinner`, `Stepper`), `Tabs`/`Accordion`, and `ToastBanner`/`Toaster`/`toast`; plus the single `@saas/ui/icons` Phosphor entry and a dev-only component/token gallery. Delivered at `9392ae0` (deps in `5da94a6`), merged at `a9c15c7`.
2. **Source requirements covered.** Source T05.02: source-only shadcn/Radix primitives needed by shell/auth/account, one Phosphor entry, gallery states, and the retained specialized inventory. Every interactive primitive takes caller-supplied copy (ARIA labels/close/empty text are props), and the whole package is tree-shakeable.
3. **Files/packages changed.** `packages/ui`: `index.ts`, `icons.ts`, `lib/{button,display,feedback,form-controls,overlays,selection-controls,shell,spinner,tabs-accordion,toast,styles,cn}.ts(x)`, `package.json`, `tests/{button,feedback-display,forms,overlays,selection,shell-guardrails,tabs-accordion,guardrails}.test.tsx`, `README.md`, `AGENTS.md`, `GLOSSARY.md`. `apps/web`: `src/pages/dev-gallery.tsx`, `src/lib/dev-gallery-copy.ts` (dev-only, catalog-backed), `src/app.tsx` (static `import.meta.env.DEV` gate). `e2e/a11y.spec.ts`. **Close-out fix:** `packages/ui/package.json` — removed a duplicate `"sideEffects"` key (see 10).
4. **Binding decisions applied.** D208 (shadcn/Radix + Tailwind v4 + Phosphor pinned; components take props, not data), D211 (specialized primitives delivered with first consumers), D221 (keyboard/labels/focus/44px targets/reduced-motion/forced-colors), D226 (words from catalogs, visuals from tokens, no app literals). D204 holds: registry visibility never replaces server authorization. No API client or app state enters a primitive.
5. **Tests added/changed and outcomes (this session, pinned Node 26.13.1 / pnpm 12.8.1).** `packages/ui/tests` — **10 files / 155 tests pass**, exercising primitives through the public entry points with Testing Library + `user-event` (button variants/focus/disabled/loading, display+banner states, form labels/aria-describedby/validation persistence, overlay open/close/Escape/focus return, selection controls, shell nav/skip-link/ThemeSelector, tabs/accordion), plus the static guardrails (zero hex literals in `lib/*.tsx`, `@phosphor-icons/react` imported only in `icons.ts`, real root symbols). `apps/web/tests/dev-gallery.test.tsx` and `bundle-budget.test.ts` pass (gallery renders all families in dev, theme selector flips `data-theme`, validation toggle keeps the typed value, and production output contains no `dev-gallery` route/chunk/copy). Typecheck passes for `@saas/ui`/`@saas/web`; `@saas/web` production build succeeds; real-build Playwright (Chromium) passes the axe 2.2 AA M0-route+settings matrix (light+dark), forced-colors/reduced-motion, and cold-route budget tests.
6. **`pnpm verify` result.** Not runnable on this host (environmental, not a red assertion): `prettier --check` and `oxlint` both exit **132 (`Illegal instruction`)** on this AVX-only Intel CPU. The other steps were exercised individually as above. No red assertion was retried to reach green.
7. **Accessibility/browser/device/zoom evidence.** Automated: component tests assert labels, `aria-describedby`, `aria-invalid`, `role="alert"`, focus-visible, Escape/focus restoration, and disabled/loading states; a11y e2e covers the M0 screens built from these primitives in both modes and under forced colors/reduced motion. **Not claimed:** manual NVDA/VoiceOver and real-device sessions (O-S5-07), and the 400%/200% zoom reflow run belongs to T05.18.
8. **Performance/storage/security evidence.** The cold dashboard budget e2e passes within D223 (`250 KiB` JS), and the bundle-budget test proves the gallery and its copy are absent from production. `"sideEffects": false` keeps route-level code splitting free to drop unused primitives. No primitive fetches data, reads a session, or holds a secret; imports are root-only and side-effect free.
9. **Approved content/assets/operator actions.** None required. The gallery is dev/test-only and uses catalog copy (`DEV_GALLERY_COPY`), never production data; no artwork, legal identity or API was invented.
10. **Deferred work, release blockers and deviations.** Per D211 the specialized inventory is intentionally deferred to its first consumer: `Table`/`Pagination`/filter controls (T06.02), editor controls/`TagInput` (T06.03), `FileDropzone`/`Progress` (T06.11 — `Progress` already ships), `CSSEditor` (T08.07), `DatePicker` (T12.08), chart/table wrapper with an accessible table alternative (T14.06). These do not block this ticket. **Deviation fixed during close-out:** `packages/ui/package.json` carried a duplicate `"sideEffects"` key (`["*.css"]` then `false`) introduced by `c51a9df`; JSON keeps the last value, so the effective setting was already `false`. Since no `lib/` module imports CSS (both apps pull the tokens/fonts via CSS `@import`), the behavior-preserving, README-consistent fix was to keep the single `"sideEffects": false` and drop the stale line. Verified after the change: no duplicate keys remain anywhere, `@saas/ui`/`@saas/web` typecheck, 155 UI tests pass, web build succeeds, and the budget e2e still passes. Remaining release blockers: O-S5-01 (owner visual review of dark/derived states) and O-S5-07 (manual device/zoom/screen-reader evidence).
11. **Review result and next owning ticket.** Implementation verified green where this host allows, plus one one-line package-metadata correction; no component behavior changed. Next owning tickets on the frontier: T05.08 (utility template, M3) and T05.17 (PWA, M3); the specialized primitives above land with their consumers.
