# Shared UI Acceptance Checklist

Release quality baseline for M0 and every subsequent UI milestone (`M1–M8`) per **T05.18** and **D221–D225**.

> [!IMPORTANT]
> A passing dev gallery, neutral template, or automated suite never counts as feature completion for another spec, nor does it substitute for human dark-mode design review (`O-S5-01`) or real physical-device / screen-reader testing (`O-S5-07`).

---

## 1. Automated Baseline Gates (CI & Local)

Run and record before marking any UI slice ready for review:

- [ ] **Design tokens & contrast (`packages/ui/tests/contrast.test.ts`)**
  - All semantic light (`@theme`) and warm-dark (`[data-theme="dark"]`, `prefers-color-scheme: dark`) text/surface pairs meet **WCAG AA >= 4.5:1**.
  - Meaningful UI boundaries (`control-border`, `off`, `focus-ring`, `warn-border`, `ink-line`) meet **>= 3.0:1**.
  - Global `:focus-visible`, `@media (prefers-reduced-motion: reduce)`, and `@media (forced-colors: active)` rules are present in `packages/ui/tokens.css`.
- [ ] **Copy & i18n hygiene (`apps/web/tests/i18n.test.ts`, `scanSourceForLiteralCopy`)**
  - All user-facing strings come from surface JSON catalogs (`apps/web/src/messages/en.json`), never hardcoded in JSX or attributes.
  - Zero hardcoded product names, URLs, or numeric policy limits in message catalogs (`@saas/config` owns those values).
  - English-only policy enforced (`en` / `en-US` / `ltr`, no dormant language switcher).
- [ ] **Dev gallery & production exclusion (`apps/web/tests/dev-gallery.test.tsx`, `apps/web/tests/bundle-budget.test.ts`)**
  - `/dev-gallery` renders interactively in `import.meta.env.DEV` across tokens, light/warm-dark modes, buttons, badges, cards, form controls/validation, dialogs/drawers, tabs/accordion, and typography/focus states.
  - Production build (`apps/web/dist`) contains **zero** `dev-gallery` chunks, route strings, or copy.
- [ ] **Playwright WCAG 2.2 AA, responsive & visual baseline (`e2e/a11y.spec.ts`)**
  - `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) reports **0 critical or serious violations** across every implemented route in both **light** and **warm-dark** modes (`/sign-in`, `/sign-up`, `/consent`, `/` Dashboard Home, `/onboarding`, `/settings` across all tabs).
  - Zero page-wide horizontal overflow (`scrollWidth <= innerWidth`) and no clipped/overlapping controls at **320px**, **360px**, **768px**, and **1280px**.
  - **400% zoom reflow** (1280x720 scaled to 320 CSS px equivalent) and **200% text scaling** pass without horizontal overflow or overlapping controls.
  - **`forced-colors: active`** and **`prefers-reduced-motion: reduce`** preserve visible focus indicators and suppress transitions/animations.
- [ ] **Cold-route performance budgets (`D223`, `limits.budgets`)**
  - Verified both statically on `apps/web/dist` and over Chromium initial-load network transfers (1 KiB = 1024 bytes, gzipped JS/CSS, compressed fonts):
    - Dashboard initial JS <= `limits.budgets.initialDashboardJsKib` (**250 KiB**)
    - Ordinary marketing JS <= `limits.budgets.ordinaryMarketingJsKib` (**20 KiB**)
    - Initial CSS <= `limits.budgets.initialCssKib` (**50 KiB**)
    - Initially loaded fonts <= `limits.budgets.initialFontsKib` (**200 KiB**)

---

## 2. Per-PR UI Quality Checklist (`M0–M8`)

Check every item applicable to the touched surface:

- **Keyboard & Focus**
  - All interactive controls reachable by `Tab` / `Shift+Tab` in logical DOM order; no positive `tabindex`.
  - Custom composites (`Tabs`, `RadioGroup`, `Select`, `DropdownMenu`, `Accordion`) support Arrow/Home/End/Escape keys.
  - Opening a modal `Dialog`, `AlertDialog`, or `Drawer` moves focus inside; `Escape` or Close button dismisses it and restores focus to the trigger.
  - Visible `:focus-visible` ring on every control in light, dark, and `forced-colors` modes.
- **Forms & Feedback (`D212`, `D214`)**
  - Labels programmatically linked (`htmlFor` / `FormField`); errors wired via `aria-describedby` and `aria-invalid="true"`.
  - Inline validation preserves user input and focuses the first invalid field on submit failure.
  - Status updates use `role="status"` (`aria-live="polite"`); urgent failures use `role="alert"`.
  - Destructive account/page actions use `TypedConfirmDialog`; unsaved changes use `DirtyLeaveDialog` with "Keep editing" as the safe default.
- **Visual & Responsive**
  - Uses `@saas/ui` primitives and semantic Tailwind tokens only (no hex literals in component TSX).
  - Minimum `44x44px` interactive hit targets (`min-h-target` / `min-w-target`).
  - Essential 2D regions (tables/code) scroll locally inside their container without forcing page-wide horizontal scroll.
- **Scope & Integrity (`D216`, `D225`)**
  - Only implemented, role-permitted routes and real contract-backed sections render.
  - Storage behavior (cookies, `localStorage`, caches) matches the documented inventory (`D224`).

---

## 3. Manual, Browser, & Device Release Evidence

Automated Playwright runs on Chromium do **not** satisfy cross-browser or assistive-technology release gates (`D221`, `D222`, `O-S5-01`, `O-S5-07`). Record actual tester, date, build SHA, OS/browser/app versions, and observed outcomes before release signoff.

| Gate ID      | Scope                                                                    | Required Evidence                                                                                                                                                          | Status                                          |
| ------------ | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `O-S5-01`    | Warm-dark tokens, derived states & gallery visual review                 | Human design review of light/dark surfaces, focus, disabled, hover, error, and overlay states in `/dev-gallery` and live M0 screens                                        | **OPEN** — awaiting human designer signoff      |
| `O-S5-07a`   | Desktop screen reader & keyboard                                         | Manual **NVDA + Firefox** (latest stable) walkthrough of Sign-in, Sign-up, Consent, Onboarding, Dashboard Home, Settings tabs, and Mobile/Narrow Drawer                    | **OPEN** — awaiting manual tester session       |
| `O-S5-07b`   | Mobile screen reader & touch                                             | Manual **VoiceOver + Safari on physical iOS** walkthrough (touch targets, drawer focus restoration, form validation, 200% text size)                                       | **OPEN** — awaiting physical iOS device session |
| `O-S5-07c`   | Cross-browser matrix (`D222`)                                            | Latest two major stable **Chrome, Edge, Firefox, Safari** (desktop & mobile) checks beyond Chromium CI                                                                     | **OPEN** — awaiting non-Chromium browser runs   |
| `O-S5-07d`   | Embedded in-app browsers (`D222`)                                        | Physical **iOS & Android** stable **Instagram, TikTok, YouTube** in-app browser checks verifying open-in-browser guidance, copy-link fallback, and public flows as shipped | **OPEN** — awaiting physical device matrix      |
| Env (`AVX2`) | Full 13-step `pnpm verify` (`astro build`, `oxlint`, `prettier`, `knip`) | Full gate execution on CI / AVX2+ host (AVX-only local dev CPU exits 132 on native binaries)                                                                               | **OPEN** — run in CI / AVX2+ environment        |

### Manual Session Record Template

Copy and fill per release candidate:

```markdown
- **Milestone / Release:** M<n> (<commit SHA>)
- **Tester & Date:** <name>, YYYY-MM-DD
- **Environment:** <OS version>, <Browser / App + version>, <Screen reader + version>
- **Flows verified:** <routes / tasks>
- **Result:** PASS | BLOCKED (<issue link / details>)
```
