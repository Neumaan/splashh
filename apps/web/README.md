# `@saas/web`

Authenticated creator dashboard: a Vite + React single-page app, shipped as static assets on Cloudflare Workers.

Routing is React Router's data router; server state is TanStack Query; every request goes through `@saas/api-contract` and `ky`. Multi-step flows use XState once the first real flow lands; it is not installed ahead of a machine because an unused dependency is dead weight.

## Status

Spec 4 auth, legal consent (`/consent`), soft-deletion reactivation (`/reactivate`), five-step XState onboarding (`/onboarding`), and account settings (`/settings`) routes and gates are implemented, alongside T05.03 shared feedback, form, error-localization, query-key, JSON i18n (`src/messages/en.json`), and dirty-work patterns. T05.05 moves the sign-in, sign-up, forgot/reset-password, consent and reactivation screens onto the shared `AuthLayout`, `@saas/ui` primitives and catalog copy without changing backend auth rules. T05.06 migrates account/security/data-and-privacy settings — profile and IANA timezone, password/email, Google linking, two-factor enrollment with one-time recovery codes, active sessions, export, and typed-confirmation deletion — onto the shared primitives and catalog. T05.07 builds the M0 dashboard Home from real onboarding/account state — an onboarding progress card, account summary, and an actionable empty state for page tools — with no fabricated metrics, page-status cards, activity feed or links to unbuilt features. Spec 6 T06.02 adds the Pages management screen (`src/pages/pages.tsx`): the owner-scoped list with search-before-pagination and cursor "Load more" batches, atomic Create and Duplicate claims collecting an explicit title with an available slug, the dashboard-only title rename, and permanent deletion behind the typed current-slug confirmation; the onboarding slug step now claims the page title together with the slug in one RPC (D234, D191, D212, D76 — no plan-meter UI anywhere). Spec 6 T06.04 adds the local-first editor persistence seams — the owner/page working copy, bounded undo history with one-second typing coalescing, the `useEditorState` hook, and the sandboxed preview frame posting validated drafts to the standalone `preview.html` entry that renders through `@saas/page-renderer` with inert links. Spec 6 T06.05 adds the standalone Link block editor fields (`src/editor/link-fields.tsx`): required title and destination validated through the shared four-scheme `linkDestinationSchema`, one curated Phosphor icon or ready thumbnail visual kept exclusive, default-off Highlight, web-only Open in new tab with an accessible public indication, and pending-input staging that preserves invalid partial input; the preview label protocol now carries `opensInNewTab` from the catalog to the shared renderer. Spec 6 T06.07 adds the standalone Video and Music block editor fields (`src/editor/embed-fields.tsx`): one exact HTTPS provider share URL validated through the shared D236 parser (`videoShareUrlSchema`/`musicShareUrlSchema`), field errors for unsupported hosts and paths, pending-input staging for invalid partial input, read-only disabling and no provider request; the preview label protocol now carries provider-specific `embedTitles` for the shared renderer. Spec 6 T06.06 adds the content and social block editor slice (`src/editor/content-blocks.ts`, `content-fields.tsx`, `content-*-fields.tsx`, `content-fields-common.tsx`): Header text and alignment, structured Text (paragraphs, bold/italic runs, inline links, three-level ordered/unordered lists with the shared visible-character and node budgets), Divider, Image (ready owned asset, meaningful/decorative alt policy, per-placement crop/focal point, caption and optional link) and Social icons (ordered independent network placements, destination validation and public email/phone disclosure), all pending-aware across reload and publish-readiness checked (`D232`, `D235`, `D238`). Spec 6 T06.11 adds the owner-scoped Media library screen (`src/pages/media.tsx`): quota summary (bytes and asset count via shared `Intl` formatters), upload intake through `media.initUpload` → short-lived signed PUT → `media.confirmUpload`, a tile grid with variant thumbnails and persisted failure reasons with recovery guidance, filename search and `All`/`Images`/`Unused` filters with 24-item cursor "Load more" batches, per-asset detail with variant preview, suggested alt, usage/placements/holds/variants, explicit replacement of selected draft placements with another ready immutable asset, explicit hold release behind a filename-typed dialog, and deletion blocked while referenced or held behind the typed `DELETE` confirmation (D228, D234, D238–D240). Spec 6 T06.13 completes the fixed public page profile (`src/editor/profile-card.tsx`, `content-social-fields.tsx`, `workspace-commands.ts`): editable display name, avatar asset reference through the media-picker seam, plain-text bio and independent ordered contact links with explicit public disclosure, seeded once from the account name when within limits and never from the private account email; the preview canvas selection back-channel focuses the profile card from pointer or keyboard. Spec 6 T06.03 adds the working page editor (`src/pages/editor.tsx`, `src/editor/` (includes the T08.06 `section-panel.tsx` section management surface and the T08.04 per-section layout picker with the grid/cards column picker and the refuse-without-loss incompatibility notices)): the top bar, public-profile fields, eight-block registry and picker, reorderable block list, inspector, live preview pane and undo/redo; keyboard and pointer block management; local-first working-copy saves with bounded pending input and field errors restored across reload; conditional R2 backup, exact-revision confirmation, conflict compare/keep-local/use-remote flows; the per-page writer lock with cross-tab handoff, read-only recovery and navigation guards; schedule fields in the creator's time zone; and the single responsive DOM used at desktop and 360px widths (D229–D232, D237, D240). Spec 8 T08.02 adds the scene timing control and page-level backdrop editor to the design panel (`src/editor/design-panel.tsx`): Follow theme / Locked to Day / Locked to Night / Match visitor's time replace the page-level scene through `setSceneTiming`, and the backdrop editor edits the theme's light/dark variant backdrops (the Day/Night phases) across solid, two-stop gradient, dot grid and ready image kinds with fit, focal point, solid fallback, overlay color and five-point overlay strength — finite inputs outside their confirmed bounds are refused, an image kind switch stays staged until its ready asset is chosen, and the sandboxed preview renders the visitor-local phase of its render instant through the renderer's `scenePhase` option (CUS-02). Spec 7 T07.04 adds optional Link preview suggestions in the Link inspector: typing or pasting alone sends no request, committing an eligible HTTPS destination through blur/Enter or pressing Refresh calls the authenticated guarded `links.preview` endpoint, suggestions stay separate from manual Title/Thumbnail overrides, stale results for edited-away URLs are ignored, and fetched metadata/HTML is never rendered as markup (T07.04). T05.04 adds the shared app shell: grouped sidebar and mobile drawer from one navigation registry, catalog-owned route titles, route error/not-found boundaries, dirty-navigation blocking, and the D206 theme selector (`stub: true` remains until Spec 5 completes). T05.17 adds the installable web app slice: config-driven manifest/standalone metadata, a public-shell-only service worker with an offline fallback, dismissible install guidance, and a user-approved cross-tab update flow that waits for unresolved work and client acknowledgement (`O-S5-02`/`O-S5-04`/`O-S5-07` release gates remain open).

## Run

```bash
pnpm --filter @saas/web dev
pnpm --filter @saas/web build
```

## Boundaries

- Browser code only. Never imports `@saas/db`, `@saas/auth` (except pure `@saas/auth/roles` if needed), `@saas/email`, `@saas/security`.
- No database credential ever reaches this bundle.
- Every route is `noindex`; this app is not a crawl target.

## Auth sessions

Clerk sessions (`<ClerkProvider>` + `ClerkTokenBridge`) attaching Bearer JWTs on outgoing oRPC requests while `apiHttp` keeps `credentials: "include"`; previews remain disabled in `wrangler.jsonc`.

## App shell

Authenticated routes render inside `src/components/app-shell.tsx`. `src/lib/navigation.ts` is the single registry for the desktop sidebar and mobile drawer (D213): it lists only implemented screens, filters by session role, drops empty groups, keeps account items in the footer, and recomputes `aria-current` from the pathname. Home and Pages join the group registry; settings stays an account item.

Route `handle.title` resolvers build the document title from `src/messages/en.json`; the root error boundary and `*` route set their own titles and never expose raw error text. Dirty work is guarded once by `useBlocker`, so every in-app link and history move shares the accessible leave dialog (D214).

`vite.config.ts` injects the document language/direction through `src/lib/document-shell.ts` (asserted against the real `index.html` as `lang="en" dir="ltr"`), plus the fallback title and synchronous theme prepaint script from `@saas/config/site` and `@saas/ui/theme`; `index.html` deliberately owns none of those values. At runtime, `WebI18nProvider` keeps `document.documentElement.lang` and `dir` aligned with the active policy (`en`/`ltr`), and `AppShell` scopes `WebI18nProvider` to `session.timezone` so all authenticated date/time formatters reflect the user's saved IANA timezone without exposing a language switcher while only English ships (D207). The theme selector persists a System/Light/Dark selection in the shared parent-domain preference cookie and resyncs on focus, visibility and navigation without a first-paint flash (D206).

## Language, locale and timezone (T05.16)

- Runtime policy comes from `site.languages`: `en`, `["en"]`, formatting locale `en-US`, direction `ltr`. App routes remain unprefixed and no language switcher or language/region setting appears in the app shell, auth screens or account settings while English is the only supported language (D207).
- `browserTimezone()` reads the browser IANA zone with the explicit `site.languages.formattingLocale` (`en-US`) instead of a host-default `Intl` locale and normalizes it through `@saas/i18n` with a `UTC` fallback, yielding a valid IANA zone. Profile edits validate through shared `isValidTimeZone` before calling `updateProfile`, and server formatting/validation uses the same explicit-locale helper.
- `AppShell` feeds `session.timezone` into `WebI18nProvider`; client date/time output therefore matches server `en-US` formatting for the same explicit IANA zone. Pseudo-locales and RTL/add-language fixtures stay in `tests/` and never alter runtime `site.languages`; no localized routing or dormant locale-preference field exists.

## Installable web app (T05.17)

`pwa/artifacts.ts` generates the manifest, service worker and offline fallback at build time from `site.pwa`, `site.assets.pwaIcons`, `@saas/ui/tokens.css` and `src/messages/en.json`; `pwa/plugin.ts` emits them and injects the head metadata in `vite.config.ts` (dev middleware serves the same artifacts). Manifest colors resolve from design tokens, and the `icons` array is omitted while `site.assets.pwaIcons` is empty pending approved artwork (O-S5-02).

The generated service worker precaches only versioned public `assets/*` files (source maps excluded) plus `site.pwa.offlineFallbackPath`. Navigations use the network and fall back to the offline page on failure; HTML, API responses, private data and cross-origin requests are never cached. Installing a fresh worker activates it; updates download in the background without automatic activation and only call `skipWaiting()` after an explicit `SKIP_WAITING` message. Offline editing and push notifications are not implemented.

`src/lib/pwa.tsx`, `src/lib/pwa-update.ts` and `src/components/pwa-notices.tsx` own the app-side behavior. A persistent notice offers Update now/Later for a downloaded update. Accepting coordinates across open tabs with Web Locks presence locks and a BroadcastChannel: `DirtyWorkProvider` dirty work, pending saves and failed saves block the update, while saved unpublished drafts remain safe to leave; every affected client must acknowledge readiness before activation. The coordinator re-evaluates when work resolves, a client closes or announces its state, and on visibility/online resync; activation reloads only after the controller changes, and failures keep the current version usable with a retry action. Install guidance is in-memory only (no new storage or cookie), appears for `beforeinstallprompt` or iOS Safari, stays hidden in standalone display mode and is dismissible; without service-worker or install support the dashboard remains an ordinary working SPA. PWA copy lives in the `pwa` namespace of `src/messages/en.json`.

Storage/security evidence: the only PWA storage is the `splashh-public-shell-<buildId>` cache holding the versioned public shell assets and offline fallback; the theme preference cookie remains non-auth, and no PWA cookie/localStorage/sessionStorage/IndexedDB entries, API caches or push subscriptions are added. Tests: `tests/pwa-artifacts.test.ts` and `tests/pwa-notices.test.tsx` (Vitest), `e2e/pwa.spec.ts` (real-build manifest/cache inventory, fresh install, offline fallback, Later/apply update, dirty/pending/failed cross-tab waits, unacknowledged client hold, dirty client close and iOS guidance). Release acceptance of approved icons, the Spec 15 storage disclosure/classification and real-device/manual install evidence stays blocked by O-S5-02, O-S5-04 and O-S5-07. Spec 8 T08.05 adds the block-styling layer on the T08.01 theme commands (`src/editor/theme-commands.ts`): the per-type meaningful-control matrix (`themeBlockStylingMatrix`), block-type defaults (`setTypeDefault`/`resetTypeDefaultProperty`), the Flat look (`flattenAppearance` clears the three decoration opt-ins only), and the distinct resets — Reset this override (one block), Reset block overrides (bulk, confirmed), Reset all appearance (Peach starter) — with the design panel (`src/editor/design-panel.tsx`) offering matrix-driven override and type-default selects, value lists read from `@saas/config/themes`, and all copy in `editor.theme.*` catalog keys (CUS-05, CUS-12). Spec 7 T07.05 wires inline destination safety status (`checking`, `safe`, `blocked` with plain-words reason, `unknown`) and accessible false-positive appeal submission (`src/editor/link-safety.tsx`, `link-fields.tsx`, `block-inspector.tsx`, `editor-workspace.tsx`, `pages/editor.tsx`) plus `destination_safety.*` readiness copy (`publish-review-panel.tsx`) using catalog strings in `src/messages/en.json`.

## Link previews (T07.04)

`src/editor/link-preview.ts` defines the `LinkPreviewPort` wired in
`src/pages/editor.tsx` to the authenticated `links.preview` RPC and passed
through `EditorWorkspace` and the Link inspector
(`src/editor/link-block-inspector.tsx`). `src/editor/link-fields.tsx` mounts
the "Link preview" region only when the port is present. Typing or pasting a
destination sends zero requests; a valid eligible HTTPS URL is fetched
automatically only on creator commit through blur or Enter, and the manual
Refresh button uses the same guarded endpoint. Fetched title and processed
image remain separate suggestions until the creator explicitly applies them;
manual Title and Thumbnail visual values are never overwritten automatically.
Editing the destination or unmounting ignores late results, and failure,
unavailability or rate limiting leaves manual editing and local saving intact
with localized status/retry guidance (`editor.inspector.linkPreview*` and
`errors.rateLimitedWithRetry`). Only the contract's asset-backed image URL is
rendered as an `<img>`; fetched HTML is never inserted into the dashboard.
`EditorWorkspace` disables document scroll anchoring while mounted so
asynchronous preview status or suggestion growth in the inspector cannot move
other controls between pointer down and pointer up.
Tests: `tests/link-preview.test.tsx` plus the editor flow in
`e2e/editor.spec.ts`.

## Editor content blocks (T06.06)

`src/editor/content-blocks.ts` owns the content block draft/readiness helpers
(`CONTENT_BLOCK_TYPES`, `createContentBlockDraft`, social/image destination
normalization, `evaluateBlockPublishReadiness`,
`evaluateDocumentPublishReadiness`, `publishableDocument`) and reads limits and
the social network policy from `@saas/config/limits` and `@saas/config/social`.
`ContentFields` dispatches each block type to its inspector fields:
`HeaderFields`/`DividerFields`, `TextFields`, `ImageFields` and
`SocialIconsFields`. Every field validates with the shared
`@saas/api-contract` rules, stages invalid or unfinished input as pending so it
survives reload and blocks publish (D232), and renders catalog copy from the
`editor.content.*` namespace. Meaningful Images without alt remain valid drafts
but fail publish readiness; decorative Images store `alt: ""`. Email and phone
social entries normalize to `mailto:`/`tel:+` and display the explicit public
contact disclosure (D235, D238). Tests: `tests/content-fields.test.tsx` and
`tests/use-editor-state.test.tsx`.

## Media library (T06.11)

`src/pages/media.tsx` is mounted at `routes.app.media()`: quota summary, upload
through `media.initUpload` → signed PUT → `media.confirmUpload`, a tile grid
with variant thumbnails, status/usage chips and persisted failure reasons with
recovery guidance, filename search, `All`/`Images`/`Unused` filters with
24-item cursor "Load more" batches, and a selected-asset detail panel with
preview, suggested alt, placements/usage, holds released behind a
filename-typed dialog, draft-placement replacement by another ready immutable
asset, and typed-confirm deletion disabled while referenced or held. Copy lives
under the `media` namespace of the lazy `src/messages/media.json` catalog (so
the Media route's copy stays in its own chunk under the D223 cold-route budget);
tests are `tests/media.test.tsx` and `e2e/media.spec.ts`.

## Editor QR downloads (T07.07)

`src/editor/qr-download.tsx` provides the accessible download dialog used in the page header (`Download page QR`) and link inspector (`Download link QR`): format (`SVG`/`PNG`) and PNG size (`256`, `512` default, `1024`) choices come from `@saas/config/qr`, labels use `Intl` number formatting and `editor.qr` catalog copy, the server response is saved through a temporary object URL that is revoked after download, and failures map through `parseApiError`. `QrDownloadControl` opens a labelled dialog with the profile export in `WorkspaceHeader` or a link export in `LinkBlockInspector`; the link section appears only for web destinations (`linkDestinationKind(destination) === "web"`), email/phone links show the web-only note, and a publish-first `NOT_FOUND` renders the localized publish guidance instead of a raw error. `src/editor/qr-download-port.ts` backs the default `QrDownloadPort` with `qr.profile`/`qr.link`; `EditorWorkspaceProps.qrPort` allows test injection while the real `pages/editor.tsx` route uses the default API port. Tests: `tests/qr-download.test.tsx`; `tests/link-fields.test.tsx`, `tests/editor-workspace-editing.test.tsx` and `tests/block-registry.test.ts` cover the wired link inspector and preserved standalone fields.

## Quality baseline & dev gallery (T05.18)

- `src/pages/dev-gallery.tsx` and `src/lib/dev-gallery-copy.ts` render an interactive showcase of `@saas/ui` primitives, semantic tokens, light/warm-dark modes, form validation states, and overlays. `src/app.tsx` mounts `/dev-gallery` strictly behind `import.meta.env.DEV` so production `dist/` bundles contain zero gallery route strings or chunks.
- Automated baseline checks live in `tests/dev-gallery.test.tsx`, `tests/bundle-budget.test.ts`, and `e2e/a11y.spec.ts` (WCAG 2.2 AA axe scans in light/dark, 320/360/768/1280 reflow, 400% zoom & 200% text scaling, `forced-colors`/`reduced-motion`, and `limits.budgets` cold-route transfer checks).
- Shared release acceptance criteria and open human/device signoffs (`O-S5-01`, `O-S5-07`) are tracked in [ui-acceptance-checklist.md](file:///docs/agents/ui-acceptance-checklist.md).

## Page editor (T06.03)

`src/pages/editor.tsx` is mounted at `routes.app.pageEditor(pageId)` and gates on connectivity, session refresh, the owner page list and the draft store before rendering `EditorWorkspace`. `src/editor/editor-workspace.tsx` owns one responsive DOM (no desktop/narrow duplicate tabs or controls) combining the top bar (`workspace-header.tsx`), notices (`workspace-notices.tsx`), profile card (`profile-card.tsx`), picker (`block-picker.tsx`), list (`block-list.tsx`), inspector (`block-inspector.tsx`) and preview pane (`preview-pane.tsx`).

- **Registry (`block-registry.ts`)** declares only the eight core block types (`link`, `header`, `text`, `divider`, `image`, `social-icons`, `video`, `music`) with their schema, defaults, inspector and shared-renderer entry; unimplemented options and styling controls stay hidden (D229) and unregistered types never render.
- **Commands (`workspace-commands.ts`, `block-commands.ts`)** cover add, configure, reorder, hide, pin, schedule, duplicate, remove, undo and redo. Every command emits its catalog announcement; keyboard paths use Enter/Space/arrow/Tab flows, pointer drag reorders, and focus recovers to the affected row or control.
- **Local save and recovery (`use-editor-state.ts`, `working-copy.ts`, `undo-history.ts`)** write each edit to the owner/page `localStorage` working copy, keep bounded pending invalid input and its field errors across reload, and block Publish while unfinished input exists. Typing coalesces per `limits.editor.typingGroupMs`; undo history is bounded by `limits.editor.undoActions` (D231, D232).
- **Remote sync (`use-remote-sync.ts`, `backup-scheduler.ts`, `use-conflict.ts`, `remote-draft.ts`)** backs up changed validated draft JSON only every `limits.editor.backupIntervalMs` (ten minutes), confirms the exact returned revision, refreshes Upstash asynchronously, and never treats a missing or stale cache as authoritative. Conflicts pause remote writes and Publish while the local draft stays editable; the creator compares drafts and chooses keep-local or use-remote behind confirmation, and a changed remote renews the conflict. Reconnect rechecks the session and server revision (D231, D232).
- **Writer lock (`writer-lock.ts`)** holds one Web Lock per owner/page and coordinates handoff over `BroadcastChannel`. When the lock is unavailable or held in another tab, the readable draft opens read-only with Retry; the second tab offers "Edit in this tab", the current writer completes a successful local save before releasing, the new writer reloads saved state, failed handoffs retain unsaved input and copy-draft recovery, navigation is guarded on failure, and a loaded lock holder can keep editing locally while offline while opening the editor/media/publish requires connectivity (D232).
- **Schedule and validation (`schedule.ts`, `validation.ts`, `media-picker.ts`)** enter schedule bounds in creator time-zone semantics and expose a media-picker seam now backed by the T06.11 Media library and media RPC surface while T06.10 owns full timezone/DST semantics and T06.12 owns full validation/publish handoff (D237).
- **Publish readiness (`publish-review.ts`, `publish-review-panel.tsx`, T06.12)** renders the validate-and-review surface: every field-level issue — structural, incomplete input, destinations, schedules, server asset verdicts and the creator's own saved invalid input — linked to its field with a Go-to-field path that selects and focuses the owning block. The local list comes from the shared contract collector (`collectPublishReviewIssues` through `evaluateDocumentPublishReadiness`), so the editor's early feedback and the server's binding validation share one vocabulary and can never drift; pending invalid input never leaves the browser (D232) and always blocks. Check with the server calls `pages.reviewPublish` with the current working state — the valid last local edit before its next backup, so full-state publishing needs no prior sync (D231) — and merges the server verdict (including asset readiness/ownership) into the list; it needs connectivity, and an unresolved revision conflict pauses the review and the check exactly as it pauses remote writes and Publish (D231). All copy lives under the `editor.review` catalog namespace.
- **Preview and headers (`preview-frame.tsx`, `public/_headers`)** keep the preview frame sandboxed to scripts only and skip it in the editor tab order unless profile selection is wired, while serving `assets/*` with `Access-Control-Allow-Origin: *` so the opaque-origin frame can load its module entry in production and in built-server tests (D230). With T06.13 the frame is keyboard reachable and accepts only the exact ready and profile-selection notifications from its own content window, reposting the current draft when the entry announces its listener is ready.

## Public page profile (T06.13)

`src/editor/profile-card.tsx` renders the fixed public profile region separate
from the internal page title and private account details. Display name and
plain-text bio keep exact raw input with catalog length errors (`limits.content.displayName`
and `limits.text.bio`); invalid or unfinished values stay staged as pending
input (`blockId: "profile"`) and block publish readiness. A blank display name
fails publish validation while allowing zero body blocks, so a profile-only
page can pass readiness. The editor seeds `profile.displayName` once from the
account name only when its trimmed length is within the limit and never copies
the account email.

`src/editor/workspace-commands.ts` adds `changeProfileField` (display name,
bio and avatar asset reference validated by `blockAssetIdSchema` with pending
`avatarAssetId` recovery) plus independent `replaceProfileLink` /
`addProfileLink` / `moveProfileLink` / `removeProfileLink` commands. The
avatar uses the immutable asset-reference seam with the optional
`mediaPicker` callback; T06.11 supplies the image media library and RPC
surface, while wiring avatar selection into the editor's profile picker remains
a handoff. The shared `SocialLinksFieldset` in
`src/editor/content-social-fields.tsx` validates network URLs and explicit
normalized email/phone entries, shows the public-contact disclosure, and keeps
the profile link list independent of every block social list. Pending fields
are `displayName`, `bio`, `avatarAssetId` and `links.<index>.url` /
`links.<index>.network`.

The preview entry (`src/preview/preview-app.tsx`) passes the opt-in
`profileSelection` control to `@saas/page-renderer`, posts the strict
`PREVIEW_READY_MESSAGE_TYPE` (`saas.page.preview-ready`) handshake once its
listener is installed so the host reposts the current draft, and posts back
the strict `PREVIEW_SELECT_PROFILE_MESSAGE_TYPE` (`saas.page.select-profile`)
message; `src/editor/preview-frame.tsx` validates the payload and `event.source`
against its own frame window before reposting the draft on ready or selecting
the profile card, moving focus to the profile region and announcing
`editor.profile.selected`.
The public host omits `profileSelection`, so public markup stays scriptless.
Renaming the internal page title stays dashboard metadata (D234); public
browser metadata derives from public fields and belongs to Spec 7's public
host handoff.

Copy lives under the `editor` namespace of `src/messages/en.json`. `page_draft_saved` is captured by the API only after a successful confirmed backup (D240).

## Block registration boundaries and growth handoffs (T06.09)

`src/editor/block-registration.ts` defines the typed `BlockRegistryEntry<T>`
requirements: a strict draft **schema** from `@saas/api-contract`
(`blockDraftSchemas`), a strict publish **validation** schema
(`blockPublishSchemas`), an **inspector** registration (`fields` metadata, a
`note` such as Divider, or a `custom` component such as
`social-icons-inspector.tsx`), and a **renderer** entry delegating to
`@saas/page-renderer`'s `BlockContent`. `src/editor/block-registry.ts` registers
only the eight D229 core types; `listRegisteredBlockTypes()` derives the
picker's catalog from the registry, so incomplete or unregistered types never
appear. `isBlockPublishComplete` validates through the per-type publish schema,
and `validateBlockDraft`/`createBlockDraft` reject unsupported types. At the
contract seam, strict v1 draft and publish documents reject any type absent
from the eight-type maps, while `futurePageDocumentSchema` preserves unknown
future-version documents carrying future blocks verbatim (D233).
`tests/block-picker.test.tsx`, `tests/block-registry.test.ts` and
`packages/api-contract/tests/page-document.test.ts` cover the real
registry-driven picker, the four registration requirements, unsupported-type
rejection and future-version round-trips.

The picker stays at eight core types throughout M1. Future owners extend the
same seam in one complete slice (no production slots or dead controls, D229):

| Owner (milestone)                             | Handoff: add all together                                                                                                                                                                                                                                                         |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **T06.08 Contact form** (M3)                  | Add `contact` draft and publish schemas in `@saas/api-contract`, the registry entry with schema/validation/inspector/renderer, the public `BlockContent` case, and the verified-recipient Messaging submission path.                                                              |
| **Spec 10 Newsletter** (M3/M4, NWS-01–NWS-15) | Add `newsletter` to `blockDraftSchemas` and `blockPublishSchemas`, register it in `apps/web/src/editor/block-registry.ts` with its inspector and renderer, add its `@saas/page-renderer` `BlockContent` case, and ship the list/signup service, API and public behavior together. |
| **Spec 11 Quizzes** (M5, QZ-01–QZ-09)         | Add `quiz` to both contract maps, register its form/schema/inspector/renderer, extend `BlockContent`, and ship the quiz definition, scoring and public runtime together.                                                                                                          |
| **Spec 12 Booking** (M6, BKG-01–BKG-12)       | Add `booking` to both contract maps, register its form/schema/inspector/renderer, extend `BlockContent`, and ship availability and booking service/runtime together.                                                                                                              |

Each owner keeps reference schemas, pickers and runtime behavior in their own
spec; T06.09 supplies only the boundary. T06.12 delivers the readiness
handoff today: the shared collectors (`collectPublishReviewIssues`,
`collectBlockPublishReadinessIssues`) and the `pages.reviewPublish` server
procedure already classify growth-block documents through the same strict
publish schemas (`blockPublishSchemas` / `pageDocumentV1PublishSchema`) when
those blocks arrive.

## Entry points

| Export path | File           |
| ----------- | -------------- |
| `@saas/web` | `src/main.tsx` |

## Config keys

`VITE_API_URL`, `VITE_SENTRY_DSN`, `VITE_SENTRY_RELEASE`, `VITE_TURNSTILE_SITE_KEY` - validated in `src/env.ts` before the app boots. Only VITE_ variables reach the browser bundle. Sentry refuses to start in production without a DSN (D153).

The English catalog excludes retired custom-auth copy and obsolete editor labels, keeping the combined section, layout and styling release inside the existing initial-load budget.
