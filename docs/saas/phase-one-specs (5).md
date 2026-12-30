# Phase one spec list

Working name: [Product name]

This file is the grilling agenda for phase one. It lists 17 specs, and each spec lists the topics an AI agent will grill you on. It is built from every section of `phase-one.md`, plus the layout and stack details in `architecture.md`, `techstack.md`, and `opensource.md`. Each spec is grilled, then split into tickets.

## 1. How to read this file

- How this file is used. Everything under "Topics to grill" is a topic for the grilling, not a decision. The AI agent asks you about every topic, you answer, and your answers become the final spec and then the tickets. "Open questions and conflicts" are the problem spots I already know about, so grill those first. "Done when" lines are my proposed finish lines and are also open for grilling. After you answer, the answers go into the PRD and the other documents.
- Scope rule. These specs are for phase one only, which is your first launch. There is no free plan in phase one. A free plan may come after you have paying customers, so the whole-product documents can mention it as later. `phase-one.md` is the source of truth for scope. `prd.md` and `feature.md` describe the whole product across all phases, so their later-phase items are not in these specs.
- Requirement IDs (ACC-01, PGE-02, and so on) come from section 5 of `phase-one.md`. All 104 IDs are accounted for in section 10 of this file. 102 belong to a spec and 2 are deferred.
- "Stretch" means the requirement is priority Could in `phase-one.md`.
- "Blocked by" names an open question (Q1 to Q14) from `phase-one.md` section 16 that must be answered before the spec can be finished.
- "Milestone" is the build milestone (M0 to M8) from `phase-one.md` section 12.
- "Tables" are the database tables from `phase-one.md` section 8 that the spec owns.
- "Events" are the analytics events from `phase-one.md` section 11 that the spec emits.
- Sections 4 to 9 map the non-requirement parts of `phase-one.md` (events, tables, non-functional requirements, risks, exit criteria, open questions, extras) onto the specs, so nothing is left without an owner.

### 1.1 Rules for the grilling agent

Canvas first. Before grilling any topic that has a screen, the agent opens the matching canvas screens listed in `docs/canvas/INDEX.md` and reads them directly. It extracts every region, control, field, state, label, and responsive layout it can see, and records them under "Canvas details" in the decision log. It asks the user only about what the canvas does not show or where the canvas and these documents disagree. The user does not need to describe screens that are on the canvas.

The agent then grills every topic until nothing is left unclear. For each topic it asks about these angles, one question at a time, and records each answer.

1. Who uses it and why: creator, visitor, subscriber, admin, or us
2. The happy path, step by step
3. Every state: empty, loading, error, partial, offline, suspended, locked
4. Limits and sizes, and what happens at the limit
5. Edge cases and abuse: spam, bots, duplicates, malicious input
6. Permissions: who can see or change what
7. Data: what is stored, where, for how long, and how it is deleted
8. Privacy and consent
9. Messages and emails sent, with the wording and language
10. Analytics events and reports
11. Accessibility and localization
12. Performance and cost
13. Failure and recovery: retries, alerts, support
14. Time zones, currencies, languages, and countries
15. Dependencies on other specs and providers
16. What is explicitly not in phase one
17. How it is tested and how we know it is done

When an answer exposes a new topic, the agent adds it to the list and grills it. The "Probes" lists under each spec are small details the documents do not state. They are a starting point, not a full list, and the agent keeps asking beyond them.

## 2. Summary

| # | Spec | Milestone | Requirement IDs |
|---|---|---|---|
| 1 | Monorepo and quality scaffold | M0 | None (from `architecture.md`) |
| 2 | Core packages | M0 | PLT-03 |
| 3 | Database, API, and platform scaffold | M0 | PLT-02 |
| 4 | Auth and accounts | M0 | ACC-01 to ACC-06 |
| 5 | UI/UX scaffold | M0 | LOC-01 to LOC-04, PLT-01 |
| 6 | Page builder and blocks | M1 | PGE-02, PGE-03, PGE-04, PGE-09, PGE-10, CUS-09 |
| 7 | Public pages and links | M1 | PGE-01, PGE-05, PGE-07, PGE-08, PGE-12 to PGE-16 |
| 8 | Customization and publishing | M2 | CUS-01 to CUS-08, CUS-10 to CUS-12 |
| 9 | Messaging and email infrastructure | M3 | MSG-01 to MSG-05, NWS-07, NWS-08 |
| 10 | Newsletter | M3, M4 | NWS-01 to NWS-06, NWS-09 to NWS-15, ADM-05 |
| 11 | Quizzes | M5 | QZ-01 to QZ-09 |
| 12 | Booking | M6 | BKG-01 to BKG-12 |
| 13 | Billing | M0 (first slice), M7 | BIL-01 to BIL-09, BIL-11 |
| 14 | Analytics and reporting | M1 to M8 | ANL-01 to ANL-06 |
| 15 | Trust, admin, and compliance | M8 | ADM-01 to ADM-04, BIL-10 |
| 16 | Marketing site and launch readiness | M8 | None (from exit criteria) |
| 17 | Cross-cutting rules and phase one boundary | M0 to M8 | None (from sections 2.2, 7, 10, 14, 15) |

## 3. The specs

### Spec 1. Monorepo and quality scaffold

Milestone: M0. Depends on: nothing.

Topics to grill

- pnpm workspace, install safety settings, Turborepo task pipeline
- Repository layout from `architecture.md`: `apps/marketing`, `apps/web`, `apps/api`, and the `packages/*` folders
- The committed `packages/example` template for a new package, with `exports` maps and the `lib/` and `tests/` layout
- Strict TypeScript 7 base config
- Linting and formatting: type-aware oxlint with `oxlint-tsgolint`, Prettier
- Boundary and hygiene checks: dependency-cruiser, knip, ast-grep rules, jscpd, syncpack, the hardcoded URL scanner
- Git hooks: Husky, lint-staged, commitlint, gitleaks
- Dependency and secret scanning in CI: OSV-Scanner, Dependabot
- CI workflow and the single `pnpm verify` gate, with all quality checks from M0
- Test tooling setup: Vitest, Playwright, fast-check, Stryker, and tests for the guardrails themselves
- A check that fails the build on stubs, mocks, placeholder data, or hard-coded values in production code (exit criterion 10, configurability requirement)
- `AGENTS.md` for AI coding agents, plus `README.md`, `AGENTS.md`, and `GLOSSARY.md` in every app and package

- Architecture decision records in `docs/adr/`, one file per decision
- Lint limits: functions under 60 lines and complexity under 15, Conventional Commits
- Dependency peer check (`pnpm peers check`) kept clean, and the full 12-step `pnpm verify` order from `architecture.md` section 15
- Weekly mutation audit workflow with gates: `packages/auth` at 100 percent, `packages/security` at 90 percent
- Test rules: no network mocks, real Postgres and provider test modes, 200 cases per property test, Playwright against the production build, CI cancelling superseded runs
- Prettier settings (parked, non-blocking)

Done when (proposed, grill this too). `pnpm verify` passes on an empty repo and fails on a deliberate boundary, lint, or hard-coded value violation.

Probes (small things the documents do not state)

- Which Node.js and pnpm versions are pinned, and where?
- Branching and merge rules: pull requests only, who approves, are direct pushes to main blocked?
- How long may `pnpm verify` take, and what are the CI minute limits on your plan?
- What happens when a check is flaky or a Dependabot update breaks the build?
- Who can override the quality gate, and how is that recorded?
- Local setup: how long from clone to a running app, and where is the setup guide?
- What is the rule for adding a new dependency: star count, license check, who approves?
- Which licenses are allowed, given ClamAV is GPL and Inngest's server is source-available?
- How are the per-package docs kept from going stale?

Open questions and conflicts (grill these first)

- S1-1. What Prettier settings do you want? `architecture.md` parks this as non-blocking.
- S1-2. Do all 12 `pnpm verify` checks block CI from the first commit, or do some start as warnings?

### Spec 2. Core packages

Milestone: M0. Depends on: spec 1.

Topics to grill

- `@saas/config` with `site.ts`, `plans.ts`, `routes.ts`, and `limits.ts`. Product name, plan, routes, limits, reserved slugs, defaults, reminder times, and the double opt-in default all live here.
- The plan limit dimensions from section 6 of `phase-one.md`, defined as config fields from day one: subscribers, emails per month, quizzes, event types, custom CSS and embeds, uploaded fonts, version history length, and team seats (later)
- Typed environment validation with `@t3-oss/env-core`
- Secrets handling with Infisical, with a rule that no secret is hard-coded
- `@saas/errors`: `AppError`, the shared error vocabulary, `assertFound`, `safeTry`, `safeFetch`, and the mapping from Postgres error codes to HTTP errors
- `@saas/security`: native crypto utilities, HMAC with constant-time comparison, secure random helpers, and the SSRF-safe `fetchUserUrl` (HTTPS only, DNS resolution check on every redirect, at most 3 redirects, size cap, timeout)
- The sliding-window rate limit hook on Upstash Redis and bot protection (PLT-03). Each later spec applies it to its own forms: sign-up, signup forms, booking, quiz, and contact form.
- Simple role checks

- `safeFetch` as a `ky` instance with an 8-second timeout and retries only on `GET`, and `sanitizeDatabaseError` so database messages never reach a client
- A test that every configured route has a file on disk, and named constants with source comments for protocol facts
- Encryption of Google tokens and other sensitive fields before storage

Done when (proposed, grill this too). Another package can import config, errors, and security through their `exports` maps, and the ast-grep rules reject hard-coded values and hand-written crypto.

Probes (small things the documents do not state)

- Who can change config values, and how does a change reach production?
- What happens at startup when a config value or environment value is invalid: crash or fallback?
- Secrets: who has access, how are they rotated, and what is the leak response?
- How are secrets handled in local development and in preview environments?
- Which error codes exist, what does the user see, and are error messages translated?
- Rate limit responses: status code, message, retry header, per user or per IP, and what about shared IPs such as mobile carriers and in-app browsers?
- Which bot protection method is used (captcha, honeypot, proof of work), from which provider, and at what cost?
- SSRF rules: IPv6, DNS rebinding, redirects into private networks, and any allowlist exceptions?
- What is logged when the safe fetcher blocks something, and who sees it?
- Which roles exist (creator, admin, support) and what can each do?

Open questions and conflicts (grill these first)

- S2-1. What are the real numbers for the plan limits: subscribers, emails per month, quizzes, event types, version history length? (Related to Q4.)
- S2-2. What are the rate limit values per route (sign-up, signup forms, booking, quiz, contact form)?
- S2-3. What is the list of reserved slugs?

### Spec 3. Database, API, and platform scaffold

Milestone: M0. Depends on: specs 1 and 2.

Topics to grill

- `@saas/db`: Neon Postgres 18, `pg` pool, Drizzle schemas, drizzle-kit migrations, `uuidv7()` defaults, `nanoid` for public ids, database-level invariants
- Local development database with Docker Compose and the official Postgres 18 image, plus the development data rules in `architecture.md`
- `@saas/api-contract`: oRPC contracts with Zod and OpenAPI output
- `apps/api`: Fastify on Node.js, `fastify-raw-body`, the shared webhook pattern (verify, store by event ID, process once), request logging
- Background jobs (PLT-02): Inngest mounted on Fastify, retries, failure alerts, restart safety
- Observability: pino logging, Sentry, PostHog for our own product analytics, flags, and upgrade-rate measurement during the beta
- Deployment: `render.yaml`, Cloudflare Workers config for both frontends, DNS on Cloudflare, the verified edge cache rule
- Free plan risk controls: nothing polls the database, a cron Worker pings a no-query health route every 13 minutes so Render does not sleep, an always-on instance before beta, a watch on Neon compute hours with pay-as-you-go as the exit, and a watch on the Cloudflare daily request cap
- Availability monitoring for the 99.9% target on public pages and booking
- Outbound webhooks for creators, if approved (extra 13)
- Tables: webhook_events, settings, job state

- A test that fails on any unscoped, owner-less query, with every query scoped by `userId`
- Postgres 18 with `uuidv7()` defaults and the `$defaultFn(() => uuidv7())` fallback if Neon is on 16 or 17, connection pool settings, one retry for `57P01` and `ECONNRESET`, append-only `webhook_event`
- Drizzle config plus the `generate` and `migrate` scripts, which `architecture.md` says are still to be written
- Fastify routes for oRPC, Better Auth, the Dodo and Brevo webhooks, and Inngest at `/api/inngest`
- Provider quota and cost watch: Upstash commands, Inngest runs and steps, Brevo and SES limits, Dodo fees

Done when (proposed, grill this too). A deployed API answers a health route, runs a migration, runs a job through Inngest, and sends an error to Sentry.

Blocked by. Q10, for the real domain. The Neon project must be created on Postgres 18 and DNS moved to Cloudflare nameservers. Whether Inngest runs in its cloud or self-hosted is also undecided.

Probes (small things the documents do not state)

- Backups: Neon restore window, who tests a restore, and how often?
- Migrations: how to roll back a bad one, the zero-downtime rule, and who runs them in production?
- How many environments exist (local, preview, staging, production), and does each preview get its own database branch?
- How is production data kept out of development and preview?
- What does the health route check, what do uptime alerts do, and who is paged?
- Incident process: who is on call, and how are creators told about downtime? Is there a status page?
- Logging: retention, personal data in logs, and who can read production logs?
- API error format, versioning, and what counts as a breaking change for the two frontends.
- CORS and CSRF rules between the apps and subdomains.
- Dead jobs: manual retry, alert channel, and who looks at failures?
- Monthly cost ceiling, and which usage triggers moving off each free plan?
- Are all timestamps stored in UTC, and how are creator time zones handled?
- Soft delete or hard delete for each kind of data?

Open questions and conflicts (grill these first)

- S3-1. What is the domain? (Q10)
- S3-2. Does Inngest run in its cloud or self-hosted?
- S3-3. Do you accept the proposed 99.9% availability target and the proposed 2.5 second LCP target, or do you want different numbers?
- S3-4. When does the Render instance move from the free sleeping plan to always-on? The docs say before beta.
- S3-5. Are outbound webhooks for creators (extra 13) in phase one?

### Spec 4. Auth and accounts

Milestone: M0. Depends on: specs 2 and 3.

Topics to grill

- Better Auth with its Drizzle adapter: email and password, Google OAuth, sessions, cross-subdomain cookies, and the preview-host gate (ACC-01)
- Page slug rules: uniqueness, live availability check, reserved words from config, validation (ACC-02)
- Guided onboarding with visible progress and resume, built on XState: slug, theme, first links, publish (ACC-03)
- Two-factor authentication with an authenticator app and recovery codes shown once (ACC-04)
- Data export and account deletion for creators and subscribers, with export finishing within the configured time (ACC-05)
- Linktree import by URL (ACC-06). It needs the block schema from spec 6 and the safe fetcher from spec 2.
- Dashboard never indexed
- Team members with roles, if approved (extra 15)
- Tables: user, session, account
- Events: account_created, onboarding_step_completed

- Preview environments using Better Auth's `bearer()` plugin, scoped to previews and unreachable in production, with `generateId: false` so Postgres creates ids
- Better Auth's rate limiter stored in the same Upstash instance as the route limiter

Done when (proposed, grill this too). A creator signs up, signs in, claims a slug, and resumes onboarding after leaving.

Blocked by. Q10 for the domain, which affects cookies. Q12 for whether a creator can build before paying.

Probes (small things the documents do not state)

- Is email verification required at sign-up, and before what: publishing, sending, anything?
- Password rules, reset flow, reset link expiry, and a breached-password check?
- Changing email or password, adding or removing Google sign-in, and linking accounts that share an email.
- Session length, remember me, sign out everywhere, and a device list?
- Sign-in lockout, and alerts for suspicious logins?
- Can a slug change? If so, do old slugs redirect, is there a cooldown, and what about squatting, impersonation, trademarks, and offensive slugs?
- Is a slug reusable after the account is deleted, and when?
- Account deletion: grace period, what happens to subscribers' data, an active subscription, the published page, and short links (404 or redirect)?
- Data export: format, delivery (emailed link and expiry), size limits, and how identity is checked.
- What are the five onboarding steps, and what if the creator skips steps, abandons, or signed up with Google and has no password?
- Two-factor: recovery when the device and codes are lost, admin reset policy, and is it mandatory for admins?
- Minimum age, terms acceptance, and country restrictions at sign-up.
- Welcome email and sign-up notifications to us.
- Linktree import: private pages, unsupported items, partial import, rate limits, and image copyright.

Open questions and conflicts (grill these first)

- S4-1. Can a creator build and preview a page before paying, with payment required only to publish? (Q12)
- S4-2. Exit criterion 1 says a creator reaches a published page in one sitting, but BIL-01 needs a subscription to publish. Does "one sitting" include paying?
- S4-3. Is two-factor (ACC-04) needed at launch or can it slip, since it is Should?
- S4-4. Are team members with roles (extra 15) in phase one?
- S4-5. Does the launch-country decision (Q5) change who can sign up?

### Spec 5. UI/UX scaffold

Milestone: M0. Depends on: spec 1.

Topics to grill

- `@saas/ui`: shadcn/ui on Radix, Phosphor Icons, Tailwind CSS v4, exported as source with no build step
- Design tokens, spacing, type scale, light and dark values, and the reduced-motion rule
- Dashboard shell in `apps/web`: Vite, React, React Router data router, TanStack Query, navigation layout, empty and error states, installable web app (PLT-01)
- Marketing and profile app shell in `apps/marketing`: Astro layouts, shared styling, the zero-JavaScript default
- Localization (LOC-01 to LOC-04): message files, product name from `site.ts`, `Intl` for numbers, dates, and plurals, adding a language through configuration only, default language plus a second such as Hindi if translations are ready, fallback for missing keys
- Accessibility baseline: WCAG 2.2 AA for our own screens, focus handling, form patterns
- Browser compatibility baseline: latest two versions of major browsers plus the Instagram, TikTok, and YouTube in-app browsers
- Multi-language pages and right-to-left layouts, if approved (extra 18)

- React Compiler on `apps/web` only, Tailwind `@theme` in CSS, XState installed only when the first machine exists
- `Intl.DisplayNames` for country names and `date-fns` for relative dates

Done when (proposed, grill this too). A sample page in each app renders from shared components, in two color modes, with text from message files.

Blocked by. Q11, because `design.md` was removed and theme presets, scenes, and paper-style surfaces are undefined. Q14, because the stack has no translation library. Q6, for the shipped languages.

Probes (small things the documents do not state)

- Brand tokens: colors, type scale, radius, and is dark mode the default?
- Breakpoints and the smallest supported screen width. Is tablet supported?
- Dashboard navigation: which sections, which home screen, and the mobile navigation pattern?
- Patterns for empty, loading, error, and offline states.
- Toasts, confirmations for destructive actions, and undo.
- Logo, favicon, and app icon for the installable web app.
- What does the installable app do offline, and does it use push notifications?
- Language switcher: where it sits, how the choice is remembered, and the URL structure per language.
- Is right-to-left support needed in phase one?
- Which currencies are displayed, and in which format?
- Keyboard shortcuts and screen reader testing tools.
- Cookie or consent banner for analytics.
- Bundle size budget for the dashboard.
- Is there a component catalog such as Storybook?

Open questions and conflicts (grill these first)

- S5-1. How do we define scenes, theme presets, and paper-style surfaces, now that `design.md` was removed? Or do we drop them? (Q11)
- S5-2. How is translated text handled, since the stack has no translation library? (Q14)
- S5-3. Which languages ship in phase one? (Q6) `prd.md` proposes Hindi as a second language for launch, and `phase-one.md` says add it if translation is ready.
- S5-4. What are the product name and brand basics for the shell? (Q10)
- S5-5. Are multi-language pages and right-to-left layouts (extra 18) in phase one?

### Spec 6. Page builder and blocks

Milestone: M1. Depends on: specs 3, 4, and 5.

Topics to grill

- The versioned page JSON schema and block schema, validated by Zod
- Page editor in the dashboard with dnd-kit: add, reorder, hide, pin, and schedule blocks, with scheduled blocks following the visitor's time zone (PGE-03)
- Live preview in phone and desktop frames, with undo and redo for every edit in a session (CUS-09)
- Block types (PGE-02): link, social icons, text, image, divider, video embed, music embed, and the contact form (PGE-09). The newsletter signup, quiz, and booking blocks are placed in the editor here and built in specs 10, 11, and 12.
- Link and thumbnail options: title, icon, highlight (PGE-04)
- Any number of pages per user, each with its own slug and settings (PGE-10)
- Asset uploads to R2, image resizing with `sharp`, scan status, and ClamAV malware scanning
- Extras, if approved: starter templates, FAQ, gallery, link group blocks, click-to-chat and call, save-contact, testimonials, latest-content blocks, waitlist pages, form builder (extras 1, 2, 3, 4, 9, 16, 17)
- Tables: page, assets
- Events: page_published

Done when (proposed, grill this too). A creator builds a page with every core block and the editor saves it as valid versioned JSON.

Blocked by. Page fields, link fields, and theming wait for the PRD (open decision 3 in `techstack.md`).

Probes (small things the documents do not state)

- Maximums: blocks per page, links, page JSON size, image size and dimensions, and allowed file types.
- Autosave behavior, undo depth, and what happens when two tabs edit the same page.
- URL rules for links: http and https only, or also mailto and tel?
- Allowed embed providers, and how embeds are sanitized.
- Contact form: which email receives it, spam filter, rate limit, stored or only emailed, message size, reply-to, and can the creator block a sender?
- Scheduled blocks: whose time zone, what shows before and after the schedule, and overlaps with scheduled publishing.
- Pinned blocks: how many, and how they interact with ordering.
- Page schema versioning: how old pages upgrade and who tests it.
- Duplicate page, delete page (soft delete, slug release), and the page limit.
- Uploads: storage quota per creator, orphan cleanup, malware scan failure handling, EXIF removal, and whether GIF, WebP, AVIF, and SVG are allowed.
- Is alt text required for images?
- Thumbnail cropping and aspect ratios.
- What the editor shows while the malware scan is pending.
- A keyboard-accessible alternative to drag and drop.

Open questions and conflicts (grill these first)

- S6-1. What are the page fields, link fields, and theming options? `techstack.md` says these wait for the PRD.
- S6-2. Should the newsletter, quiz, and booking blocks ship with the editor as empty slots, or only when their services are built?
- S6-3. How should the contact form check for spam (PGE-09)?
- S6-5. The editor's "Add a block" grid shows Link, Header, Newsletter, Meeting, Video, Social icons, Divider, and Text. Where do Image, Music, Contact form, and Quiz go?
- S6-6. Is the profile (avatar, name, bio) per page or per account?
- S6-7. The top bar says "All changes published" next to "Publish changes". Does the status show unpublished changes, and is there a draft state?
- S6-8. What does the Preview button do (new tab, a device frame)?
- S6-4. Which block extras are in phase one: starter templates, FAQ, gallery, link groups, click-to-chat, save-contact, testimonials, waitlist pages, latest-content, form builder (extras 1, 2, 3, 4, 9, 16, 17)?

### Spec 7. Public pages and links

Milestone: M1. Depends on: specs 3 and 6.

Topics to grill

- Public page rendering in Astro with `prerender = false`, edge caching until publish, cache purge on publish, no JavaScript unless a block needs it (PGE-01)
- Short links such as `/l/k9X2mQ8z`: unique URL-safe codes, redirect through the API on every click, never cached (PGE-13)
- Click recording from the first click (PGE-12)
- Link previews: title and image fetched through the hardened fetcher with `cheerio` (PGE-14)
- Link safety with Google Safe Browsing and open blocklists, a blocked link telling the creator why, and the visitor report button sending reports to the admin queue (PGE-07)
- QR codes for pages and links with `node-qrcode`, downloadable (PGE-05)
- SEO settings and no-index option, applied to the page and its preview cards (PGE-08)
- Share images made at publish time with Satori and resvg, stored, cached, and regenerated on republish (PGE-15)
- Sitemap listing marketing pages, blog posts, and creator pages, updated on publish (PGE-16)
- Page speed budget (LCP within 2.5 seconds for 75% of visits on a mid-range Android phone) and the long cache TTL with purge on publish
- Rendering works in the Instagram, TikTok, and YouTube in-app browsers
- Extras, if approved: tracked campaign links, password and age-gated links, pixels, source-aware variants (extras 5, 11, 14, 20)
- Tables: short_link, click_count
- Events: page_viewed, link_clicked, block_viewed

- Deploy-versioned cache key (`/{slug}?v=<deployId>`), purge by URL through the Cloudflare API called from Fastify, and a real-deploy check that the Cache Rule actually caches Worker responses
- Share images rendered on Render at publish and written to R2 as `og/{slug}.png`
- Sitemap as a build-time index from `@astrojs/sitemap` plus a `/sitemap-creators.xml` Worker route, edge-cached and purged on publish
- Crawlability and share-preview checks on every public page, and no `.astro` source reachable over HTTP

Done when (proposed, grill this too). A published page meets the speed budget and a click on a link redirects and is recorded.

Blocked by. Q13, the page view counting method.

Probes (small things the documents do not state)

- URL rules: trailing slashes, case, www or not, reserved paths, 404 and 410 pages, and what a suspended page returns.
- Cache: how long, what purges it (publish, unpublish, suspend), and how fast is "at once"?
- What visitors see when a creator's subscription lapses and the page is unpublished.
- Short links: code length, collision handling, editing a link after sharing, deleted link behavior, and a safety interstitial.
- Click counting: unique or total, bot filtering rules, and in-app browsers.
- Visitor privacy: is IP stored or hashed, and is consent needed for click tracking?
- Safe Browsing: how often links are rechecked, what happens to existing links when a target turns unsafe, false positives and appeals, and creator notification.
- Link previews: when fetched, refresh, failure fallback, timeouts, robots.txt, and user agent.
- QR codes: SVG or PNG, size, error correction, logo, and colors. Do they point to the short link?
- SEO: canonical URLs, structured data, sitemap size limits, robots rules, and should new pages be noindex by default?
- Share image: fonts and scripts such as Devanagari, fallback when the avatar is missing, size, and regeneration limits.
- Which blocks need JavaScript, and what is the Content Security Policy?
- How the speed budget is measured: real-user monitoring or lab tests, with which tool.
- Adult content labels and age gates on public pages.
- Cookie or consent banner on public pages.
- Hotlinking of images and abuse of preview endpoints.

Open questions and conflicts (grill these first)

- S7-1. How do we count page views with long-lived cached pages and no client script? (Q13)
- S7-2. The `block_viewed` and `page_viewed` events need something on the page or at the edge. Are we allowed to add a small script, or do those events wait?
- S7-3. Custom domains (PGE-11) need a separate design. Confirm they are out of phase one.
- S7-4. Which of these are in phase one: tracked campaign links, password and age-gated links, pixels, source-aware variants (extras 5, 11, 14, 20)?

### Spec 8. Customization and publishing

Milestone: M2. Depends on: specs 6 and 7.

Topics to grill

- Theme presets with editable values, live edits (CUS-01)
- Scenes, colors, gradients, image backgrounds, light and dark, time-based or locked scenes (CUS-02)
- Font library and uploaded fonts with file checks (CUS-03)
- Layouts: list, grid, carousel, cards, full-width banner, adapting to phone and desktop (CUS-04)
- Block-level styling with reduced-motion support (CUS-05)
- Sectioned long pages that act as small websites (CUS-06)
- Scoped custom CSS (CUS-07) and sandboxed custom embeds (CUS-08)
- Drafts, Publish, scheduled publishing, version history, and one-click restore, with unsaved edits surviving a reload (CUS-10)
- Contrast warnings under 4.5 to 1 (CUS-11)
- Flat-look option that removes paper, tape, and hard-shadow styling (CUS-12)
- Plan gating for uploaded fonts, custom CSS, embeds, and history length
- Media kit template, if approved (extra 8)
- Tables: themes, fonts, style settings, page_version

- The three-tier draft design: browser `localStorage` on every keystroke, Upstash sync every 10 minutes, Postgres on Publish only. Publish sends the full state, the newer draft wins on open, and if both changed the local draft wins with a visible warning.

Done when (proposed, grill this too). A creator restyles a page fully, publishes, and restores an older version exactly.

Blocked by. Q11, for what themes and scenes are.

Probes (small things the documents do not state)

- Theme presets: how many, who designs them, and can creators save and share their own?
- Scene assets: size, who makes them, and image and font licensing.
- Font library: which fonts, licenses, Indic and other scripts, loading strategy, and accepted upload formats with license warnings.
- Custom CSS: sandbox method, banned features (`url()`, `@import`), length limit, admin review, and can it hide the report button, the unsubscribe link, or legal footer?
- Custom embeds: iframe sandbox attributes, allowed domains, tracking and ads, and what happens when an embed breaks.
- Contrast warnings: do they block publishing or only warn, and what about text over images?
- Reduced motion defaults and flashing content limits.
- Versions: how many are kept, how often snapshots are taken, what restore does to short links and analytics, and is there a diff view?
- Scheduled publishing: time zone, what happens if the job is missed, and notification.
- What blocks publishing: an empty page, an unsafe link, missing alt text?
- Layouts on very small phones, and performance of long pages.
- Sections: navigation anchors and SEO effect.
- Is the flat look the default or an option?

Open questions and conflicts (grill these first)

- S8-1. What do themes and scenes look like? (Q11, same as S5-1)
- S8-2. Uploaded fonts, custom CSS, embeds, and version history are plan entitlements. With one paid plan they are always on in phase one. Do we keep the entitlement check now, so a later free plan can switch them off?
- S8-3. How many versions are kept in history?
- S8-4. Is a media kit template (extra 8) in phase one?
- S8-5. What exactly is in each design tab (Themes, Colours, Fonts, Backdrop, Buttons, Layout, Effects, Advanced)? What is in Advanced?

### Spec 9. Messaging and email infrastructure

Milestone: M3. Depends on: specs 3 and 4.

Topics to grill

- The Messaging service as the only outbound email path, applying consent, suppression, limits, and quiet hours for automated sends (MSG-01)
- Transactional email from message catalogs: sign-in, confirmations, booking messages, billing notices (MSG-02)
- Brevo client and React Email templates, with Amazon SES added at scale
- SPF, DKIM, and DMARC on the sender domain (MSG-03)
- Delivery, bounce, and complaint events, processed once and in order, feeding the message record and suppression list (MSG-04, NWS-08)
- One-click unsubscribe in every message and in the headers, taking effect at once (NWS-07)
- Creator postal or contact details on marketing messages (MSG-05)
- Tables: messages, email_events, suppressions
- Events: email_delivered, email_bounced, email_complained

- Brevo webhook endpoint and one-click unsubscribe headers added by the messaging layer

Done when (proposed, grill this too). A test message passes SPF, DKIM, and DMARC, a bounce suppresses the address, and an unsubscribe takes effect at once.

Blocked by. Q2, Q3, and the email provider approval.

Probes (small things the documents do not state)

- Sender identity: from name and address format, reply-to, and the creator's name in the from line?
- If custom domains come later, the DNS setup and verification flow.
- Domain and IP warm-up, and shared or dedicated IP.
- Provider daily limits: what happens at the cap, queue or reject?
- Quiet hours: which hours, in whose time zone, and which messages count as automated?
- Retry policy, maximum retry time, and dead letters.
- Suppression: per creator or global, can a creator remove one, resubscribe after an unsubscribe or bounce, and hard versus soft bounce thresholds.
- Complaint feedback loop setup for each provider.
- Templates: languages, preview, plain-text version, dark mode, size limits, image hosting, and link tracking domain.
- The full list of transactional emails, with copy and languages, and who writes them.
- Footer wording, unsubscribe wording, and where the physical address comes from.
- What if the email provider has an outage: fallback to the other provider?
- Email testing: seed inboxes, spam score checks, and client rendering.
- Webhook handling: signature checks, replay window, ordering, and idempotency.
- Retention of message records and email events.

Open questions and conflicts (grill these first)

- S9-1. When do we add Amazon SES beside Brevo? (Q2)
- S9-2. Do creators send from our domain with their name, or from their own domain from day one? (Q3)
- S9-3. What is the status of the email provider production approval?
- S9-4. Who supplies the postal or contact details on marketing email (MSG-05), and which countries' rules apply? (Q5)

### Spec 10. Newsletter

Milestone: M3 and M4. Depends on: specs 6 and 9.

Topics to grill

- Signup block and standalone signup page with an optional name and consent wording stored at signup (NWS-01)
- Double opt-in by default, switchable off where the law allows, default set in config (NWS-02)
- Subscriber list with statuses pending, active, unsubscribed, bounced, complained, plus tags, source, and signup date (NWS-03)
- Welcome email, editable by the creator, sent once per subscriber (NWS-04)
- Issue editor with Tiptap, live preview in the creator's theme, and test send (NWS-05)
- Broadcasts to everyone, a tag, or a segment, immediate or scheduled in the creator's time zone, surviving restarts (NWS-06)
- Per-issue statistics, with optional open tracking off by default (NWS-09)
- Segments by tag, source, signup date, and quiz outcome (NWS-10)
- CSV import with consent confirmation, rejecting invalid and suppressed addresses, and CSV export (NWS-11)
- Lead magnets with malware-scanned files and expiring download links (NWS-12)
- New-account sending limits and automatic pausing on bounce or complaint rates, with the creator told why and able to appeal (NWS-15)
- Failed sends and plain-language bounce reasons in the dashboard (ADM-05)
- Stretch: public issue archive (NWS-13), custom sending domain (NWS-14)
- Extras, if approved: email automation sequences, newsletter recommendations, testimonial requests, subject-line tests (extras 4, 7, 12, 21)
- Tables: subscribers, subscriber_tags, consents, signup_forms, issues, issue_sends
- Events: signup_started, subscriber_pending, subscriber_confirmed, welcome_sent, issue_sent, email_clicked, unsubscribed

- A single subscriber profile view showing tags, source, consent records, quiz outcome, and bookings (BKG-11 says the creator sees the booking on the subscriber's profile, so this view is needed)

Done when (proposed, grill this too). A visitor subscribes, confirms, and unsubscribes, and a creator sends an issue to a segment and reads the results.

Blocked by. Q3 for sending domains.

Probes (small things the documents do not state)

- Signup form: fields beyond email, spam protection, duplicate sign-ups, an already-subscribed message that does not leak who is subscribed, disposable email blocking, and typo suggestions?
- Confirmation: link expiry, resend limits, cleanup of never-confirmed addresses, and the copy and language of the confirmation email.
- Consent wording: the default text, can creators edit it, version history, and what proof is kept (IP, time, page URL).
- Subscriber status transitions: which are allowed, resubscribing, and who can change a status manually.
- Tags: limits, naming, bulk apply, and automatic tags from quizzes and bookings.
- Segments: AND and OR rules, live or snapshot, size preview, and a maximum count.
- Broadcasts: when recipients are fixed, cancelling or editing after scheduling, send speed, partial failure, no duplicates, test send limits, preview text, and from-name changes.
- Editor: allowed content, image hosting, forced unsubscribe link, accessibility checks, templates, autosave, and plain-text generation.
- Open tracking is unreliable with Apple Mail Privacy Protection. Is click tracking on by default, and is consent needed?
- Statistics definitions: open, click, unique, delivery lag, and bounce attribution.
- CSV import: size limit, columns, duplicates, how consent proof is captured, invalid row reports, suppression list handling, and abuse through purchased lists. Is there an approval before the first send?
- CSV export: does it include consent proof, and how is it delivered?
- Lead magnet: file types, size, link expiry, download limit, replacing the file, and a failed malware scan.
- Sending limits for new accounts: numbers, how limits rise, what creators see, and the appeal process and response time.
- Pause notification content to the creator.
- Unsubscribe flow: one click or a confirm page, feedback reasons, resubscribe, and per creator or global for a person subscribed to many creators.
- Deleting a subscriber on request, including across creators.
- What happens at the plan's subscriber limit: block sign-ups or soft limit?
- Public issue archive moderation, if it ships.
- Which bounce reasons map to which plain-language messages.

Open questions and conflicts (grill these first)

- S10-1. Is a custom sending domain (NWS-14) in phase one? (Q3)
- S10-2. What are the sending limits for new accounts and the bounce and complaint thresholds for automatic pausing?
- S10-3. Is double opt-in on by default everywhere, or only in some countries? (Q5)
- S10-4. Is the public issue archive (NWS-13) in phase one?
- S10-5. Which newsletter extras are in phase one: automation sequences, newsletter recommendations, testimonial requests, subject-line tests (extras 4, 7, 12, 21)?
- S10-6. Is the single subscriber profile view in scope, since BKG-11 needs it?
- S10-7. Can a creator have more than one newsletter, or exactly one in phase one?
- S10-8. What does the editor's primary button do in each state (not scheduled, scheduled, sending, sent, checks failing)?
- S10-9. What are the exact fields and options of each of the 12 block types (Heading, Text, Image, Button, Divider, Spacer, Quote, List, Image + text, Social, Video, Signature)?
- S10-10. What are the font size steps for A- and A+, and which toolbar controls apply to which block?
- S10-11. Which personalization tokens exist (first name, name, email, tags, custom fields), and what are the fallback rules?
- S10-12. What do the Layouts tab and the Design tab contain? The screenshot shows only their icons.
- S10-13. What is the final list of pre-send checks, and which block sending?
- S10-14. Is there issue version history, or only undo and autosave?

### Spec 11. Quizzes

Milestone: M5. Depends on: specs 6 and 10.

Topics to grill

- Quiz builder with questions, answers, outcomes, and point scoring, with the highest-scoring outcome as the result (QZ-01)
- Outcome result pages with title, description, image, and a call to action to a URL, the newsletter, or a booking event (QZ-02)
- Optional email gate with consent wording (QZ-03)
- Answer tags and outcome tags applied to the subscriber (QZ-04)
- Quiz as a page block and as a standalone page, from one definition (QZ-05)
- Remembered results and retake (QZ-06)
- Versioning that keeps old responses intact (QZ-07)
- Quiz analytics: starts, completions, drop-off by question, answers, outcomes, conversions to signup or booking (QZ-08)
- Stretch: image answers and branching (QZ-09)
- Quiz result share cards, if approved (extra 6)
- Tables: quizzes, quiz_versions, quiz_responses
- Events: quiz_started, question_answered, quiz_completed, email_gate_passed, result_viewed, result_cta_clicked

Done when (proposed, grill this too). A quiz turns a visitor into a tagged, confirmed subscriber.

Blocked by. Q9, the default for the email gate.

Probes (small things the documents do not state)

- Limits: questions, answers per question, outcomes, text lengths, and images.
- Scoring: ties, answer weights, multiple outcomes, hidden scores, and zero scores.
- Email gate: before or after the result, skippable, re-asking known subscribers, and what is shown before double opt-in confirmation.
- Remembered results: storage (cookie or local storage), privacy, expiry, shared devices, and retake limits.
- Editing a live quiz: publishing a new version, quizzes in progress, and analytics across versions.
- Shareable result URLs and per-outcome share images, and spoilers.
- Analytics: counting abandoned sessions and bots.
- Question types: single choice only? Are questions required?
- Standalone page address and slug rules, SEO, and embedding on external sites.
- Accessibility: keyboard use, screen readers, and progress indication.
- Quiz content in more than one language.
- Spam submissions and per-IP rate limits.
- CTA fallback when booking is disabled or the newsletter is off.
- Deleting a quiz: what happens to responses, tags, and blocks that use it.

Open questions and conflicts (grill these first)

- S11-1. Is the quiz email gate on or off by default? (Q9)
- S11-2. Are image answers and branching (QZ-09) in phase one?
- S11-3. Are quiz result share cards (extra 6) in phase one?
- S11-4. `prd.md` says each quiz answer maps to an offer, while `phase-one.md` says answers award points to outcomes. Which model does phase one use?

### Spec 12. Booking

Milestone: M6. Depends on: specs 6, 9, and 10.

Topics to grill

- Weekly availability and date overrides in the creator's time zone, with visitor time zone display (BKG-01)
- Event types with name, duration, description, location, buffers, minimum notice, booking window, and daily limit (BKG-02)
- Google Calendar free and busy checks, event creation, and Meet links, with encrypted tokens (BKG-03)
- Booking without a connected calendar, with an email to the creator for each booking (BKG-04)
- Booking block and standalone booking page using the same event type, with `react-day-picker` (BKG-05)
- Intake questions (BKG-06)
- Confirmation, reminder, and cancellation emails with a calendar file, reminder times from config, reminders changing with the booking (BKG-07)
- Reschedule and cancel by signed single-use links that expire after the booking (BKG-08)
- No double bookings, proven by a concurrency test (BKG-09)
- Free sessions only, with no price field (BKG-10)
- Booking linked to the subscriber record with a tag (BKG-11)
- Property tests over time zones and daylight saving, and a time zone shown on every booking message
- No-show marking (pending question S12-1)
- Stretch: group sessions, round-robin, other calendars (BKG-12)
- Free event and webinar registration, if approved (extra 10)
- Tables: event_types, availability_rules, availability_overrides, calendar_connections, bookings, booking_answers
- Events: slot_viewed, booking_created, booking_rescheduled, booking_cancelled, reminder_sent, calendar_connected

Done when (proposed, grill this too). Simultaneous requests for one slot produce exactly one booking, with and without Google Calendar.

Blocked by. Google OAuth verification, which `phase-one.md` says to start during M5.

Probes (small things the documents do not state)

- Creator time zone changes after setup, visitor time zone detection and override, DST transitions for weekly availability, and 12 or 24 hour display.
- Slot rules: interval (15 or 30 minutes), start alignment, buffers, daily caps, minimum notice, window, and several event types sharing availability.
- Holidays, out-of-office, and manually blocked time.
- Double-booking prevention: locking method, calendar race with Google, and holding a slot while the visitor fills the form.
- Google: minimum scopes, which calendars are read and written, token refresh failure or revocation, disconnecting with existing bookings, free and busy caching, rate limits, and Meet link failure fallback.
- Invites: does Google or do we send the attendee email, so visitors do not get duplicates?
- Booking without a calendar: how the creator avoids conflicts, calendar file, and confirmation.
- Visitor fields: name, email, phone, notes, required fields, spam protection, and verifying the booker's email.
- Does a booking confirm automatically, or can the creator require approval?
- Reminder times (config values), reminders for cancelled bookings, and time zone shown.
- Reschedule and cancel: link expiry, cutoff notice, creator-initiated changes, notifying both sides, reason capture, reschedule limits, and calendar updates.
- Abuse: booking limits per email per day and a blocklist.
- What happens to future bookings when a creator's subscription lapses.
- Locations: Meet, phone, in-person address, custom link, and address privacy until booked.
- Deleting or archiving an event type with future bookings.
- Does a booking create a subscriber? Marketing consent must be separate from the booking.
- Property tests for DST, leap days, and offsets such as India +5:30 and Nepal +5:45.
- Calendar picker accessibility and mobile layout.
- Attendee data retention.

Open questions and conflicts (grill these first)

- S12-1. ANL-05 reports no-shows "if marked", but no requirement says how a creator marks one. Do we add it, or drop no-shows from the summary?
- S12-2. Google OAuth verification takes time. Do we start it before M5 as the risks table says, given calendar access is built in M6?
- S12-3. Are group sessions, round-robin, and other calendars (BKG-12) out of phase one?
- S12-4. Is free event and webinar registration (extra 10) in phase one?

### Spec 13. Billing

Milestone: slice one in M0, the rest in M7. Depends on: specs 2, 3, and 4.

Topics to grill

- One paid plan and no free plan, defined in config and mapped to a Dodo product ID from the environment (BIL-01, BIL-02)
- Entitlements from the active subscription, covering the limits and features in section 6 of `phase-one.md` (BIL-07). Build this slice first, since M0 needs it.
- A creator needs an active subscription to publish
- Dodo customer creation at sign-up through the Better Auth plugin (BIL-04)
- Dodo checkout from the dashboard, activating the account within seconds (BIL-03)
- Customer portal for plan changes, payment method, pause, and cancellation (BIL-05)
- Verified, stored, once-only webhook processing for Dodo, with access never depending on a live Dodo call (BIL-06)
- Grace period, unpublish, content kept and locked, and a restore path when a subscription ends or fails (BIL-08)
- Scheduled reconciliation against Dodo, with differences corrected and logged (BIL-09)
- Checks to complete with Dodo before building: Merchant Acceptance Policy, account holder country eligibility, UPI and Indian payment methods, invoice format for business customers, failed renewal retries and webhook events, and whether test mode matches live behavior
- Refunds on creator plans from the Dodo dashboard and the admin tool
- Stretch: discount codes for creator plans (BIL-11), creator referral credits if approved (extra 19)
- Tables: billing_customers, billing_subscriptions
- Events: checkout_started, subscription_activated, subscription_changed, subscription_cancelled, payment_failed, plan_limit_reached

Done when (proposed, grill this too). A creator subscribes, changes plan, and cancels, access follows each change, and a replayed webhook changes nothing.

Blocked by. Q7 (Dodo acceptance), Q4 (plan name and price), Q8 (grace period), Q12 (build before paying).

Probes (small things the documents do not state)

- Currency and price, tax-inclusive or not, monthly or annual, and the trial length and whether a card is needed.
- Checkout: hosted page or overlay, return URL handling, and the pending state when the webhook is delayed.
- Failed payment retries and dunning emails: who sends them, Dodo or us?
- Cancellation: immediate or end of period, refund policy and window, partial refunds, chargebacks and their effect, and pause behavior.
- Grace period: what is restricted (publishing, sending, booking), scheduled sends and bookings during lock, how long content is kept, reactivation, and data export while locked.
- Invoices and tax: GST invoice details for Indian creators, business name and tax ID fields, and receipt emails.
- Entitlements: which limits are hard and which soft, what creators see when they hit one, and usage visibility.
- Dodo webhooks: which events are handled, replay window, out-of-order events, reconciliation frequency, and how a mismatch is resolved.
- Test keys versus live keys, and how the switch is controlled.
- Customer portal: what it allows.
- Dodo's prohibited business list compared with our content policy.
- Admin view of revenue and subscriptions (for example MRR).
- A user who signed up but never paid: can they log in and build?
- Pricing page content.
- Auto-renewal disclosures and Indian recurring payment rules.

Open questions and conflicts (grill these first)

- S13-1. What are the plan name, price, and trial? (Q4)
- S13-2. Does Dodo accept our product and the account holder's country? (Q7)
- S13-3. When a subscription ends, how long is the grace period and how long is locked content kept? (Q8)
- S13-4. Which of Dodo's payment methods (UPI), invoice formats, retry rules, and test mode behavior do we need confirmed before building?
- S13-5. M0 needs entitlements before billing exists. Is it fine to build the entitlement slice of this spec in M0 and the Dodo parts in M7?
- S13-6. Are discount codes (BIL-11) or creator referral credits (extra 19) in phase one?

### Spec 14. Analytics and reporting

Milestone: M1 to M8. Depends on: specs 3 and 7.

Topics to grill

- The append-only `events` table, with creator, actor where known, source, time, and properties on every event (ANL-01)
- The full event catalog in section 4 of this file
- Funnel from click to signup, quiz completion, and booking, with page views joining once a counting method exists (ANL-02)
- Per-link click reports, bot filtering, and six-hourly buffered writes, so reports can lag by up to six hours (ANL-03)
- Source detection from tracking parameters, referrer, and in-app browser signals, separating Instagram, TikTok, YouTube, email, and QR (ANL-04)
- Newsletter and booking summaries: subscribers gained, issues sent, bookings made, and no-shows if marked (ANL-05)
- CSV export with the same fields as the screen (ANL-06)
- Page view counting once a method is chosen
- Tracked campaign links and UTM builder, link title tests, if approved (extras 5, 22)
- Tables: events

Done when (proposed, grill this too). Funnel numbers match raw events within the documented tolerance.

Blocked by. Q13.

Probes (small things the documents do not state)

- Event schema: required fields, versioning, naming, property size limits, and personal data in events.
- Event retention period, and when the table needs partitioning or rollups.
- The six-hour buffer: what if a crash loses it, and is Redis durable enough?
- Bot filtering rules: user agent lists, IP reputation, and headless browsers.
- Counting unique visitors without cookies: hashed IP and user agent with a daily salt, and the legal basis.
- Attribution window from click to signup, first or last touch, and multiple devices.
- Source detection: the list of in-app browsers, UTM precedence over referrer, parameter names, a direct bucket, and referrers stripped by Instagram.
- Reports: date ranges, time zone used, comparison periods, refresh lag shown to creators, and export size limits.
- Funnel definition: sessions or people, step order, and how drop-off is calculated.
- Charts: library, and a table alternative for accessibility.
- Separation of creator analytics from our own PostHog tracking, and what we track about creators.
- Which admin metrics do we need (activation, retention)?
- Purging events when a subscriber or account is deleted.
- Indexes and query performance targets.
- The "documented tolerance" for matching raw events.

Open questions and conflicts (grill these first)

- S14-1. How do we count page views? (Q13, same as S7-1)
- S14-2. ANL-02 says funnel numbers match raw events within "the documented tolerance". What tolerance?
- S14-3. Are tracked campaign links and link title tests (extras 5, 22) in phase one?

### Spec 15. Trust, admin, and compliance

Milestone: M8. Depends on: specs 4, 7, 10, and 13.

Topics to grill

- Admin tools to search a creator, view their pages and subscribers, suspend a page, and pause sending (ADM-01). Whether suspend is also the takedown tool is pending question S15-1
- Abuse report review queue with status, outcomes, and resolution time (ADM-02)
- Content policy on spam, phishing, adult content, and misleading claims, accepted at sign-up and recorded with a date (ADM-03)
- Plans, limits, and feature flags set in config, with per-creator overrides that are audited and live without a deploy (ADM-04, BIL-10)
- Refund action on creator plans in the admin tool (pending question S15-2)
- The audit log
- Terms, privacy policy, and content policy pages
- India data protection law and GDPR duties for subscribers abroad, including where data is stored
- Tables: abuse_reports, audit_log

Done when (proposed, grill this too). An admin suspends a page, pauses sending, resolves a report, and every action appears in the audit log.

Blocked by. Q5, if launch is limited to selected countries.

Probes (small things the documents do not state)

- Admin access: who, two-factor for admins, roles (support versus super admin), IP restrictions, and audit log immutability and retention.
- Can an admin view as a creator, and is it audited?
- Abuse reports: categories, reporter anonymity, protection against report spam, response time, creator notification and appeal, and repeat offenders.
- Legal takedown process (copyright and Indian IT rules), law enforcement requests, and escalation for child safety material.
- Suspension: what visitors see, subscribers and bookings, duration, reinstatement, notification, and billing effect.
- Pause sending: scope and who is notified.
- Content policy: the prohibited list, health and financial claims, adult content, who writes it, and re-acceptance when it changes.
- Legal documents: terms, privacy policy, cookie policy, refund policy, a data processing agreement for subscriber data (creator as controller, us as processor?), subprocessor list, and grievance officer under Indian rules.
- Data location and cross-border transfer disclosures.
- Per-creator overrides: where they are edited, expiry, and audit.
- Support: how creators reach you, response times, and tooling.
- Breach notification process and timelines.
- Automatic spam and phishing detection, and review of new accounts before their first send.
- Moderation of uploaded images.

Open questions and conflicts (grill these first)

- S15-1. Is the ADM-01 suspend action also the takedown tool the risks table mentions, or do takedowns need their own requirement?
- S15-2. Section 3.1 says refunds on creator plans come from the admin tool, but no ADM requirement covers it. Do we add one?
- S15-3. ADM-04 puts feature flags in config with per-creator overrides, while the stack also lists PostHog for flags. Which one owns flags?
- S15-4. Is launch global or in selected countries first, and where is data stored for DPDP and GDPR? (Q5)

### Spec 16. Marketing site and launch readiness

Milestone: M8. Depends on: all other specs.

Topics to grill

- Landing page and features pages in Astro
- Blog from MDX content collections
- Publishing the legal pages on the marketing site
- External security review before public launch
- Accessibility audit against WCAG 2.2 AA
- Load tests against the speed budget and the 99.9% availability target
- Cross-browser checks, including the in-app browsers
- Provider approvals: Brevo and SES production access, Google OAuth verification, Dodo account
- The ten exit criteria, checked one by one (section 8 of this file)

Done when (proposed, grill this too). All ten exit criteria are met.

Probes (small things the documents do not state)

- Landing page: positioning, headline, pricing display (depends on Q4), screenshots, a demo page, and calls to action.
- Features pages: how many, and the content of each.
- Comparison pages against competitors and the legal care they need.
- Blog: topics, who writes, categories, RSS, authors, and schedule.
- Analytics consent and cookie banner on the marketing site.
- SEO plan, structured data, and Core Web Vitals targets.
- Do we need a status page, a changelog, or a help center in phase one?
- Security review: scope, vendor, and a responsible disclosure policy (`security.txt`).
- Accessibility audit: tools and who does it.
- Load test: scenarios, tools, target concurrency, and a traffic spike from one viral creator.
- Launch plan: private beta size (20 to 50 proposed), invitations, feedback channel, success metrics, rollback plan, and go or no-go owners.
- Support readiness before launch.
- Backup verification and a disaster recovery drill.
- Email deliverability warm-up before launch.

Open questions and conflicts (grill these first)

- S16-1. Who does the external security review, and when?
- S16-2. What is the content for the landing page, features pages, and first blog posts?
- S16-3. What is the status of each provider approval (Brevo, SES, Google, Dodo)?

### Spec 17. Cross-cutting rules and phase one boundary

Milestone: M0 to M8. Depends on: spec 1, then every spec.

Topics to grill

- The scope boundary from section 2.2 of `phase-one.md`: nothing that moves money to creators. That blocks the store, paid products, paid bookings, paid newsletters, tips, memberships, order bumps, discount codes for creator products, payouts, split payments, co-created products, GST for creator sales, regional pricing, affiliates, programs, check-ins, streaks, WhatsApp delivery, Instagram comment-to-DM, the unified inbox, a public API, AI features, and a creator directory. Anything on this list waits for phase two or later.
- The creator journey (section 7.1) and visitor journey (section 7.2) written as Playwright end-to-end tests that run in CI against real flows with no mocks
- Ownership and tests for every non-functional requirement (section 6 of this file)
- A check that every table from section 8 of `phase-one.md` and every event from section 11 has an owner and exists
- Risk register tracking (section 7 of this file)
- Open question decision log, with each answer written back into `phase-one.md`
- Keeping the other documents in line (section 15 of `phase-one.md`): `feature.md`, `techstack.md`, `architecture.md`, `prd.md`, and `opensource.md` are marked updated, and `design.md` stays removed until Q11 is answered
- The 22 extras decision (section 9 of this file)

- Keeping `prd.md` and `feature.md` aligned with `phase-one.md`. If they disagree about phase one, `phase-one.md` wins.

Done when (proposed, grill this too). The journeys pass end to end, and no spec owns anything from the not-in-phase-one list.

Probes (small things the documents do not state)

- Journey tests: which devices and browsers, test data, and the flaky test policy.
- Test accounts for providers in CI: Dodo test mode and Google test users.
- Who watches the non-functional targets after launch?
- Decision log format, who approves scope changes, and how a new requirement is added mid-build.
- Definition of done for a ticket: tests, docs, translations, accessibility, and analytics events.
- Definition of ready for private beta.
- What criteria are used to approve or reject each of the 22 extras?
- How often the risk register is reviewed.

Open questions and conflicts (grill these first)

- S17-1. Did you mean "link in bio" when you wrote "LinkedIn bio"? (Q1)
- S17-2. Which of the 22 optional extras are approved for phase one? Section 9.2 lists them. Until you approve one, it stays out.
- S17-3. M0 in `phase-one.md` lists "translations", but the stack has no translation library. Is that the same as S5-2?

## 4. Event catalog (phase-one.md section 11)

Every event carries a creator, an actor where known, a source, a time, and properties. Spec 14 owns the table and catalog. The emitting spec is shown.

| Group | Events | Emitted by |
|---|---|---|
| Page | page_viewed, link_clicked, block_viewed | Spec 7 |
| Newsletter | signup_started, subscriber_pending, subscriber_confirmed, welcome_sent, issue_sent, email_clicked, unsubscribed | Spec 10 |
| Newsletter | email_delivered, email_bounced, email_complained | Spec 9 |
| Quiz | quiz_started, question_answered, quiz_completed, email_gate_passed, result_viewed, result_cta_clicked | Spec 11 |
| Booking | slot_viewed, booking_created, booking_rescheduled, booking_cancelled, reminder_sent | Spec 12 |
| Billing | checkout_started, subscription_activated, subscription_changed, subscription_cancelled, payment_failed | Spec 13 |
| Creator | account_created, onboarding_step_completed | Spec 4 |
| Creator | page_published | Spec 6 |
| Creator | calendar_connected | Spec 12 |
| Creator | plan_limit_reached | Spec 13 |

## 5. Table ownership (phase-one.md section 8)

| Table | Spec |
|---|---|
| user, session, account | 4 |
| page | 6 |
| page_version | 8 |
| short_link, click_count | 7 |
| assets | 6 |
| subscribers, subscriber_tags, consents, signup_forms | 10 |
| issues, issue_sends | 10 |
| email_events, suppressions | 9 |
| quizzes, quiz_versions, quiz_responses | 11 |
| event_types, availability_rules, availability_overrides | 12 |
| calendar_connections | 12 |
| bookings, booking_answers | 12 |
| billing_customers, billing_subscriptions | 13 |
| webhook_events | 3 |
| events | 14 |
| abuse_reports, audit_log | 15 |

Also named in section 4 of `phase-one.md`: messages (spec 9), themes, fonts, and style settings (spec 8), and settings and job state (spec 3).

## 6. Non-functional requirements (phase-one.md section 10)

| Area | Requirement | Spec |
|---|---|---|
| Page speed | LCP within 2.5 seconds for 75% of visits on a mid-range Android phone (proposed), JavaScript budget in config | 7, tested in 16 |
| Availability | 99.9% monthly for public pages and booking (proposed) | 3, tested in 16 |
| Email deliverability | SPF, DKIM, DMARC pass, one-click unsubscribe, monitored rates, automatic pausing | 9, 10 |
| Booking correctness | No double bookings, time zones, and daylight saving | 12 |
| Security | Google tokens encrypted | 12 |
| Security | Custom CSS and embeds contained | 8 |
| Security | Rate limits and bot checks on public forms | 2, applied in 4, 6, 10, 11, 12 |
| Security | External security review before launch | 16 |
| Privacy | Consent stored for every subscriber | 10 |
| Privacy | Data export and deletion | 4 |
| Privacy | India data protection law and GDPR | 15 |
| Accessibility | WCAG 2.2 AA on our screens | 5, audited in 16 |
| Accessibility | Contrast warnings in the editor | 8 |
| Compatibility | Latest two browser versions, and Instagram, TikTok, YouTube in-app browsers | 5, 7, tested in 16 |
| Configurability | Product name, languages, plans, limits, and defaults in config, with no stubs, mocks, or placeholder data in production code | 1, 2, 17 |

## 7. Risks (phase-one.md section 14)

| Risk | Spec that handles it |
|---|---|
| Spam and abuse through newsletters | 9, 10, 15 |
| Email provider approval | 9, 16 |
| Google OAuth verification for calendar access | 12, 16 |
| Dodo acceptance policy and eligibility | 13 |
| Custom CSS and embeds | 7, 8, 15 |
| Booking time zone and daylight saving bugs | 12 |
| Neon free plan compute cap | 3 |
| Render free instance sleeps | 3 |
| Cloudflare Workers free request cap | 3, 7 |
| Page view counting with cached pages | 7, 14 |
| Scope creep toward the store | 17 |
| No revenue from creators' sales | 3, 13 |

## 8. Exit criteria (phase-one.md section 13)

| # | Criterion | Specs |
|---|---|---|
| 1 | A new creator goes from sign-up to a published, customized page in one sitting | 4, 6, 7, 8, 13 |
| 2 | A visitor takes a quiz, subscribes, confirms, and receives a welcome email, with consent recorded | 10, 11 |
| 3 | A newsletter issue passes SPF, DKIM, and DMARC, and every unsubscribe takes effect at once | 9, 10 |
| 4 | Booking works with and without Google Calendar, with no double bookings under a concurrency test | 12 |
| 5 | Creators subscribe and cancel through Dodo, and access matches the subscription, including after replayed webhooks | 13 |
| 6 | Public pages meet the speed budget on a mid-range phone | 7 |
| 7 | The admin can suspend a page, pause sending, and review abuse reports | 15 |
| 8 | Security review and accessibility checks pass | 16 |
| 9 | Terms, privacy policy, and content policy are published | 15, 16 |
| 10 | `pnpm verify` passes with no stubs, mocks, or hard-coded values | 1, 17 |

## 9. Open questions and extras

### 9.1 Open questions (phase-one.md section 16)

| ID | Question | Specs it affects |
|---|---|---|
| Q1 | "LinkedIn bio" or "link in bio"? | All. The whole file assumes link in bio. |
| Q2 | When to add Amazon SES beside Brevo | 9 |
| Q3 | Sending from our domain or the creator's own domain | 9, 10 |
| Q4 | Plan name, price, and trial | 2, 13 |
| Q5 | Global launch or selected countries first | 15, 16 |
| Q6 | Which languages ship | 5 |
| Q7 | Does Dodo accept our product and account holder country | 13 |
| Q8 | Grace period and how long locked content is kept | 13 |
| Q9 | Quiz email gate on or off by default | 11 |
| Q10 | Product name and domain | 3, 4, 5 |
| Q11 | Visual design for scenes, theme presets, and paper-style surfaces | 5, 8 |
| Q12 | Build and preview before paying, pay only to publish | 4, 13, 17 |
| Q13 | Page view counting with cached pages and no client script | 7, 14 |
| Q14 | Translation handling with no library in the stack | 5 |

### 9.2 Extra candidates (phase-one.md section 2.3)

None of these is approved. Each one has a spec where it would be built if you approve it. Recommendation is from `phase-one.md`.

| # | Extra | Size | Spec | Recommendation |
|---|---|---|---|---|
| 1 | Starter page templates | Medium | 6 | Add |
| 2 | More blocks: FAQ, gallery, announcement bar, countdown, map, collapsible link groups | Small each | 6 | Add FAQ, gallery, link groups |
| 3 | Click-to-chat, click-to-call, save-contact | Small | 6 | Add |
| 4 | Testimonials block | Small | 6, 10 | Add |
| 5 | Tracked campaign links with UTM builder | Small | 7, 14 | Add |
| 6 | Quiz result share cards | Small | 11 | Add |
| 7 | Email automation sequences | Medium | 10 | Add |
| 8 | Media kit page template | Small | 8 | Add as a template |
| 9 | Waitlist and launch pages | Small | 6, 10 | Add |
| 10 | Free event and webinar registration | Medium | 12 | Add later if time allows |
| 11 | Password-protected and age-gated links | Small | 7 | Optional |
| 12 | Newsletter recommendations | Medium | 10 | Better after launch |
| 13 | Outbound webhooks | Small | 3 | Add |
| 14 | Meta, Google Analytics, and TikTok pixels | Small to medium | 7 | Optional, conflicts with zero-JavaScript pages |
| 15 | Team members with roles | Medium | 4 | Optional |
| 16 | Latest-content blocks | Small | 6 | Optional |
| 17 | Form builder with custom fields | Medium | 6 | Optional |
| 18 | Multi-language pages and right-to-left layouts | Medium | 5, 7 | Add if a second language ships |
| 19 | Creator referral credits through Dodo | Small to medium | 13 | Optional, check Dodo discount codes |
| 20 | Source-aware page variants | Medium | 7 | Leave for phase two |
| 21 | Subject line A/B tests and local-time sending | Medium | 10 | Leave for phase two |
| 22 | A/B tests for link titles and order | Medium | 14 | Leave for later |

## 10. Requirement coverage

Every requirement ID in `phase-one.md` and the spec that owns it.

| Spec | IDs |
|---|---|
| 2 | PLT-03 |
| 3 | PLT-02 |
| 4 | ACC-01, ACC-02, ACC-03, ACC-04, ACC-05, ACC-06 |
| 5 | LOC-01, LOC-02, LOC-03, LOC-04, PLT-01 |
| 6 | PGE-02, PGE-03, PGE-04, PGE-09, PGE-10, CUS-09 |
| 7 | PGE-01, PGE-05, PGE-07, PGE-08, PGE-12, PGE-13, PGE-14, PGE-15, PGE-16 |
| 8 | CUS-01, CUS-02, CUS-03, CUS-04, CUS-05, CUS-06, CUS-07, CUS-08, CUS-10, CUS-11, CUS-12 |
| 9 | MSG-01, MSG-02, MSG-03, MSG-04, MSG-05, NWS-07, NWS-08 |
| 10 | NWS-01, NWS-02, NWS-03, NWS-04, NWS-05, NWS-06, NWS-09, NWS-10, NWS-11, NWS-12, NWS-13, NWS-14, NWS-15, ADM-05 |
| 11 | QZ-01, QZ-02, QZ-03, QZ-04, QZ-05, QZ-06, QZ-07, QZ-08, QZ-09 |
| 12 | BKG-01, BKG-02, BKG-03, BKG-04, BKG-05, BKG-06, BKG-07, BKG-08, BKG-09, BKG-10, BKG-11, BKG-12 |
| 13 | BIL-01, BIL-02, BIL-03, BIL-04, BIL-05, BIL-06, BIL-07, BIL-08, BIL-09, BIL-11 |
| 14 | ANL-01, ANL-02, ANL-03, ANL-04, ANL-05, ANL-06 |
| 15 | ADM-01, ADM-02, ADM-03, ADM-04, BIL-10 |

Deferred and not in any spec

| ID | Requirement | Status | Reason |
|---|---|---|---|
| PGE-06 | "Made with" badge | Deferred | Only needed if a free plan is added after launch |
| PGE-11 | Custom domains | Deferred | The design uses one origin with path-based slugs, so this needs its own design first |

## 11. Conflicts between documents

### 11.1 Resolved by updating the documents

Rule used. `phase-one.md` is the source of truth for phase one. `prd.md` and `feature.md` describe the whole product, so later-phase items in them are not conflicts. Where they said "P1" for something phase one does not include, the documents now say so.

| # | Difference | What was changed |
|---|---|---|
| 1 | `phase-one.md` said creators use the product "for free or on a paid plan" | Now says a paid plan only, with no free plan in phase one. A free plan stays possible for later |
| 2 | `phase-one.md` said its IDs match `prd.md`, but about half do not | Now says the IDs differ, and tickets use the `phase-one.md` IDs. `prd.md` says the same |
| 3 | `prd.md` marks PGE-02, MSG-03, MSG-06, BKG-05, CRM-01, CRM-03, ANL-02, ADM-01, and ADM-04 as P1 while describing later-phase parts (product cards, purchases, orders, buyer refunds, fees, program progress, follow-up actions) | Each row now says what P1 includes and which phase brings the rest |
| 4 | `prd.md` and `feature.md` mark extras as P1 (automated flows, quiz result cards, testimonials, starter templates, waitlist pages, tracked links, referral credits) while `phase-one.md` says they are unapproved | Now marked "candidate, not yet approved". Question S17-2 decides each one |
| 5 | `prd.md` and `phase-one.md` give different priorities for the same feature | `prd.md` now says `phase-one.md` wins for phase one priorities and acceptance criteria |

### 11.2 Gaps and open items found so far, as grilling topics

These are not contradictions. They are things nobody has decided yet, so they are grilling topics. The list is only what I found. The grilling should find more.

| # | Conflict or gap | Question | Where |
|---|---|---|---|
| 1 | Uploaded fonts, custom CSS, embeds, and version history are plan entitlements, but there is one plan | Keep the entitlement check now? | S8-2 |
| 2 | Exit criterion 1 says sign-up to a published page in one sitting, but BIL-01 needs a subscription to publish | Does "one sitting" include paying? Can creators build before paying? | S4-1, S4-2 |
| 3 | `block_viewed` and `page_viewed` need a counting method, but pages ship no JavaScript and are cached | Do we add a small script, or do those events wait? | S7-1, S7-2 |
| 4 | ANL-05 reports no-shows "if marked", but no requirement creates a way to mark them | Add a requirement or drop no-shows? | S12-1 |
| 5 | Section 3.1 says refunds come from the admin tool, but no ADM requirement covers it | Add a requirement? | S15-2 |
| 6 | The risks table names takedown tools, but only ADM-01 suspend exists | Is suspend the takedown tool? | S15-1 |
| 7 | M0 lists "translations", but there is no translation library (Q14) | How is translated text handled? | S5-2, S17-3 |
| 8 | ADM-04 keeps feature flags in config, and the stack also lists PostHog for flags | Which owns flags? | S15-3 |
| 9 | The risks table says to start Google OAuth verification during M5, but calendar access is built in M6 | Do we start it earlier? | S12-2 |
| 10 | M0 needs entitlements before billing exists | Split spec 13 so entitlements come first? | S13-5 |
| 11 | PGE-02 lists newsletter, quiz, and booking blocks, but each depends on a later service | Ship them as empty slots or with their services? | S6-2 |
| 12 | `prd.md` says quiz answers map to an offer, and `phase-one.md` says answers award points to outcomes | Which model? | S11-4 |
| 13 | Open question IDs are out of order (Q11 appears after Q14) | Use IDs, not order, in tickets. No answer needed | None |

## 12. What was checked

- Every section of `phase-one.md` (1 to 16) was read in full and mapped to a spec in this file.
- The "Probes" lists in each spec come from my judgment of what projects like this usually miss. They are not from your documents, and they are not complete.
- The documents say there is no free plan in phase one, and keep the "Made with" badge as a later item for if a free plan is added after launch. `techstack.md`, `architecture.md`, and `opensource.md` needed no changes.
- The repository layout and standards in `architecture.md` and `techstack.md` were used for specs 1 to 3.
- A script confirmed all 104 requirement IDs appear exactly once in section 10.
- Every P1 row in `prd.md` was compared with `phase-one.md` by meaning, not only by ID, and the rows that disagreed were updated (section 11.1).
- Every P1 marker in `feature.md` was compared against `phase-one.md`, and the extras marked P1 are now marked as candidates (section 11.1).
- `architecture.md` sections 2 and 7 to 18 and `techstack.md` sections 2 to 20 were read, and their rules were added to specs 1 to 8 and to the open items.

## 13. Canvas items not yet in the plan

The design canvas has screens and details that the plan does not cover. None of them is in phase one until you decide. They are grilling topics. `phase-one-tickets.md` section 28 has draft tickets for each.

| # | Canvas item | Plan status |
|---|---|---|
| 1 | Custom domains for pages | Deferred (PGE-11) |
| 2 | Pixels | Unapproved extra 14 |
| 3 | Creator landing pages | Not planned |
| 4 | Queues view | Not planned |
| 5 | Referrals | Open question S13-6, extra 19 |
| 6 | Meetings calendar scheduler | Booking exists, calendar view is new |
| 7 | Pages screen | Basic list only |
| 8 | Form editor (Typeform-style) | Unapproved extra 17 |
| 9 | Public page desktop split layout | Not planned |
| 10 | Page editor rail with nine panels | Partly covered by the design panel |
| 11 | Newsletter editor with 12 block types, toolbar, and checks | Basic issue editor only |
| 12 | Admin Overview | Not planned |

Questions to grill

- SC-1. Are custom domains in phase one? The design uses one origin with path-based slugs. Which hosting approach, one domain per page or per account, and do short links, QR codes, and the slug URL move to the custom domain?
- SC-2. Which pixel providers, and are pixels allowed given the zero-JavaScript default and the speed budget? How is consent handled on public pages?
- SC-3. Is a creator landing page a separate page type, a template, or just a page built from sections? Which conversion goals and which templates?
- SC-4. What belongs in the Queues view (scheduled sends, scheduled publishes, link go-lives, form open and close, reminders)? Which actions does it allow?
- SC-5. Does Referrals mean creators referring creators, or subscribers referring subscribers? What are the rewards and the fraud rules?
- SC-6. Is a calendar-style scheduler in phase one? Can creators drag to reschedule, block time, and create bookings by hand?
- SC-7. What does the canvas Pages screen show beyond the list (thumbnails, per-page stats, templates, archive, default forms)?
- SC-8. Is a general form builder in phase one? Which field types, display modes, logic, response handling, and open and close rules? How does it relate to the contact form and the signup form?
- SC-9. What is the public page desktop split layout, and is it a default or an option? What happens on mobile?
- SC-10. The page editor has nine tabs (Blocks, Themes, Colours, Fonts, Backdrop, Buttons, Layout, Effects, Advanced). What controls does each design tab contain? See S8-5.
- SC-11. The newsletter editor screenshot shows the 12 block types, the toolbar, and the five tabs. What do the Layouts and Design tabs contain? See S10-12.
- SC-12. What does the admin Overview show?
- SC-13. For each canvas item above, is it phase one, a later phase, or dropped?
