# Glossary — `@saas/web`

Terms as they are used inside this app. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                       | Meaning here                                                                                                                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Dashboard**              | The authenticated SPA itself. There is no marketing content here.                                                                                                                                                        |
| **Draft**                  | Editor state held in `localStorage`, mirrored to Upstash every 10 minutes. Never written to Postgres until publish.                                                                                                      |
| **Publish**                | The action that writes the page, purges the edge cache by URL and regenerates the OG image.                                                                                                                              |
| **Session**                | The cookie-only Better Auth session (`D133`, `D185`); the SPA never sees a database credential.                                                                                                                          |
| **Consent gate**           | Blocking `/consent` screen for new Google users who enter through Sign-In without prior 18+ and Terms consent (`D200`).                                                                                                  |
| **Reactivation gate**      | Blocking `/reactivate` screen shown while `deletionScheduledFor` is in the future (`D202a`).                                                                                                                             |
| **Onboarding**             | Five-step XState flow (`account -> slug -> links -> theme -> subscribe`) persisted on `user` (`D199`).                                                                                                                   |
| **Home baseline**          | The M0 dashboard Home (`src/pages/home.tsx`): onboarding progress/account summary plus an actionable empty state, with no fabricated metrics or future-feature links (D216, O-S5-06).                                    |
| **Env**                    | The `VITE_` variables validated in `src/env.ts` before the bundle boots.                                                                                                                                                 |
| **Sentry init**            | Optional locally, required in production; `VITE_SENTRY_DSN` absence throws before the app renders (D153).                                                                                                                |
| **Dirty work**             | Local unsaved edits, pending saves, or failed saves tracked by `DirtyWorkProvider`; saved unpublished drafts stay safe to leave (D214).                                                                                  |
| **Error map**              | Translation from oRPC/`AppError`/HTTP error payloads to localized `en.json` copy without exposing raw server prose (`src/lib/error-map.ts`).                                                                             |
| **Query keys**             | Typed TanStack Query key factory, 4xx non-retry policy, and optimistic rollback helper (`src/lib/query-keys.ts`).                                                                                                        |
| **App shell**              | The authenticated frame: brand, desktop sidebar, mobile drawer, theme selector, account footer, skip link and the single route-title/error/not-found boundary (`src/components/app-shell.tsx`).                          |
| **Navigation registry**    | The one typed list of implemented destinations, permitted roles and account items that both desktop and drawer render (`src/lib/navigation.ts`).                                                                         |
| **Account items**          | Registry entries pinned to the sidebar footer, currently account settings only (D213).                                                                                                                                   |
| **Freshness modal**        | Freshness-gated data/privacy dialog: `Dialog` with Escape focus restoration and an active badge while `freshUntil` is in the future (`settings-sections.tsx`, D212).                                                     |
| **Route title**            | A route `handle.title` resolver formatted through the catalog and the `shell.documentTitle` pattern; raw routes never become titles.                                                                                     |
| **Theme preference**       | The shared System/Light/Dark cookie applied before paint and resynced on focus, visibility and navigation; `src/lib/theme.tsx` exposes it to React (D206).                                                               |
| **Dev gallery**            | The development-only `/dev-gallery` route (`src/pages/dev-gallery.tsx`) showcasing `@saas/ui` primitives, tokens, and states; statically eliminated from production builds (`import.meta.env.DEV`).                      |
| **Language policy**        | Config-owned runtime locale set `en` / `["en"]` / formatting locale `en-US` / direction `ltr` (`site.languages`); unprefixed routes, hidden language controls, explicit `Intl` inputs (`D207`).                          |
| **Account timezone**       | Saved IANA zone on the session, validated through shared `isValidTimeZone` before save, passed by `AppShell` to `WebI18nProvider`, and used for every authenticated date/time format; invalid values fall back to `UTC`. |
| **UI acceptance baseline** | The automated WCAG 2.2 AA, responsive reflow, zoom/text-scaling, forced-colors/reduced-motion, and `limits.budgets` transfer checks plus open manual gates (`docs/agents/ui-acceptance-checklist.md`, T05.18).           |

## Boundaries

- Browser code. Never imports `@saas/db`, `@saas/auth`, `@saas/email`, `@saas/security`.
- Talks to `apps/api` only through `@saas/api-contract`.
- `noindex` on every route; this app is never a crawl target.
