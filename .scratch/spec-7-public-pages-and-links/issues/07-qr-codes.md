# T07.07 - QR codes

Status: closed
Category: enhancement
Blocked by: T07.03, T06.05 and T14.04
Milestone: M1
Source spec: [Spec 7](../spec.md)
Requirements: PGE-05
Source tickets: `docs/saas/phase-one-tickets (2).md`, T07.07
Source decisions: [Confirmed Spec 7](../../stack-reconciliation/decisions_H.md#spec-7-confirmed-design-2026-12-21), with inherited pins in the spec
Architecture: [Public delivery](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

1. Working decisions in `.scratch/stack-reconciliation/decisions_H.md` control, especially Spec 7 confirmed design (2026-12-21).
2. `docs/ARCHITECTURE.md` controls architecture subject to newer decisions.
3. `docs/saas/` supplies remaining source requirements.
4. This spec and its issues describe work and never override those sources. Record missing decisions with the blocked ticket before dependent work.

## What to build

Deliver T07.07 through its normal real entry points as one reviewable implementation slice. Integrate named upstream/owning services and preserve the complete confirmed behavior below.

## Why this ticket exists

The public creator route and integrated publication/redirect system still need implementation and acceptance. Existing contracts, renderer and helpers do not establish this slice's full public-path behavior.

## Before you write anything

Read root AGENTS, the working Spec 7 decisions, architecture, this spec and source ticket. Read each touched package/app AGENTS, README and GLOSSARY. Inspect mapped canvas exports for T07.01/06/08/11 and record actual visual review. Record starting SHA, upstream completion and baseline `pnpm verify` under Node 26/pnpm 12.8.1. Preserve existing changes. Readiness describes complete requirements and does not waive the listed dependencies.

## What is already done

| Verified seam at 0819398, 2026-12-21                                | Implementation consequence                                                                                    |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| API contract page-document.ts, link-handoff.ts and embed-handoff.ts | Reuse strict document contracts, stable link identity and broad draft acceptance.                             |
| packages/page-renderer/index.ts                                     | Reuse PageRenderer, BlockContent and visibility helpers via public roots.                                     |
| apps/api/src/cache/purge.ts                                         | Reuse cacheKey/purgeProfile. Integrate sent/disabled/failed with full publication completion.                 |
| API page handlers, cache/storage/jobs and db schema/tooling         | Extend actual scoped operations and generated migrations. Verify exact exports at pickup.                     |
| Marketing routes index.astro, 404.astro and 500.astro               | Live creator route and integrated public pipeline remain implementation work.                                 |
| Confirmed Q1-Q46 policy                                             | Product design is settled. Provider, consent, restore and deployed/device evidence are delivery dependencies. |

## What remains

### T07.07 source scope

- QR generation with `node-qrcode` for the page URL and for each link's short URL, as SVG and PNG, with size and error correction from config.
- The encoded URL can include a source parameter such as `?src=qr` so scans are counted as the QR source (ANL-04).
- Dashboard buttons: download page QR in the page header, download link QR in the link inspector.
- Cached generation and a limit on size options.

### Binding confirmed behavior

Offer black-on-white SVG and PNG, no logos, M error correction and at least four modules of quiet zone. PNG presets are 256, 512 (default) and 1,024 px. Render whole-pixel modules and pad with white to the exact dimensions. Values belong in config. Encode profile URLs or stable link short URLs with src=qr. Normalize the tag out of HTML cache keys while preserving attribution. Independently decode every PNG preset and rasterized SVG for both URL types, including maximum payloads and the exact source tag. Test attribution on actual cache hits.

### Cross-cutting

- [x] Implement the behavior through real schemas, scoped queries, jobs, HTTP/RPC operations and UI appropriate to this slice.
- [x] Put approved thresholds in config, deploy settings in typed environment and secrets only in environment. Use messages/Intl for user-facing values.
- [x] Use AppError, owner scopes, approved fetch/security/Messaging entries and root imports. Generate db migrations only in packages/db.
- [x] Update every touched app/package README, AGENTS and GLOSSARY. Clear stub flags only for real accepted behavior.
- [x] Justify dependencies with standard-library/existing-package comparison, cost, maintenance and licence evidence.

## Decisions that bind this ticket

| Source                        | Action                                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| Confirmed Spec 7 policy above | Apply success, refusal, failure, time and retry behavior as recorded.                                    |
| D112-D113                     | Preserve accepted click-buffer flush/loss semantics.                                                     |
| D191-D192                     | Preserve lifecycle and creator-erasure precedence, including identifying moderation copies.              |
| D223                          | Measure complete production assets and beacon wrappers.                                                  |
| D235                          | Broad editable drafts coexist with narrower HTTPS/443 publication inspection. Contact links stay direct. |
| D241                          | Preserve real paid/unpaid publication proof with T08.09 and actual billing evaluator.                    |
| Root rules                    | Config/messages, sanctioned module boundaries, real data, generated migrations and full gate apply.      |

## Acceptance criteria

- [x] Independently decode both URL types at every PNG preset and rasterized SVG, including maximum payloads and exact src=qr.
- [x] Whole-pixel modules, quiet-zone minimum, M correction, black/white output, padding and default 512 selection pass.
- [x] Real tagged/untagged cache paths share HTML while retaining QR attribution.
- [x] All confirmed behavior above is true through the actual entry points.
- [ ] Named release evidence is attached and unavailable dependencies are explicitly open.
- [ ] `pnpm verify` passes and applicable mutation gates hold.

## Test requirements

Read the Testing skill. Derive behavior from approved requirements and write a red regression at the highest real seam before implementation. Use Vitest, fast-check for rule-heavy logic, real Postgres for db/ownership/transaction behavior, and Playwright for flows. Only third parties unavailable in CI may use MSW. Avoid internal mocks and fake production endpoints. Exercise bounds, refusals, concurrency, retry idempotency and state after failure. Use strict TypeScript and package-root imports. Apply existing mutation gates to changed security/auth/permissions/deletion/rate-limit code and report scores/survivors/disables. Local fixtures cannot establish deployed cache, provider capacity, backup erasure or real-device proof.

The acceptance list identifies this slice's public seams and regressions. Follow the source tests where the approved policy is silent.

## Execution order

1. Verify dependencies/current exports and baseline.
2. Coordinate the shared contract, then build vertical red/green slices from the acceptance list.
3. Exercise normal and failure entry points, review rendered states where applicable and complete required proof.
4. Run applicable mutation and standards/spec review. Resolve findings and finish with `pnpm verify`.
5. Append the report below and leave unfulfilled release evidence explicitly open.

## Definition of Done

Every acceptance item is true, required proof/review is attached, package docs are current and the gate passes. An unexecuted deployed/device test or unprovisioned dependency cannot be marked accepted.

## Final report format

1. Delivered behavior and entry points.
2. Context read, starting SHA and baseline.
3. Behaviors tested and real seams.
4. Untested behavior with reasons.
5. Assumptions and recorded decisions.
6. Third-party fakes and limits.
7. Mutation scores, survivors and disables.
8. Exact commands and outcomes.
9. Standards/spec review findings and resolutions.
10. Approved deviations.
11. Open release dependencies and evidence links.

## Out of scope

Specs 6/8 own authoring/customization, Spec 14 owns full creator reporting, and Spec 15 owns broader admin/legal policy. Include the named real collection and minimum moderation integrations. Custom domains, block_viewed, session/funnel linkage, campaign builder, password/age gates, pixels and source variants require separate approved owning designs.

## Comments

Created from the owner-confirmed Q1-Q46 design on 2026-12-21. Implementation and acceptance remain open.

**Owner completion decision (2026-12-26).** The T07.07 implementation slice is accepted as **code-complete with release acceptance open**, matching the T07.01/T07.03/T07.04/T07.05 closure pattern. `Status: closed` records implementation closure only; the two unchecked acceptance items above (named deployed/device release evidence and the full `pnpm verify` plus mutation gate record) remain explicitly open. The implementation was already integrated on `spec-7` in `187ba04` (implementer commit `e1895fe`, based on `67c8893`); this closure pass changed no production behavior, fixed the stale workspace test expectations to the integrated T07.04/T07.07 behavior, added an actual marketing cache-handler cache-hit attribution test, and recorded the review/residual items below.

### Final report - T07.07 QR codes (branch `spec7/t0707`, integrated `187ba04`)

**1. Delivered behavior and entry points.**

- **Config (`@saas/config`).** `packages/config/qr.ts` (`@saas/config/qr`) owns the confirmed QR policy: black-on-white SVG/PNG, no logos, error correction M, four-module quiet zone, PNG presets 256/512/1024 with 512 default (PNG default format), SVG namespace, and source parameter `src=qr`. `limits.qr` (`packages/config/limits.ts`, `packages/config/lib/types.ts`) owns bounded payload/output/filename/cache limits. `packages/config/public-cache.ts` normalizes `src`/UTM parameters out of the deploy-versioned public profile HTML cache key while leaving the visitor URL intact for attribution; the API purge key (`apps/api/src/cache/purge.ts`) uses the same normalization.
- **Contract (`@saas/api-contract`).** `packages/api-contract/lib/qr.ts` defines strict `qr.profile` and `qr.link` procedures (`POST /qr/profile`, `POST /qr/link`), optional configured format/size, `qrExportSchema` with bounded base64/output dimensions/filename, and root exports in `packages/api-contract/index.ts`.
- **API (`apps/api`).** `apps/api/src/qr/generator.ts` encodes with `qrcode` at configured M level, renders whole-pixel modules into black/white SVG paths or raw RGB pixels via `sharp`, centers the symbol with white padding to the exact preset, and exposes `generateQr`, `QR_CONTENT_TYPES` and config-driven bounds. `apps/api/src/qr/cache.ts` is a TTL + least-recently-used bounded cache. `apps/api/src/qr/service.ts` builds `https://splashh.me/@{slug}?src=qr` and `https://splashh.me/l/{code}?src=qr` payloads from config, applies default PNG/512, caches generated bytes, and returns the base64 export envelope. `apps/api/src/rpc/qr-handlers.ts` implements owner-authenticated handlers through `requireOwnedDraftTarget` and `findOwnedShortLinkForBlock` (active owner/page/block-scoped link only; `NOT_FOUND` until publish sync creates the stable code), with bounded download filenames; `server.ts`/`index.ts`/`rpc/router.ts`/`rpc/context.ts` wire the service into the real Fastify RPC app.
- **Web (`apps/web`).** `apps/web/src/editor/qr-download.tsx` is the accessible format/size/download dialog with config options, localized labels/numbers, status/error notices, base64 blob conversion and download; `qr-download-port.ts` calls the real owner-authenticated `qr.profile`/`qr.link` client procedures. `workspace-header.tsx` mounts the page QR control in the editor header; `link-block-inspector.tsx` registers the real `LinkFields` plus a web-link-only QR control (email/phone direct links never offer one) and renders publish-first `NOT_FOUND` guidance. `editor-workspace.tsx`, `block-inspector.tsx`, `block-registration.ts` and `link-fields.tsx` carry the port through the editor; `apps/web/src/messages/en.json` owns all labels.
- **Docs and decisions.** README/AGENTS/GLOSSARY were updated in every touched package/app (`packages/config`, `packages/api-contract`, `packages/db`, `apps/api`, `apps/web`); `.scratch/stack-reconciliation/decisions_H.md` records T07.07 open delivery dependencies and dependency intake.

**2. Context read, starting SHA and baseline.**

Read root `AGENTS.md`, `.scratch/stack-reconciliation/decisions_H.md` (confirmed Spec 7 design and T07.07 lines 737-739 / 861-869), `docs/ARCHITECTURE.md` public-delivery/caching paths, `.scratch/spec-7-public-pages-and-links/spec.md`, this ticket, the Testing skill, and README/AGENTS/GLOSSARY for `apps/api`, `apps/web`, `packages/config`, `packages/api-contract` and `packages/db`. The implementer branch `spec7/t0707` started from `67c8893` and committed `e1895fe` (2026-12-26); it was merged into `spec-7` in `187ba04` onto parent `96c4e57`, which already contained T07.01, T07.04, T07.05 and T07.06. Conflict resolution kept the integrated T07.04 link labels/validation copy and T07.05 safety fields. Closure work ran on `spec-7` after `48901a8` on Node v26.15.0 / pnpm 12.8.1. Baseline closure checks found one stale merge-artifact test (pre-T07.04 "Destination URL"/copy expectations in `apps/web/tests/editor-workspace-editing.test.tsx`), formatting drift in pre-existing files, and pre-existing T07.06 lint/knip/duplication failures; the stale test was corrected and passes 13/13, and Prettier was applied to the touched/preexisting formatting files. Full gate outcomes are in section 8.

**3. Behaviors tested and real seams.**

- `packages/config/tests/qr.test.ts` (5 tests), `packages/config/tests/invariants.test.ts` and `packages/config/tests/public-cache.test.ts`: black-on-white SVG/PNG policy, M/quiet-zone minimum 4, ascending bounded presets with default 512, exact `src=qr`, base64/output budget, and cache-key normalization of `src`/UTM.
- `apps/api/tests/qr/generator.test.ts` (5 tests): independent `jsQR` decode after `sharp` rasterization of every PNG preset (256/512/1024) and SVG for profile URL, short-link URL and both maximum payloads, asserting exact decoded string including `src=qr`; full per-pixel geometry checks for black/white only, solid whole-pixel modules, configured quiet zone, centered white padding to exact dimensions, M error-correction format bits, no logo/embedded image; exact SVG dimensions/fills; default PNG 512 and service cache reuse/TTL/LRU keys; refusal of empty/oversized/unsupported format/size.
- `apps/api/tests/qr/cache.test.ts` (4 tests): configured TTL/expiry, LRU eviction ceiling, zero-ceiling behavior, and repeated service renders returning cached bytes and regenerating after expiry.
- `apps/api/tests/qr/qr-handlers.test.ts` (6 tests): real Fastify `buildApp`/inject RPC entry point for authenticated profile and link QR exports; default 512 PNG `src=qr`; explicit SVG/size; stable short-link code for an owned active link; `NOT_FOUND` before publish; owner/page/block scoping and authentication; configured format/size validation. The Postgres query `findOwnedShortLinkForBlock` is covered independently by `packages/db/tests/short-links.db.test.ts` (real Postgres 18 contract).
- Cache attribution: `apps/api/tests/qr/cache-attribution.test.ts` (4 tests) verifies `publicProfileCacheKey`/purge `cacheKey` normalize `src=qr` while preserving source; `apps/marketing/tests/profile-cache.test.ts` (11 tests, including the new closure test) exercises the real marketing `handleProfileCacheRequest` with the deploy-versioned key: tagged miss, untagged hit and tagged hit share one canonical cache entry and the same cached HTML body with one API render, while `e2e/profile.spec.ts` proves the visitor URL's `src=qr` produces beacon attribution `{ slug: "asha", source: "qr" }` on load/reload.
- `apps/web/tests/qr-download.test.tsx` (4 tests): default 512 PNG and every configured size via the injected `QrDownloadPort`, SVG without size override, web-link QR plus publish-first `NOT_FOUND` copy, and no link QR for email/phone destinations. `apps/web/tests/editor-workspace-editing.test.tsx` (13 tests) covers integrated workspace/link inspector expectations.
- `apps/api/tests/contract.test.ts` and `packages/api-contract/tests/links.test.ts` verify contract/router registration and link-handoff QR seams. Targeted unit run: **12 files / 153 tests passed** for `apps/api/tests/qr`, `apps/api/tests/cache/purge.test.ts`, `packages/config/tests/{qr,public-cache,invariants}.test.ts`, `packages/db/tests/short-links.db.test.ts`, `apps/web/tests/{qr-download,editor-workspace-editing}.test.tsx`, `apps/api/tests/contract.test.ts`, `packages/api-contract/tests/links.test.ts`; the new marketing cache test file passes **1 file / 11 tests**.

**4. Untested behavior with reasons.**

- Deployed Cloudflare Workers cache HIT/MISS/`cf-cache-status`/purge accounting and deployed tagged/untagged cache-hit proof: Cloudflare account/deployment is unavailable locally, so local `handleProfileCacheRequest` + in-memory `EdgeCache` and the API key tests are the executable proof; deployed proof remains open (`O-S7-02-04`/T07.01/T07.11).
- Scanning a link QR on the public marketing origin: the configured payload targets `https://splashh.me/l/{code}?src=qr`, while the API owns `/l/{code}` and the marketing `/l/{code}` proxy route is not yet shipped (`O-S7-02-04`/T07.03/T07.11); deployed Publish -> active code -> link QR -> redirect evidence remains open.
- T14.01-T14.04 QR scan reporting: URLs carry `src=qr` and `@saas/config/short-links` classifies the QR source category, but full collection/reporting surfaces are open; no reporting query or analytics event catalog exists yet (also noted under review findings).
- Physical-device camera/print and in-app-browser scanning is unavailable; `jsQR`/`sharp` independent decode covers machine readability, not real cameras/print.
- The QR download dialog is covered by jsdom/React tests at the real component seam rather than a browser Playwright flow; RPC generation is covered through the real Fastify injection seam. No real remote Upstash/Inngest/Cloudflare service was contacted for QR.

**5. Assumptions and recorded decisions.**

Applied the confirmed Spec 7 design (black-on-white SVG/PNG, no logos, M, ≥4-module quiet zone, PNG presets 256/512/1024 default 512, whole-pixel modules with white padding, config-owned values, `src=qr`, cache-key normalization retaining attribution) and D235 contact-links-stay-direct behavior. `limits.qr` (`maxPayloadBytes` 2048, `maxOutputBytes` 524288, `filenameMaxChars` 128, `cacheEntries` 128, `cacheTtlSeconds` 3600) are config-owned implementation safety bounds introduced with the slice; Q1-Q46 does not separately enumerate these numbers (see section 10). Stable link QR resolution is owner/page/block-scoped through the existing T07.03 short-link row and never invents a code before Publish. Cache normalization uses the existing T07.01 public-cache and purge key functions; no deployed-cache behavior was guessed.

**6. Third-party fakes and limits.**

`qrcode` and `sharp` are the real QR encoder and PNG library; `jsQR` is test-only independent decoding proof. API handler route tests use a module mock of `@saas/db` for ownership lookup calls (residual documented in sections 9/10), while the underlying owner-scoped SQL helper is exercised against real Postgres in `packages/db/tests/short-links.db.test.ts`. Web UI tests inject a `QrDownloadPort` test double instead of intercepting network requests; the real API client port is wired in `qr-download-port.ts`. Marketing cache tests use an in-memory `EdgeCache` implementing the same Cache API seam as Cloudflare; no third-party network service is mocked or contacted.

**7. Mutation scores, survivors and disables.**

No Stryker disables or threshold changes were added. `pnpm mutation:config` ran in this closure pass and passed with a final score of **97.99%** (244 killed, 5 survived, 1 error, 250 mutants across 14 files; break threshold 90): `public-cache.ts` scored 96.69% with 5 surviving parameter-ordering mutants, `plans.ts` had 1 error (3 killed), and `headers.ts`, `slug.ts`, `site.ts`, `provider-embeds.ts` scored 100%. `packages/config/qr.ts` is a policy-constant module and produced no mutants in the report. No `apps/api` QR-specific Stryker target exists in the repo; `mutation:security`/`mutation:auth` are unaffected by this slice (no security/auth code changed).

**8. Exact commands and outcomes.**

Run on `spec-7` after `48901a8` on Node v26.15.0 / pnpm 12.8.1 (closure changes uncommitted at verification time; formatting verified on the four closure files with `pnpm exec prettier --check`):

- `pnpm format:check` -> **passed** (all matched files use Prettier code style).
- `pnpm syncpack:lint` -> **passed** (no issues found); `pnpm peers check` -> **passed** (no peer dependency issues).
- `pnpm typecheck` -> **passed, 14/14 tasks**.
- `pnpm lint` -> **passed** (exit 0).
- `pnpm lint:urls` -> **passed** (no hardcoded URLs); `pnpm lint:structural` -> **passed**; `pnpm lint:boundaries` -> **passed** (789 modules, 2990 dependencies).
- `pnpm lint:duplication` -> **passed** (401 files, 0 clones).
- `pnpm knip` -> **passed** (exit 0; 5 pre-existing configuration hints only).
- `pnpm test` -> **3 files failed | 187 passed (190); 5 tests failed | 2415 passed (2420)**, all failures outside T07.07: `tests/deploy-artifacts.test.ts` 2 failures (`.github/workflows/deploy.yml` absent from this checkout), `tests/hooks.test.ts` 2 failures (pre-push `jscpd` hit the then-present T07.06 `packages/db/lib/abuse-reports.ts` clone; the later `pnpm lint:duplication` run was clean after concurrent T07.06 work), `apps/marketing/tests/i18n-astro.test.ts` 1 failure (tracked T07.06 `apps/marketing/src/pages/report.astro` not in its production-page allowlist). All T07.07-related files in the full run passed; targeted QR/config/contract/UI run -> **12 files / 153 tests passed**; marketing cache suite -> **1 file / 11 tests passed**.
- `pnpm build` -> **passed, 3/3 tasks**.
- `pnpm mutation:config` -> **passed, 97.99%** (244 killed, 5 survived, 1 error; break threshold 90).
- `pnpm test:e2e` -> **not run in this closure pass**; full `pnpm verify` is therefore not claimed green because of the pre-existing unrelated test failures listed above.

**9. Standards/spec review findings and resolutions.**

Parallel standards and spec reviews were run against the T07.07 feature diff (`67c8893...e1895fe`) and the integrated tree. Resolutions and accepted residuals:

1. **Stale workspace test expectations** (`editor-workspace-editing.test.tsx` expected pre-T07.04 labels/copy): corrected the three label and two validation-copy assertions to the integrated T07.04/T07.07 behavior; the file now passes 13/13 and the T07.04/T07.07 link inspector contract is preserved.
2. **Attribution was only tested with a local cache model:** added a real `handleProfileCacheRequest` test in `apps/marketing/tests/profile-cache.test.ts` proving tagged/untagged actual local cache hits reuse one canonical entry and identical cached HTML with one API render; `src=qr` attribution remains in the visitor URL and is proven by the profile e2e beacon test. Deployed Cloudflare proof stays open under section 11.
3. **Dependency cost missing from justification:** recorded API-only runtime package cost (~106 KB of JS across 37 package files, no browser bundle impact), test-only `jsqr` cost (~257 KB single module), standard-library/existing-package comparison, maintenance and licences in `decisions_H.md`.
4. **Unapproved numeric `limits.qr` bounds:** the confirmed policy fixes formats/M/quiet zone/presets/source tag but not payload/output/cache ceilings; the existing config-owned implementation bounds are reported as a residual open owner decision (section 10), not silently claimed as approved product policy.
5. **Internal `vi.mock("@saas/db")` in QR handler ownership tests:** retained as the documented residual matching T07.04/T07.05 closure practice; the real owner-scoped database helper is covered by real Postgres in `packages/db/tests/short-links.db.test.ts`, and no fake production endpoint is used.
6. **No QR-download analytics event:** no analytics event catalog/search surface exists yet and T14.01-T14.04 reporting is an open dependency in `decisions_H.md`; no event name was invented. `src=qr` attribution classification is already present.
7. **Duplicate `contentType` enum and filename prefix literals:** reviewed as nit-level single-source polish; `contentType` is the two IANA media types matching configured formats and the filename stems derive from page/link identifiers. No production behavior was changed during the closure pass; left as a follow-up nit (section 10).
8. **`public-cache.ts` scope-creep suspicion:** verified that `packages/config/public-cache.ts` and its permission/header machinery already existed on the integrated parent `96c4e57` from T07.01; the T07.07 integration only adds the normalization coverage in `public-cache.test.ts`. No duplicate T07.01 implementation was introduced by the merge.
9. **`link-fields.tsx` pending-error helper and generator geometry duplication:** the pending-entry error precedence is part of the integrated T07.04 link-field behavior retained by conflict resolution (no QR policy depends on it); the generator geometry assertions intentionally recompute the required quiet-zone/module layout while independent `jsQR` decoding proves the encoded payload. Accepted, no production change.

**10. Approved deviations.**

None approved. Unapproved gaps/residuals for follow-up; none changes the delivered local QR behavior:

- Numeric `limits.qr` ceilings (payload 2048 bytes, output 524288 bytes, filename 128 chars, cache 128 entries / 3600 seconds) are config-owned technical bounds without a separate owner-approved numeric decision; confirm or adjust in a later policy decision if product limits are required.
- Internal `vi.mock("@saas/db")` remains in the API QR handler route tests; real Postgres ownership query coverage is separate.
- QR-download analytics event/reporting remains open with T14.01-T14.04.
- Minor config single-source nit: contract `contentType` enum and download filename prefix literals remain in their owning handler/contract modules.
- Deployed/device release evidence remains open (section 11); full `pnpm verify` is not claimed green in this closure pass because 5 pre-existing tests outside T07.07 fail (missing deploy workflow in checkout, hooks `jscpd` during the run, T07.06 report route allowlist), and `pnpm test:e2e` was not run.

**11. Open release dependencies and evidence links.**

See `.scratch/stack-reconciliation/decisions_H.md#t0707-qr-export-delivery-dependencies-2026-12-25` and the local completion verification addendum below. Open items: T07.01/T07.11 deployed Cloudflare HIT/MISS and purge proof (`O-S7-02-04`); marketing-host `/l/{code}` proxy route for scanned link QR payloads; T07.03/T07.11 deployed Publish -> active short-link code -> link QR -> redirect proof; T14.01-T14.04 QR attribution reporting surfaces; physical-device/print/in-app-browser scanning and T07.11 release evidence; full `pnpm verify`/Playwright gate where pre-existing unrelated failures remain. Local evidence: targeted QR/config/contract/UI suites (section 3), marketing actual cache-hit attribution test, `decisions_H.md` dependency intake with cost evidence, and the commands/outcomes in section 8.
