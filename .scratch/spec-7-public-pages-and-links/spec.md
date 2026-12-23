# Spec 7 - Public pages and links

Status: ready-for-agent
Category: enhancement
Source tickets: `docs/saas/phase-one-tickets (2).md`, T07.01-T07.11
Source decisions: working decisions_H.md, Spec 7 confirmed design (2026-12-21)
Architecture: docs/ARCHITECTURE.md, public delivery and caching/publishing/analytics
Implementation tickets: eleven numbered issues linked below
Milestone: M1 to M3
Depends on: platform and Spec 6 handoffs at 0819398, real D241 billing integration and ticket-specific dependencies
Builds: Live published profiles, publication, redirects, previews, safety, reports, QR, SEO, share images, sitemap and release proof

## 0. How an agent should read this spec

The owner confirmed Q1-Q46. Preserve immutable revision identity, the five-minute public-permission age, the 48-hour identity-erasure ceiling and real release evidence. A helper or local fixture does not establish a deployed public path.

### Source of truth and precedence

1. Working decisions in `.scratch/stack-reconciliation/decisions_H.md` control, especially Spec 7 confirmed design (2026-12-21).
2. `docs/ARCHITECTURE.md` controls architecture subject to newer decisions.
3. `docs/saas/` supplies remaining source requirements.
4. This spec and its issues describe work and never override those sources. Record missing decisions with the blocked ticket before dependent work.

Read root AGENTS, the working Spec 7 decisions, architecture, this spec and source ticket. Read each touched package/app AGENTS, README and GLOSSARY. Inspect mapped canvas exports for T07.01/06/08/11 and record actual visual review. Record starting SHA, upstream completion and baseline `pnpm verify` under Node 26/pnpm 12.8.1. Preserve existing changes. Readiness describes complete requirements and does not waive the listed dependencies.

## 1. Problem Statement

Authoring contracts, shared rendering and purge helpers exist, while the live creator route and integrated public publication/redirect path remain to be implemented. Historical request-based analytics, long renewable cache TTLs and immediate draft target edits conflict with approved behavior. Following them would expose stale or unpublished content.

## 2. Solution

Deliver the eleven slices through real public entry points, with accurate creator publication state, currently eligible redirects, bounded optional fetching and an operational report workflow. Preserve the collection/moderation handoffs and qualify the required provider/storage/deployment evidence.

## 3. Current state - what already exists

### 3.1 Present and working

| Verified seam at 0819398, 2026-12-21                                | Implementation consequence                                                                                    |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| API contract page-document.ts, link-handoff.ts and embed-handoff.ts | Reuse strict document contracts, stable link identity and broad draft acceptance.                             |
| packages/page-renderer/index.ts                                     | Reuse PageRenderer, BlockContent and visibility helpers via public roots.                                     |
| apps/api/src/cache/purge.ts                                         | Reuse cacheKey/purgeProfile. Integrate sent/disabled/failed with full publication completion.                 |
| API page handlers, cache/storage/jobs and db schema/tooling         | Extend actual scoped operations and generated migrations. Verify exact exports at pickup.                     |
| Marketing routes index.astro, 404.astro and 500.astro               | Live creator route and integrated public pipeline remain implementation work.                                 |
| Confirmed Q1-Q46 policy                                             | Product design is settled. Provider, consent, restore and deployed/device evidence are delivery dependencies. |

### 3.2 Recorded but not applied

The log records the full accepted design. Each issue tracks implementation and proof. No product acceptance is claimed by this planning handoff.

### 3.3 Verified facts

Inventory was checked using actual route listings, public renderer exports, link handoff and purge helper at 0819398 on 2026-12-21. Revalidate before implementation. Delivery readiness is separate from specification readiness.

## 4. User Stories

1. As a creator, I can publish an entitled validated revision and share its live profile.
2. As a creator, I can retain a safe draft on validation or entitlement refusal.
3. As a creator, I can see queued, Publishing, failed and Published states backed by real operations.
4. As a creator, I can retry publication without reverting newer work.
5. As a creator, I can edit a draft target without changing the live short URL.
6. As a creator, I can unpublish and stop direct short-link access.
7. As a visitor, I can receive published public content without private draft data.
8. As a visitor, I can receive unavailable content after verification expires during an outage.
9. As a visitor, I can follow an eligible link despite analytics failure.
10. As a creator, I can keep printed QR codes assigned to the original identity.
11. As a creator, I can understand why an HTTP draft needs HTTPS/443 before publication.
12. As a creator, I can appeal a specific safety flag without bypassing blocking.
13. As a creator, I can commit or refresh previews without losing manual overrides.
14. As a creator, I can continue editing when robots or quotas prevent previews.
15. As a visitor, I can report a page or historical block anonymously.
16. As a visitor, I can retry a report or explicitly follow up without duplicating cases.
17. As a operator, I can review and enforce under admin authorization and 2FA.
18. As a operator, I can erase identifying evidence and audit copies on original deadlines.
19. As a creator, I can download tested SVG/PNG QR codes with source attribution.
20. As a creator, I can choose search visibility at first publication.
21. As a creator, I can publish before image generation and receive the active-version result.
22. As a visitor, I can find only public indexable profiles in the sitemap.
23. As a creator, I can receive first-visible-document views and per-event sources.
24. As a creator, I can see local-day estimated uniques and incomplete-data labels.
25. As a operator, I can prove expired daily identifiers cannot be restored.
26. As a visitor, I can use the real public page by keyboard and in supported in-app browsers.

## 5. Ticket coverage

| Issue                                                                                                             | Milestone | Dependencies                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------- |
| [T07.01 - Public page rendering](issues/01-public-page-rendering.md)                                              | M1        | T06.01, T06.04, T05.01, T03.07; joint snapshot/collector delivery with T07.02 and T14.05; O-S6-02 gates provider embeds |
| [T07.02 - Publish pipeline and cache purge](issues/02-publish-pipeline-and-cache-purge.md)                        | M1        | T06.01, T06.12, T03.08, T13.01, T07.03, T07.05; coordinate T08.09                                                       |
| [T07.03 - Short links and redirects](issues/03-short-links-and-redirects.md)                                      | M1        | T03.01, T03.03, T07.05, T14.01-T14.04; coordinate T07.02 activation                                                     |
| [T07.04 - Link previews](issues/04-link-previews.md)                                                              | M1        | T02.05 and T06.11                                                                                                       |
| [T07.05 - Link safety](issues/05-link-safety.md)                                                                  | M1        | T06.05 and T03.05; provider qualification gates production activation                                                   |
| [T07.06 - Visitor reports and moderation](issues/06-visitor-reports-and-moderation.md)                            | M3        | T05.08, T02.06 and minimum T15.01/T15.03/T15.04 operational review before intake                                        |
| [T07.07 - QR codes](issues/07-qr-codes.md)                                                                        | M1        | T07.03, T06.05 and T14.04                                                                                               |
| [T07.08 - SEO settings](issues/08-seo-settings.md)                                                                | M1        | T07.01 and T06.03; coordinate T07.02 and T07.10                                                                         |
| [T07.09 - Share images](issues/09-share-images.md)                                                                | M1        | T07.02 and T06.11                                                                                                       |
| [T07.10 - Sitemap and robots](issues/10-sitemap-and-robots.md)                                                    | M1        | T07.01, T07.02 and T07.08                                                                                               |
| [T07.11 - Public states, compatibility and performance](issues/11-public-states-compatibility-and-performance.md) | M3        | T07.01 and T05.08; deployed environment and real device access for release proof                                        |

### T07.01 - Public page rendering

[Implementation issue](issues/01-public-page-rendering.md). Source scope and original requirement identifiers remain in that issue and the source ticket.

**Ticket asks for**

- Canvas detail pending: a desktop split layout for the public page (section 28.3). Build the single-column layout first, then match the canvas.
- The marketing app skeleton (deployed by T03.07) hosts this route. The full marketing shell arrives with T05.09.
- Astro public route `/@{slug}` in `apps/marketing` with `prerender = false` (server rendered on Cloudflare Workers). It reads the published version for the slug through a public read-only API and renders every block through a block renderer registry.
- Renderers for the blocks from spec 6 now, and registration points for spec 10, 11, 12 and spec 8 blocks.
- Theme applied through CSS variables from the theme JSON (T08.01).
- Ship the approved visibility beacon. Block interactivity follows its separately approved script and consent policy.
- Response headers: five-minute verified-public permission ceiling, deploy-versioned normalized cache key, D134 header rules, and security headers with a Content Security Policy for public pages.
- A strict HTML escaping layer for all creator text.

**Current state**

Use the verified upstream inventory in section 3. Public-path acceptance for this slice remains open. Recheck at pickup.

**Settled decisions and remaining work**

Render published profiles at `/@{slug}`. Default to the first-party page-view beacon defined below. All beacon JavaScript, including wrappers and transitive code, fits 1 KiB gzip measured using D223 settings. It has no runtime dependencies, cookies, browser storage or third-party code. Rendering never waits for analytics. Block-specific scripts remain subject to their own approved policy.

Public HTML can be served for at most five minutes from its last successful public-status verification. Account for inherited response age. Copying or renewing cached HTML cannot restart that permission. Purge immediately on publish, unpublish, suspension, lock and deletion. After permission expires, confirm public status before serving. Normalize source/UTM parameters out of deploy-versioned cache keys while retaining arrival attribution. Browser responses require revalidation.

Acceptance evidence includes real cache HIT and MISS paths, tagged and untagged shared cache entries, and a status verification at t0 followed by cache renewal at t0+4 minutes and failed verification after t0+5 minutes. Old HTML must then be unavailable.

**Acceptance and tests**

- [ ] Real published profile uses the shared renderer at /@slug and excludes drafts/private fields. Creator text cannot inject markup or script.
- [ ] Actual deployed HIT/MISS and source-normalized cache paths pass. Verification at t0, cache renewal at t0+4m and failed verification after t0+5m cannot serve old HTML.
- [ ] Production beacon including wrappers is <=1024 gzip bytes. Foreground/background/reload/prerender/BFCache visibility tests establish one eligible visible load.
- [ ] Provider requests remain absent until the approved consent/activation gate.

**Decisions needed**

Product behavior is confirmed. Named delivery evidence remains due. Record a newly discovered missing value against T07.01 before dependent implementation.

### T07.02 - Publish pipeline and cache purge

[Implementation issue](issues/02-publish-pipeline-and-cache-purge.md). Source scope and original requirement identifiers remain in that issue and the source ticket.

**Ticket asks for**

- Server operation `publishPage(pageId)` called by T08.09: validates (T06.12), checks the entitlement that a subscription is active (BIL-01), saves the published snapshot, sets `published_version_id`, and sets status to published.
- Side effects as idempotent jobs: ensure short links exist for every link block (T07.03), regenerate the share image (T07.09), update sitemap data (T07.10), purge the page URL at Cloudflare, emit `page_published`.
- Unpublish, suspend, lock, and delete use the same purge path.
- Activation is revision-atomic. Publication completion follows the confirmed operation state, retry and purge policy. Temporary cache/redirect mismatch is bounded by HTML permission age.

**Current state**

Use the verified upstream inventory in section 3. Public-path acceptance for this slice remains open. Recheck at pickup.

**Settled decisions and remaining work**

Serialize immutable revisions in submission order per page. Every retry belongs to its originally saved revision. Accept C as queued while B retries. C starts after B succeeds or exhausts automatic attempts. Once C starts, delayed or manual B retries cannot change the live revision, destinations or dashboard status. Recheck entitlement and lifecycle eligibility before activation.

Activate a revision as a whole only when every enabled external web destination has valid evidence for its exact destination. Preserve the previous revision and draft when validation fails. Explain each unresolved destination. Explicitly disabling/removing that destination allows a new revision to be published.

Show Publishing while required work runs, for at most 60 seconds of automatic attempts. Confirm Published only after the same revision is active at the origin, existing short URLs use its targets on the next click, and Cloudflare confirms the purge. On exhausted attempts show a recoverable failure, preserve completed steps and resume incomplete steps for that revision. Temporary mixed cached HTML and live redirect versions are accepted within the public HTML permission bound. Share-image generation and sitemap work run asynchronously with idempotent retries and failure alerts. Emit page_published only for successful publication. Test queued C, failed B purge, retry fencing and unchanged-state no-op.

**Acceptance and tests**

- [ ] Real Postgres proves owner isolation, immutable snapshot activation, all-enabled-destination validation, no-op republish and denied entitlement preserving draft/live state.
- [ ] Injected purge failure gives Publishing then recoverable failure within the 60-second automatic budget. Same-version retry resumes completed work. Disabled purge cannot report success.
- [ ] C queues behind B, takes control when B finishes/exhausts, and survives late B retries without reverting version, targets or status.
- [ ] D241 paid/unpaid real billing fixture proves entitled Publish, unsubscribed refusal and live first-profile performance. Async image/sitemap failures do not block required publish steps.

**Decisions needed**

Product behavior is confirmed. Named delivery evidence remains due. Record a newly discovered missing value against T07.02 before dependent implementation.

### T07.03 - Short links and redirects

[Implementation issue](issues/03-short-links-and-redirects.md). Source scope and original requirement identifiers remain in that issue and the source ticket.

**Ticket asks for**

- Tables: `short_link` (id, owner, page id, block id, code, target URL, status active or disabled, created) and `click_count` (link id, period, count).
- Code generation with `nanoid` (URL-safe, length from config) with collision retry.
- API route `GET /l/{code}` on Fastify: look up the code (with a short Redis cache), check safety status, record the click into the Redis buffer (T14.02) with source info, then respond with a redirect using the status code from the grilling. The response is never cached (`Cache-Control: no-store`).
- Draft target edits leave the live target unchanged. The same code changes on the first click after successful Publish.
- Behavior for unknown, disabled, deleted, or blocked codes: a clear page or 404 as decided.
- Rate limiting against abuse and bot handling.

**Current state**

Use the verified upstream inventory in section 3. Public-path acceptance for this slice remains open. Recheck at pickup.

**Settled decisions and remaining work**

Use eight-character nanoid codes with unique-namespace collision retries. Draft edits leave live destinations unchanged. The same code switches to the new target on the first click after successful Publish, including with a warmed lookup cache.

Every request checks current page visibility, published/enabled link state, exact-destination safety and evidence expiry. Eligible GET requests receive 302 with Cache-Control: no-store. Confirmed non-public pages and deleted codes return generic 404 with no-store. Missing required eligibility evidence returns generic 503 with no-store and no Location. A valid existing verdict may survive provider outage until expiry. Lookup caches cannot bypass these checks.

Only issued redirects count as clicks. Analytics buffering failure must allow an otherwise eligible redirect under D112-D113's accepted loss policy. Use the instance-memory to Upstash 60-second flush and six-hour Postgres flush. Preserve source categories without visitor identifiers. Unpublish, suspension and billing lock stop codes immediately even while old profile HTML exists. An eligible restored page/link may revive its original code. Reserve issued codes permanently. After hard deletion retain only the code reservation, without creator, link or destination. Test retired-code collisions, lookup-cache freshness, all states and analytics failure.

**Acceptance and tests**

- [ ] With a warmed lookup, saving B as draft keeps A live. Successful Publish switches the same code to B on the next click.
- [ ] Eligible redirects use 302/no-store. Non-public/deleted uses generic 404/no-store. Unknown required evidence uses 503/no-store without Location or click.
- [ ] Analytics buffer failure preserves an otherwise eligible redirect. Only issued eligible redirects enter the configured bot-filtered counting path.
- [ ] Collision with a retired code retries allocation. Hard deletion leaves only a non-identifying code reservation.

**Decisions needed**

Product behavior is confirmed. Named delivery evidence remains due. Record a newly discovered missing value against T07.03 before dependent implementation.

### T07.04 - Link previews

[Implementation issue](issues/04-link-previews.md). Source scope and original requirement identifiers remain in that issue and the source ticket.

**Ticket asks for**

- API `links.preview(url)`, rate limited, using `fetchUserUrl` only (HTTPS, private addresses rejected after DNS resolution and on every redirect, at most 3 redirects, response size cap, timeout).
- Parse with `cheerio`: Open Graph title and image, then `<title>`, then favicon.
- Fetch the preview image through the asset pipeline (T06.11) so it is resized and scanned, or skip it as decided.
- Cache results in Redis for a short time and expose a refresh action.
- Failure fallback: the creator keeps typing the title manually.
- Never render fetched HTML in the dashboard.

**Current state**

Use the verified upstream inventory in section 3. Public-path acceptance for this slice remains open. Recheck at pickup.

**Settled decisions and remaining work**

Fetch only when a creator commits a valid eligible HTTPS URL through blur, Enter or Save. Typing and pasting alone send no request. Manual Refresh uses the same guarded endpoint. Keep fetched suggestions separate from overrides. Ignore results for an edited-away URL and preserve manual titles/images and existing previews on failure. Images pass through T06.11 or are omitted.

Cache successful metadata for one hour. Manual refresh bypasses that cache subject to one job per minute per creator/destination and 30 jobs per creator per rolling hour. Automatic work has a separate 60-job per creator rolling-hour ceiling. Count dispatched failures. Cache hits and coalesced requests consume no additional outbound-job allowance. Preserve editing/saving and show retry availability at limits. Safety has its own budget.

Honor robots rules for the named fetcher before each page request and redirect hop. Confirmed robots 404/410 means absent. Exclusion, denial, throttling, timeout or server error without fresh permission skips the optional preview. Cache permission for at most one hour, honoring shorter HTTP freshness and existing Age. Successful revalidation can renew permission. Old copies and errors cannot. All robots and page work shares the guarded eight-second deadline, two-MiB budget and three-hop limit. Extend the security package API as needed for guarded per-hop policy. Mandatory safety inspection follows its separate policy.

**Acceptance and tests**

- [ ] Editor typing/paste alone sends zero requests. Commit/refresh uses the real endpoint, and late results/manual overrides remain safe.
- [ ] Guarded real-server fixtures cover private/mixed DNS, hop validation, HTTPS/443, credential refusal, shared time/size/hop budgets and graceful failures.
- [ ] Robots permission applies per hop with one-hour maximum including inherited Age, shorter freshness and successful revalidation. Failure cannot renew old permission.
- [ ] One-hour metadata cache and separate manual/automatic rolling quotas count failures and exempt cache hits/coalesced work. Asset-pipeline failure preserves editing.

**Decisions needed**

Product behavior is confirmed. Named delivery evidence remains due. Record a newly discovered missing value against T07.04 before dependent implementation.

### T07.05 - Link safety

[Implementation issue](issues/05-link-safety.md). Source scope and original requirement identifiers remain in that issue and the source ticket.

**Ticket asks for**

- A safety service called when a link is saved and by a recheck job: a qualified privacy-compatible primary provider (Web Risk Update is the first candidate) plus a separately qualified supplemental blocklist, and scheme rules.
- Result states: safe, blocked, unknown (service unavailable). Behavior for unknown is decided.
- Blocked links cannot be published and are not redirected. The creator is told the reason in plain words.
- Recheck job frequency from config. A previously safe link that turns unsafe is disabled and the creator is notified.
- Appeal action that creates an admin queue item (T15.04) for false positives.
- Event for each block.

**Current state**

Use the verified upstream inventory in section 3. Public-path acceptance for this slice remains open. Recheck at pickup.

**Settled decisions and remaining work**

Keep D235's broad HTTP/HTTPS draft validation, but publish external web destinations only with HTTPS on port 443 at the submitted URL and every observed HTTP redirect hop. Mailto/tel remain direct under D235. Apply safety to every creator-controlled external web action, including inline and image links. Exact destination changes invalidate prior evidence. Inspect the submitted URL, all observed intermediate hops and final URL using fetchUserUrl. Incomplete chains do not renew evidence. Browser-side redirects, cloaking and changes between checks remain acknowledged limitations. Do not fetch destinations on visitor clicks.

Recheck published destinations every six hours. An allow verdict expires 24 hours from the last successful full check. Failed attempts never extend it. New or changed unverified destinations remain draft. Explicit unsafe matches and disables block immediately and expiry never clears a block.

Keep requirements provider-neutral. Replace non-commercial Safe Browsing wording with Web Risk Update as the first candidate to qualify. Avoiding routine full-URL disclosure is a selection requirement. Validate independent primary coverage, every-hop checking, quotas, confirmation costs and backlog recovery before production approval. Lookup needs a separate explicit disclosure decision if Update is unsuitable. The primary's own local threat-list freshness is required safety evidence.

A separate feed is supplemental only after primary sufficiency is proven. Attempt hourly refresh and mark it degraded/alert after 24 hours since the source last verified the installed list current, including verified unchanged responses. Continue enforcing known matches. Stale absence supplies no evidence, but an independently sufficient fresh primary verdict may still allow redirects. Missing required evidence returns 503.

Appeals stay blocked until authorized audited resolution of the specific flag and a fresh passing exact-destination check, with the page and link otherwise eligible. Late decisions cannot clear newer flags or edited destinations. Provide a working review path for appeals and creator notification.

**Acceptance and tests**

- [ ] Submitted, intermediate and final URLs pass the guarded policy. HTTP/non-443 remains draft-only and incomplete chains never renew allow evidence.
- [ ] Provider-approved threat vectors and third-party-only MSW prove immediate unsafe blocking. Six-hour checks and 24-hour allow expiry use last success.
- [ ] Required primary-list freshness and supplemental hourly refresh/24-hour degradation remain distinct. Stale absence never clears known matches.
- [ ] Appeals require authorized audited specific-flag clearance plus a fresh passing check. Old decisions cannot clear new flags or changed targets.

**Decisions needed**

Product behavior is confirmed. Named delivery evidence remains due. Record a newly discovered missing value against T07.05 before dependent implementation.

### T07.06 - Visitor reports and moderation

[Implementation issue](issues/06-visitor-reports-and-moderation.md). Source scope and original requirement identifiers remain in that issue and the source ticket.

**Ticket asks for**

- A "Report this page" control in the footer of every public page and standalone page, opening a form: reason category (list from config), optional details, optional reporter email.
- Public API endpoint with bot protection and rate limits.
- Table `abuse_reports` (id, page id, reporter contact, category, details, status, outcome, created, resolved) created here. The admin queue is built by T15.04.
- The report control cannot be removed or hidden by creator custom CSS (see T08.07).

**Current state**

Use the verified upstream inventory in section 3. Public-path acceptance for this slice remains open. Recheck at pickup.

**Settled decisions and remaining work**

Allow reports without an account or email. Use the configured categories phishing/malware, scam/spam, impersonation, harassment, prohibited content and other. Explain prohibited content using approved policy. Optional details have a 2,000-character cap. Validate optional email with shared rules and use it only for follow-up. Enforce existing bot protection and five attempts per trusted IP per rolling hour. Return 429 with retry availability.

Default to Whole page, optionally select a block or individual link, and attach the rendered published revision. Validate page/revision/target ownership server-side. Accept verified old published revisions. If unverifiable, accept a page report marked version unknown. Preserve any reported actual destination separately from the revision, subject to retention.

Retries use the original submission token and return the same acknowledgement without incrementing counts. Automatic grouping requires a valid append-only follow-up reference to the same unresolved case/target within 24 hours of its first submission. It grants no read access. Each follow-up has its own submission token. Otherwise create a new case. IP is for rate limiting. Operators can auditably merge cases while preserving original submissions and deadlines. Report volume may prioritize review but cannot itself cause a takedown.

Launch intake only with an operational operator review/enforcement path. Bring minimum Spec 15 controls forward where needed, including admin authorization and mandatory 2FA on every request, recorded actor/time/decision/reason, and effective link disable or page suspension. Defer the public form if that workflow is unavailable. Native HTML forms preserve public-page script constraints.

For every submission delete report text, evidence and optional contact at the earliest of 90 days from receipt, 30 days from case resolution or the applicable creator hard-deletion deadline. Follow-ups have separate deadlines. Retries, merges and reopening never extend existing deadlines. Show upcoming expiry to operators. Minimal decision records follow the audit policy without copied evidence. D192 deletion governs unresolved reports and appeals, identifying revisions, URLs, IDs and audit payload copies. Supply a narrowly authorized erasure path. Preserve D192 billing/suppression exceptions and only non-identifying operational totals. Any applicable legal preservation needs a separately scoped Spec 15 basis and decision.

**Acceptance and tests**

- [ ] Real Postgres/public API proves anonymous page/block/link reporting, older published revision validation and unknown-version page fallback.
- [ ] Categories, optional email, 2000-character boundary, bot controls, five attempts per trusted IP rolling-hour and 429 retry information pass.
- [ ] Original submission retry adds no count. Append-only follow-up references apply only to the same unresolved target within the first-submission 24-hour window. Other cases remain distinct.
- [ ] Admin/2FA refusal applies on every operator request. Authorized audited review/enforcement works before intake launches. Merges retain evidence/deadlines.
- [ ] Each submission expires at the earliest approved deadline. Follow-ups, retries, reopen and merges never extend it. D192 erases identifying unresolved evidence and audit copies.

**Decisions needed**

Product behavior is confirmed. Named delivery evidence remains due. Record a newly discovered missing value against T07.06 before dependent implementation.

### T07.07 - QR codes

[Implementation issue](issues/07-qr-codes.md). Source scope and original requirement identifiers remain in that issue and the source ticket.

**Ticket asks for**

- QR generation with `node-qrcode` for the page URL and for each link's short URL, as SVG and PNG, with size and error correction from config.
- The encoded URL can include a source parameter such as `?src=qr` so scans are counted as the QR source (ANL-04).
- Dashboard buttons: download page QR in the page header, download link QR in the link inspector.
- Cached generation and a limit on size options.

**Current state**

Use the verified upstream inventory in section 3. Public-path acceptance for this slice remains open. Recheck at pickup.

**Settled decisions and remaining work**

Offer black-on-white SVG and PNG, no logos, M error correction and at least four modules of quiet zone. PNG presets are 256, 512 (default) and 1,024 px. Render whole-pixel modules and pad with white to the exact dimensions. Values belong in config. Encode profile URLs or stable link short URLs with src=qr. Normalize the tag out of HTML cache keys while preserving attribution. Independently decode every PNG preset and rasterized SVG for both URL types, including maximum payloads and the exact source tag. Test attribution on actual cache hits.

**Acceptance and tests**

- [ ] Independently decode both URL types at every PNG preset and rasterized SVG, including maximum payloads and exact src=qr.
- [ ] Whole-pixel modules, quiet-zone minimum, M correction, black/white output, padding and default 512 selection pass.
- [ ] Real tagged/untagged cache paths share HTML while retaining QR attribution.

**Decisions needed**

Product behavior is confirmed. Named delivery evidence remains due. Record a newly discovered missing value against T07.07 before dependent implementation.

### T07.08 - SEO settings

[Implementation issue](issues/08-seo-settings.md). Source scope and original requirement identifiers remain in that issue and the source ticket.

**Ticket asks for**

- Page SEO fields: title, description, social preview image (upload or the auto share image), and a no-index toggle.
- Meta in the public page: title, description, canonical URL, Open Graph, Twitter card, robots (noindex when set), `lang`, and structured data for a person or page.
- Editor panel with a live search result and social card preview.
- Defaults generated from the page content when fields are empty.

**Current state**

Use the verified upstream inventory in section 3. Public-path acceptance for this slice remains open. Recheck at pickup.

**Settled decisions and remaining work**

Offer the creator a search visibility choice at first Publish, with noindex as the fallback default. Public noindex profiles remain accessible and serve the directive in their HTML. Apply public metadata changes through Publish and purge affected HTML/sitemap. Use clean /@slug canonicals for indexable profiles. Include only public indexable profiles in the creator sitemap. Omit unsupported structured-data claims. Search opt-out depends on crawler recrawl and does not make a URL private.

**Acceptance and tests**

- [ ] First-publish noindex fallback, explicit opt-in, opt-out and re-enable produce correct live head metadata.
- [ ] Draft SEO edits remain unpublished until successful Publish. Public noindex HTML remains accessible with a readable directive.
- [ ] Clean canonical, lang/social tags, supported structured data and sitemap membership follow approved publication state.

**Decisions needed**

Product behavior is confirmed. Named delivery evidence remains due. Record a newly discovered missing value against T07.08 before dependent implementation.

### T07.09 - Share images

[Implementation issue](issues/09-share-images.md). Source scope and original requirement identifiers remain in that issue and the source ticket.

**Ticket asks for**

- A job on Render that builds the image at publish: Satori lays out an SVG from a template (page title, avatar, theme colors), resvg renders 1200 by 630 PNG.
- Fonts bundled with the job, including scripts such as Devanagari.
- Stored in R2 at `og/{slug}.png`, served cached, regenerated on each publish.
- Fallbacks when the avatar is missing, the title is long, or rendering fails (the previous image stays).

**Current state**

Use the verified upstream inventory in section 3. Public-path acceptance for this slice remains open. Recheck at pickup.

**Settled decisions and remaining work**

Do not hold Publish for image generation. Prefer the published creator-selected image, then the last successful generated image, then approved site.assets.defaultOgImage. If that config is null, omit image metadata until generation succeeds. A result may update only its active immutable publication. Refresh metadata and purge cached HTML when it arrives. Older jobs cannot replace the active image. Keep the established 1200x630, R2 and Devanagari requirements. Test first publication with/without fallback and failed/late jobs.

**Acceptance and tests**

- [ ] Satori/resvg renders 1200x630 PNG with missing avatar, long titles and Devanagari using reviewed fixtures.
- [ ] Publishing completes before generation. Selected/previous/configured/null fallback precedence is correct.
- [ ] Older jobs cannot replace a newer active image. Active completion updates metadata and purges HTML. Retry and R2 failures preserve usable state.

**Decisions needed**

Product behavior is confirmed. Named delivery evidence remains due. Record a newly discovered missing value against T07.09 before dependent implementation.

### T07.10 - Sitemap and robots

[Implementation issue](issues/10-sitemap-and-robots.md). Source scope and original requirement identifiers remain in that issue and the source ticket.

**Ticket asks for**

- Blog entries are added to the sitemap index when T05.13 ships. Until then the index lists the marketing pages that exist.
- Marketing and blog URLs in a build-time sitemap index using `@astrojs/sitemap`.
- A Worker route `/sitemap-creators.xml` listing published, indexable, non-suspended creator pages from the database through the API, paginated at the protocol limit, edge cached, and purged on publish.
- `robots.txt`: allow public pages, disallow the dashboard and API paths, and reference the sitemap index.
- `lastmod` from the publish time.

**Current state**

Use the verified upstream inventory in section 3. Public-path acceptance for this slice remains open. Recheck at pickup.

**Settled decisions and remaining work**

List only public indexable creator profiles at clean /@slug URLs. Search visibility defaults to noindex unless chosen otherwise. Update asynchronously after publication, retry/alert failures and purge on indexing or lifecycle changes. Preserve protocol-limit pagination and existing marketing/blog index behavior. Test first publish in both search states and lifecycle removal.

**Acceptance and tests**

- [ ] Real published projections include only public indexable profiles, with protocol-limit pagination, canonical URLs and publish-time lastmod.
- [ ] Publish/indexing/lifecycle changes update and invalidate the sitemap asynchronously with retry/alert evidence.
- [ ] Marketing/blog index and robots references remain valid without invented feature routes.

**Decisions needed**

Product behavior is confirmed. Named delivery evidence remains due. Record a newly discovered missing value against T07.10 before dependent implementation.

### T07.11 - Public states, compatibility and performance

[Implementation issue](issues/11-public-states-compatibility-and-performance.md). Source scope and original requirement identifiers remain in that issue and the source ticket.

**Ticket asks for**

- Responses for unpublished, suspended, locked (subscription lapsed), deleted, and unknown slugs, using the neutral utility template. Status codes decided (404 or 410) and `noindex` for non-public states.
- In-app browser compatibility: Instagram, TikTok, and YouTube in-app browsers (tests by user agent emulation and a manual device checklist).
- Speed budget enforcement: LCP within 2.5 seconds for 75 percent of visits on a mid-range Android phone, the JavaScript budget in config, and a CI check on a sample page.
- Hotlinking protection and abuse limits for preview endpoints.

**Current state**

Use the verified upstream inventory in section 3. Public-path acceptance for this slice remains open. Recheck at pickup.

**Settled decisions and remaining work**

Apply the five-minute verified-public HTML bound and immediate purge attempts to lifecycle changes. Preserve established generic 404/noindex behavior for confirmed non-public states. Retain WCAG 2.2 AA, keyboard/focus/reduced-motion requirements, p75 LCP <=2.5 seconds on mid-range Android including the first published profile, CI performance evidence, and real Instagram/TikTok/YouTube iOS and Android evidence. User-agent emulation alone is insufficient. Password/age gates, pixels, source-dependent variants and campaign builder are deferred to separately approved tickets. Ordinary src/UTM and QR attribution remain core.

**Acceptance and tests**

- [ ] Real HTTP lifecycle states, expired public permission and unavailable checks produce approved generic status/noindex content.
- [ ] Production output and first published profile meet configured budgets and p75 LCP <=2.5s on the approved Android measurement.
- [ ] Real Instagram/TikTok/YouTube on iOS/Android have tester/build/device/app evidence. UA emulation cannot close this criterion.
- [ ] Keyboard, focus, labels, reduced motion, WCAG 2.2 AA and enlarged-text reflow pass through actual routes.

**Decisions needed**

Product behavior is confirmed. Named delivery evidence remains due. Record a newly discovered missing value against T07.11 before dependent implementation.

## 6. Implementation Decisions

### 6.1 Inherited pins

Node 26, pnpm 12.8.1, oRPC/Zod, Fastify-only Postgres, generated migrations, scoped queries, config/messages, AppError and sanctioned security/fetch/Messaging remain mandatory. D112-D113 govern click buffering. D191/D192 govern lifecycle/deletion. D223 governs assets, D235 destination authoring and D241 real paid/unpaid Publish.

### 6.2 Settled decisions with action

Section 5 states the approved policy and acceptance seams. Later creator-timezone, identity expiry, per-event attribution and evidence-retention decisions supersede earlier proposals. Custom domains remain deferred by D115.

### 6.3 Engineering shapes

Extend existing deep modules through root exports. Keep public read projections distinct from authenticated authoring. Fence delayed work by immutable operation/revision identity. Freeze reporting bucket timezone/boundaries at actual instants. Separate submission retry identity from explicit follow-up case references. Extend guarded traversal for per-hop evidence/robots while preserving DNS pinning and shared budgets.

Coordinate T07.02/T07.03 and T14 collection contracts before runtime integration. Historical circular dependencies are a joint contract handoff. Real endpoints/collectors ship with clients that call them. Keep each landing independently verifiable.

## 7. Testing Decisions

### 7.1 Good tests

Read the Testing skill. Derive behavior from approved requirements and write a red regression at the highest real seam before implementation. Use Vitest, fast-check for rule-heavy logic, real Postgres for db/ownership/transaction behavior, and Playwright for flows. Only third parties unavailable in CI may use MSW. Avoid internal mocks and fake production endpoints. Exercise bounds, refusals, concurrency, retry idempotency and state after failure. Use strict TypeScript and package-root imports. Apply existing mutation gates to changed security/auth/permissions/deletion/rate-limit code and report scores/survivors/disables. Local fixtures cannot establish deployed cache, provider capacity, backup erasure or real-device proof.

### 7.2 Seams

Actual HTTP/RPC publication, public reads, redirects and reporting backed by real Postgres are the primary seams. Add pure/property tests for bucket, URL and state rules. Production artifacts and deployed/device observations close their owning gates.

### 7.3 Modules under test

API public services/jobs, db helpers/migrations, contract schemas, config invariants, security traversal/identity, public renderer, Astro routes and named creator/operator controls.

### 7.4 Prior art

Reuse cache/purge helpers, existing page handlers, shared renderer/handoffs and test-owned Playwright fixture servers.

### 7.5 Fixture boundaries

Keep fixtures outside production routes. Do not widen approved test doubles or weaken gate exclusions. Follow D63 when a test fails.

### 7.6 Release evidence

Local tests cannot establish real Cloudflare cache rules, provider capacity/cost, backup erasure, actual app compatibility or human visual approval. Keep each proof open until observed.

## 8. Execution order

1. Verify baseline and upstream contracts. Begin provider qualification and required provisioning alongside independently buildable work.
2. Coordinate snapshot, link identity, eligibility and collection contracts. Generate db changes from packages/db.
3. Deliver qualified safety, ordered activation, the real public route/redirects and the D241 entitled/unsubscribed flow in green vertical slices.
4. Add guarded optional previews, QR, SEO, active-version images and sitemap behavior.
5. Bring forward minimum authorized review, retention and erasure before visitor-report intake.
6. Complete cache/failure/device/performance/restore evidence, applicable mutation/review and the final full gate.

## 9. Definition of Done

- [ ] Every source slice and its individual acceptance list is complete.
- [ ] D241, publication ordering, safety, cache-age and redirect-lifecycle proofs pass.
- [ ] Provider qualification, consent where applicable, erasure restore and operational moderation are evidenced.
- [ ] QR, metadata, sitemap, accessibility, budgets and actual-device acceptance pass.
- [ ] Package docs, reviews and applicable mutation gates are complete.
- [ ] pnpm verify passes and the report identifies unavailable external proof.

## 10. Out of Scope

Specs 6/8 own authoring/customization, Spec 14 owns full creator reporting, and Spec 15 owns broader admin/legal policy. Include the named real collection and minimum moderation integrations. Custom domains, block_viewed, session/funnel linkage, campaign builder, password/age gates, pixels and source variants require separate approved owning designs.

## 11. Further Notes

### 11.1 Conflicts and rulings

Five-minute verified permission replaces renewable long HTML caching. Visibility signals replace request-only view counting. Publish governs target edits. Reporting-timezone buckets supersede proposed UTC buckets prospectively. Anonymous durable events cannot retain visitor identifiers. D192 overrides identifying moderation retention. Primary-provider list freshness differs from supplemental-feed freshness.

### 11.2 Traps

A cache HIT proves no browser visibility. Destroying a key does not remove stored matching hashes. Accepted purge transport alone does not prove full Publish success. IP cannot establish report issue identity. User-agent emulation does not prove real-app compatibility.

### Fixture verification baseline

The pre-handoff browser run exposed shared fixed-port collisions with another checkout. In the original splashh checkout, the test harness was repaired to assign run-specific loopback origins, with real child-process regressions for concurrent ownership and worker inheritance. That harness repair is separate from this documentation transfer. On 2026-12-22, `pnpm verify` passed all thirteen stages, including 1,888 unit tests and 355 browser checks, with 10 existing browser cases skipped. The isolation regression was first observed failing with EADDRINUSE under the former fixed-port policy, then passed with separate live servers and inherited worker origins. No external services were faked in those new regressions. Mutation testing was not run for the test-harness/configuration change. These historical results apply to the original checkout and do not establish the current ben-main worktree gate. Spec 7 implementation checklists and provider/deployment/device release proofs remain open.

### 11.3 Open delivery items

Qualify the provider against commercial/privacy/coverage/cost/capacity and recovery requirements. Resolve O-S6-02 consent before provider-frame wiring. Verify actual backup/replica expiry and run the after-expiry restore drill. Supply operational moderation before intake. Attach deployed cache/performance/device evidence. Record any newly missing product value with the blocked ticket.

## 12. Handoff

Start with current inventory and each issue's dependencies. Build one real vertical slice at a time. Finish when all eleven checklists, cross-owner handoffs and release proofs pass. Keep the confirmed design intact and append the required final report to each issue.
