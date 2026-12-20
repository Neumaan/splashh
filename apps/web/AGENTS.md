# Working in `@saas/web`

Authenticated React SPA for creators. Vite build, static assets on Cloudflare Workers.

## What this package owns

The authenticated React dashboard: routing, server-state wiring (`src/lib/query-keys.ts`), surface-owned English JSON catalog & React i18n (`src/messages/en.json`, `src/lib/i18n.ts`), API error localization (`src/lib/error-map.ts`), dirty-work coordination (`src/lib/dirty-work.tsx`), shared form/feedback patterns (`src/components/forms.tsx`, `src/components/feedback.tsx`), the app shell/navigation registry (`src/components/app-shell.tsx`, `src/lib/navigation.ts`), the auth/consent/reactivation screens and shared `AuthLayout` (`src/pages/sign-in.tsx`, `sign-up.tsx`, `forgot-password.tsx`, `reset-password.tsx`, `consent.tsx`, `reactivate.tsx`, `src/components/auth-layout.tsx`), the account/security/data-and-privacy settings sections (`src/components/settings-sections.tsx`, `src/pages/settings.tsx`), the M0 dashboard Home and onboarding UI (`src/pages/home.tsx`, `src/pages/onboarding.tsx`), the Pages management screen with its shared slug-claim field and deferred slug-availability hook (`src/pages/pages.tsx`, `src/components/slug-field.tsx`, `src/lib/slug-availability.ts`), theme preference wiring (`src/lib/theme.tsx`), the dev-only component & token gallery (`src/pages/dev-gallery.tsx`, `src/lib/dev-gallery-copy.ts`), the editor persistence, history, Link field, T06.06 content/social block seams and the page editor route and workspace (`src/pages/editor.tsx`, `src/editor/working-copy.ts`, `src/editor/undo-history.ts`, `src/editor/use-editor-state.ts`, `src/editor/preview-frame.tsx`, `src/editor/link-fields.tsx`, `src/editor/content-blocks.ts`, `src/editor/content-fields.tsx`, `src/editor/content-*-fields.tsx`, `src/editor/content-fields-common.tsx`, `src/editor/editor-workspace.tsx`, block registry/commands/list/picker/inspector/preview/profile/header/notices, remote sync, conflict review, backup scheduler, writer lock, schedule, validation and media-picker seam) with the sandboxed preview entry (`preview.html`, `src/preview/`), the installable web app artifacts/plugin (`pwa/`), PWA update coordinator and notices (`src/lib/pwa.tsx`, `src/lib/pwa-update.ts`, `src/components/pwa-notices.tsx`), and the oRPC client.

## What it must never do

- **Never ship the dev gallery in production.** Keep `/dev-gallery` and its copy module gated strictly behind a static `import.meta.env.DEV` conditional in `src/app.tsx`, and never list `/dev-gallery` in `packages/config/routes.ts` or `src/lib/navigation.ts`.

- **The contract is the only API surface.** Import routes and types from `@saas/api-contract`; never hand-write a fetch path.
- **`ky` is the client.** Do not replace it with `fetch`.
- **TanStack Query owns server state.** No ad-hoc caching layer, no duplicated loading flags.
- **No server packages.** `@saas/db`, `@saas/auth`, `@saas/email`, `@saas/security` are forbidden here.
- **PWA caches stay public-shell-only.** The generated service worker allowlist is versioned `assets/*` files plus the offline fallback. Never cache API responses, private HTML or data, navigation HTML, source maps or cross-origin requests; no push or offline editing.
- **Updates never force activation.** Download updates in the background and wait for an explicit Update now; activation requires no unresolved dirty/pending/failed work and acknowledgement from every open client. Saved unpublished drafts are safe to leave, re-evaluate when work resolves or clients close, and leave the current app usable on failure. Fresh installs may activate immediately, but updates must never auto-`skipWaiting()`.
- **PWA policy is config/token/catalog owned.** Paths, scope, start URL, display mode, cache/update/lock names and token mappings come from `@saas/config/site` (`site.pwa`); visual colors come from `@saas/ui` tokens; copy comes from the `pwa` catalog namespace; icons come only from `site.assets.pwaIcons` after O-S5-02 approval. Never add placeholder icons or new PWA storage (install guidance is in-memory only; the theme cookie stays non-auth).
- **No secrets in the bundle.** Only `VITE_*` variables are exposed; nothing sensitive goes in them. `src/env.ts` validates them; tests inject the source instead of mutating `import.meta.env`.
- **Drafts are local first.** Editor state goes to `localStorage`, mirrors to Upstash, and reaches Postgres only on publish. The editor sends only validated draft JSON to the conditional R2 backup endpoint, never pending invalid input; missing or stale Upstash cache is never authoritative, and conflicts pause remote writes without locking the local working copy.
- **The editor is one responsive DOM.** `src/editor/editor-workspace.tsx` renders a single containing-block layout for desktop and narrow widths; never duplicate desktop/narrow tabs or controls. Register blocks only through `src/editor/block-registry.ts` (the eight D229 core types) and keep unimplemented options and styling controls hidden.
- **The writer lock is one per owner/page.** Use `src/editor/writer-lock.ts` Web Locks and `BroadcastChannel` handoff; never allow two tabs to write, never release a lock before a successful local save when handing off, and always keep the draft readable in read-only mode when the lock or local store is unavailable.
- **Schedules use creator timezone semantics.** Enter and format schedule fields through `src/editor/schedule.ts`; full timezone/DST semantics stay with T06.10. Media selection stops at the `mediaPicker` seam until T06.11; richer block fields stay with T06.05–T06.07; validation/publish handoff stays with T06.12.
- **Link fields reuse contract policy.** `src/editor/link-fields.tsx` validates destinations through `linkDestinationSchema`/`linkDestinationKind`, keeps curated icons and ready thumbnails mutually exclusive, offers Open in new tab only for web destinations, stages invalid partial input as pending entries, and takes every string from the catalog; never re-derive URL rules or hardcode labels. Preview messages carry the catalog `opensInNewTab` label required by `RendererLabels`.
- **Content block fields stay pending-aware.** Every content/social field validates against shared contract rules and `@saas/config` bounds, stages invalid or unfinished input as pending so it survives reload and blocks publish (D232), and renders only catalog copy (`editor.content.*`) with no hardcoded strings, URLs or limits (D235, D238).
- **One navigation registry.** `src/lib/navigation.ts` drives desktop and drawer; never hardcode a link, and never list an unbuilt or role-forbidden screen.
- **Titles and labels come from the catalog.** Route `handle` resolvers and shell labels read `src/messages/en.json`; no JSX copy and no raw route names.
- **English-only locale handling.** Runtime `site.languages` stays `en`/`["en"]`/`en-US`/`ltr`; keep routes unprefixed, hide language switcher/language-region settings across shell, auth and settings, and do not promise multilingual or RTL UI. Pass explicit `en-US` and the saved `session.timezone` to formatters; use shared `@saas/i18n` timezone validation with no host-default `Intl` locale, and assert config-driven document output and valid IANA timezone outcomes in tests rather than internal `Intl` call traces. Pseudo-locales and RTL/add-language fixtures stay under `tests/` only; no dormant locale preference fields.
- **No nested `<main>`.** `SidebarShell` owns the skip-link target; pages render headers and sections only.
- **Theme policy is shared.** Use `@saas/ui/theme` behind `src/lib/theme.tsx`; never write `data-theme` or the preference cookie directly.
- **Multi-step flows are XState machines.** Onboarding (`/onboarding`), editor/publish and checkout use explicit `xstate` machines (`src/lib/onboarding-machine.ts`); do not encode them as a pile of `isLoading`/`step` booleans.
- **Cookie-only sessions.** Use `credentials: "include"` via `apiHttp` in all environments (`D133`, `D185`); bearer preview mode is removed.
- **`noindex` everywhere.** This app must never appear in a search result.
- **Sentry is required in production.** `src/observability/sentry.ts` refuses a missing `VITE_SENTRY_DSN` when `import.meta.env.PROD`; `src/main.tsx` exempts loopback (`localhost` / `127.0.0.1`) so offline `pnpm build && pnpm test:e2e` runs without secrets while deployed hosts still fail closed (D153, O-S3-07).

## Before finishing

```bash
pnpm --filter @saas/web build
pnpm typecheck
pnpm lint
pnpm boundaries
```
