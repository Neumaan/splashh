# Glossary — `@saas/web`

Terms as they are used inside this app. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term            | Meaning here                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Dashboard**   | The authenticated SPA itself. There is no marketing content here.                                                   |
| **Draft**       | Editor state held in `localStorage`, mirrored to Upstash every 10 minutes. Never written to Postgres until publish. |
| **Publish**     | The action that writes the page, purges the edge cache by URL and regenerates the OG image.                         |
| **Session**         | The cookie-only Better Auth session (`D133`, `D185`); the SPA never sees a database credential.                      |
| **Consent gate**    | Blocking `/consent` screen for new Google users who enter through Sign-In without prior 18+ and Terms consent (`D200`).|
| **Reactivation gate**| Blocking `/reactivate` screen shown while `deletionScheduledFor` is in the future (`D202a`).                         |
| **Onboarding**      | Five-step XState flow (`account -> slug -> links -> theme -> subscribe`) persisted on `user` (`D199`).               |
| **Env**         | The `VITE_` variables validated in `src/env.ts` before the bundle boots.                                            |
| **Sentry init** | Optional locally, required in production; `VITE_SENTRY_DSN` absence throws before the app renders (D153).           |
| **Dirty work**  | Local unsaved edits, pending saves, or failed saves tracked by `DirtyWorkProvider`; saved unpublished drafts stay safe to leave (D214). |
| **Error map**   | Translation from oRPC/`AppError`/HTTP error payloads to localized `en.json` copy without exposing raw server prose (`src/lib/error-map.ts`). |
| **Query keys**  | Typed TanStack Query key factory, 4xx non-retry policy, and optimistic rollback helper (`src/lib/query-keys.ts`).   |

## Boundaries

- Browser code. Never imports `@saas/db`, `@saas/auth`, `@saas/email`, `@saas/security`.
- Talks to `apps/api` only through `@saas/api-contract`.
- `noindex` on every route; this app is never a crawl target.
