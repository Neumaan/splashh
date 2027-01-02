# `@saas/api-contract`

The oRPC + Zod contract shared by the API and both clients.

One object describes every route: method, path, request schema, response schemas. `apps/api` implements it; `apps/web` and `apps/marketing` consume it.

## Status

Implemented for M0 (`system.info`), Spec 4 (`auth.*`, `account.*`, `slug.*`, `onboarding.*`), Spec 6's versioned page document contract (`lib/page-document.ts`: draft, publish, future-version and union entry schemas plus the shared block, Link field, destination and visual validators, T06.01/D233–D235), the typed Spec 7 Link handoff (`lib/link-handoff.ts`: tracked web redirect handoff versus direct email/phone handoff, T06.05/D235), the pure D236 provider share-URL parser (`lib/provider-embeds.ts`) and typed public-host embed handoff (`lib/embed-handoff.ts`, T06.07), the Spec 6 pages management contract (`lib/pages-management.ts`: `pages.list` with search and cursor batches, `pages.create`, `pages.renameTitle`, `pages.duplicate` and `pages.delete` behind the typed slug confirmation, plus the onboarding claim that now carries the page title with the slug atomically, T06.02/D234/D212), the T06.03 draft backup procedures (`pages.getDraft`, `pages.saveDraft`) carrying validated draft JSON and the last confirmed etag with explicit conflict/unavailable outcomes (D231, D232), T06.06 refinements to the content block contract for Header, Text, Divider, Image and Social icons (`imageRoleSchema`, `imageCropSchema`, the image alt policy, normalized email/phone destinations and the tolerant draft/publish split for social items), T06.09's per-type `blockDraftSchemas` and `blockPublishSchemas` registration maps for the editor registry while keeping growth types out of v1, the T06.10 D237 schedule and visibility rules (`lib/schedule.ts`: `parseScheduleInstant`, `formatScheduleForZone`, `isValidTimeZone`; preserved creator `timeZone`, start-inclusive/end-exclusive UTC windows, rejected reversed or zero-duration windows and expired windows kept editable), the T06.12 shared publish-review contract (`lib/publish-review.ts`: `collectPublishReviewIssues`, `collectBlockPublishReadinessIssues`, `collectAssetReferences`, the field-linked issue vocabulary, and the `pages.reviewPublish` readiness procedure, D231–D233, D237–D238), the T06.13 page-profile contract (`pageProfileSchema`, `pageProfileDraftSchema`: required trimmed 80-character public display name at publish, optional immutable avatar asset reference, plain-text bio up to `limits.text.bio`, and the independent ordered profile link list capped by `limits.content.linksPerPlacement`), and the Spec 6 image media contract (`lib/media.ts`: `media.list`, `media.initUpload`, `media.confirmUpload`, `media.get`, `media.previewAccess`, `media.replacePlacements`, `media.delete`, `media.holds.acquire` and `media.holds.release`, with `kind: "image" | "avatar"`, strict bounds from `limits.media`, D228/D234/D238–D240), and the Spec 7 T07.02 publication contract (`pages.publish`, `pages.publication`, `pages.retryPublish`, `pages.unpublish`, with outcomes `noop`/`publishing`/`published`/`queued`/`blocked`/`failed`/`stale`/`already_published`, per-step state, per-destination safety refusals and result-aware purge outcomes `sent`/`disabled`/`failed`), and the Spec 7 T07.04 link-preview contract (`lib/links.ts`: `links.preview` with an HTTPS destination and `automatic`/`refresh` mode returning a separate `ready`/`unavailable` suggestion with an optional asset-backed image, never writing manual fields), and the Spec 8 T08.01 theme contract: the optional complete `theme` inside the strict v1 draft/publish documents (`lib/theme.ts` appearance values per light/dark variant with the palette roles, typography, finite controls, decoration opt-ins and backdrop kinds; the declared mode; block-type defaults keyed by the registered catalog; section/block override homes), the private named theme snapshot procedures (`lib/themes.ts`: `themes.list`/`get`/`save`/`delete` with the explicit `name_taken` outcome for Replace or Save as new), and theme image-backdrop asset collection in `collectAssetReferences` so an unready referenced asset blocks Publish (D228), plus the Spec 8 T08.02 scene contract (`sceneSchema` in `lib/theme.ts`): the optional page-level timing policy — a locked scene with its creator-selected `day`/`night` phase, or a visitor-local scene following the visitor clock — carried on the strict v1 draft/publish documents next to the theme., and the Spec 8 T08.04 layout-kind refinements on the section contract (`lib/page-document.ts`: per-kind child compatibility from `@saas/config/sections`, the banner's exactly-one-child rule and the grid/cards `columns` slot bounded by `sectionColumnCounts`), . `stub: false`.

Object schemas use `z.strictObject`, never `z.object`: unknown keys are rejected rather than stripped. `tests/strict-objects.test.ts` fails on a loose object, and `dependency-cruiser` keeps Node core modules out of the bundle. The single sanctioned `z.looseObject` is `futurePageDocumentSchema`, which preserves unknown future versions verbatim (D233).

Relations go in refs, identity goes in brands:

```ts
const email = z.email().brand<"Email">();

const window = z
  .strictObject({
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
  })
  .refine(({ startsAt, endsAt }) => startsAt < endsAt, {
    message: "endsAt must be after startsAt",
  });
```

`.brand<"...">()` changes the TypeScript type only; the parse and refinement still run at the boundary. Never cast a bare string to a branded type.

## Boundary

- No database imports and no server-only code: the SPA bundles this package.
- Exported as source, no build step (D8).
- The only channel types cross the API boundary through.

The browser-safe contract: `system.info` returns `{ version, commit }`, the
`AppClient` shape and the closed `ErrorCode` union. No Node or Fastify import.

## Page document contract

`pageDocumentSchema` is the persistence/transport entry point: the union of the
strict v1 draft and the future-version schema. Draft and publish schemas share
their field validators; publish adds completeness (a required public display
name, complete block data, zero body blocks allowed). Every bound comes from
`@saas/config/limits` (`limits.content.*`, `limits.blocksPerPage`,
`limits.text.*`), and documents are capped at `limits.content.documentJsonKib`
KiB of UTF-8 JSON excluding the request envelope. The eight M1 block types are
`link`, `header`, `text`, `divider`, `image`, `social-icons`, `video` and
`music`; the shared `linkDestinationSchema` accepts absolute https/http URLs
without embedded credentials, single-recipient `mailto:` and normalized
`tel:+1234567890123` destinations (D235). `linkDestinationKind` classifies a
valid destination as `web`, `email` or `phone`. A Link block requires `title`
and `destination` at publish, allows one curated `icon` from
`@saas/config/link-visuals` or one ready `thumbnailAssetId` (never both,
refined in draft and publish), and defaults `highlight` and `openInNewTab` off;
`openInNewTab` is rejected unless the destination is a web URL. Image blocks
accept an optional shared `destination` and inline text links use the same
destination validator. Video and Music blocks carry only a `url` validated by
`videoShareUrlSchema` / `musicShareUrlSchema`. `parseProviderShareUrl` reads
the `@saas/config/provider-embeds` allow-list, accepts only exact D236 HTTPS
hosts and share paths, rejects raw iframe HTML, credentials, explicit ports,
fragments, duplicate required query values and unsupported paths, strips
tracking parameters and playlist context, preserves Vimeo's privacy hash and
Apple Music's album track selector, and derives only official iframe URLs with
no provider request. `linkBlockHandoff` turns a publish-complete Link block
into the typed Spec 7 handoff: web destinations carry a redirect identity,
required link check, optional unfurl and link short URL QR, while email and
phone destinations stay direct and untracked. Named social networks restrict
that destination to the hosts and address kinds in `@saas/config/social`
(`socialNetworkPolicy`, D235); email and phone inputs normalize to
`mailto:`/`tel:+` through `normalizeEmailDestination` and
`normalizePhoneDestination`. Image placements carry an explicit
`meaningful`/`decorative` role, per-placement crop ratio with optional focal
point, caption and optional link destination; a meaningful image without alt
stays a valid draft and fails Publish, while a decorative image stores
`alt: ""` (D238).

Block visibility is the D237 envelope: `hidden` and `pinned` default false, an
optional UTC `startsAt`/`endsAt` window is start-inclusive and end-exclusive,
and optional `timeZone` preserves the creator's original trimmed IANA zone
spelling. A reversed or zero-duration window is rejected in both draft and
publish; expired windows stay valid so drafts remain editable, and changing the
account time zone never shifts stored instants. `parseScheduleInstant` converts
an explicit `Z`/offset timestamp or a creator-zone local date-time to a
canonical UTC instant while returning the preserved zone; invalid input and
invalid/offset zone identifiers return `invalid`, DST gaps return `nonexistent`
and DST overlaps return `ambiguous` until the caller supplies an explicit
offset. `formatScheduleForZone` renders a stored instant as the creator-zone
`YYYY-MM-DDTHH:mm` editing value, adding `:ss` and `.SSS` only when the stored
instant has sub-minute precision, and leaving unparseable input unchanged. The
schedule input and creator-zone identifier caps live in
`limits.schedule` (`@saas/config/limits`).

`embedBlockHandoff` turns a publish-complete Video or Music block into the typed public-host handoff (`kind`, `blockId`, `provider`, `canonicalUrl`, `embedUrl`, `frameOrigin`, `activation: "visitor-action-and-consent"`, `networkBeforeActivation: "none"`), re-parsing the canonical URL and checking the provider, official embed URL and frame origin (D20, D224, D236).

## Media contract

`lib/media.ts` defines the T06.11 owner-scoped image media surface and exports
its schemas and types. Every bound is read from `@saas/config/limits`
(`limits.media.*`, `limits.uploads.*`, `limits.content.imageAlt` and
`imageCaption`), including the 5 MiB image byte cap exposed as
`MAX_MEDIA_IMAGE_BYTES`. Asset kinds are `image` and `avatar`; statuses are
`processing`, `ready` and `failed`; holds carry `scopeKind` (`working_copy` or
`page`), a page association (`pageId`, required for working-copy holds and
matching `scopeId` for page holds), and the owner-facing release is explicit
`discarded` with the asset's exact filename as `confirmFilename`; filters are
`all`, `images` and `unused`. Preview access returns only short-lived signed
variant URLs, replacement targets explicit draft placements, and every
procedure declares the shared error map (D132).

## Page profile contract (T06.13, D234, D235, D238)

The page document carries one fixed `profile` region separate from the internal
page title and private account details. `pageProfileSchema` is the publish
shape: `displayName` is required, trimmed and bounded by
`limits.content.displayName`, `bio` is optional plain text bounded by
`limits.text.bio`, `avatarAssetId` is an optional ready-asset UUID validated by
`blockAssetIdSchema`, and `links` is the independent ordered list of
`socialItemSchema` entries (named-network URLs, normalized `mailto:`/`tel:+`
destinations) capped by `limits.content.linksPerPlacement`.
`pageProfileDraftSchema` makes every field optional with the same field
validators, using `socialItemDraftSchema` for partially typed links. Profile
validation is shared by draft and publish, so a present value always satisfies
the publish bound, and the profile contract never includes the internal page
title, account email or sender address.

## Public page contract (T07.01)

`lib/public-page.ts` is the strict public boundary between the API and the
marketing profile host. `publicPageReadInputSchema` accepts only `{ slug }`
validated by `publicPageSlugSchema` (trim, length bound and reserved/invalid
slug rules from `@saas/config/routes`). `publicPageSnapshotSchema` is a strict
object with exactly `slug`, ISO `publishedAt` and the publish document, so
owner ids, dashboard title, draft state and extra fields fail closed as not
found. `publicPageViewInputSchema` is the narrow beacon envelope `{ slug,
source }` with `source` bounded by `limits.publicBeacon.maxSourceChars`, and
`publicPageViewAcceptedSchema` is the strict `{ accepted: true }`
acknowledgement. Collection, deduplication, visitor identity/HMAC and timezone
buckets remain explicitly open for T14.05.

## Publish review contract (T06.12)

`lib/publish-review.ts` is the one readiness authority shared by the editor's
validate-and-review surface and the server's binding publish validation.
`collectPublishReviewIssues(document)` classifies every field-level issue —
`structural`, `incomplete-input`, `destination`, `schedule` (plus the
server-only `asset` and the client-only `pending-input` kinds) — and links
each to its block and field. Because draft and publish share their field
validators (D233), a present value that violates one fails the draft schema
first and is classified through the same vocabulary, while only absent
creator-facing values are publish-completeness issues. `collectAssetReferences`
lists the page-profile avatar `profile.avatarAssetId` (with `blockId: null`),
Image `data.assetId` and Link `data.thumbnailAssetId` references the server
must revalidate for readiness and ownership at Publish (D228, D238, T06.13).
`pages.reviewPublish` carries the current working state — the valid last local
edit before its next backup, per D231 — and returns `{ status, issues }`;
the real Publish workflow (T08.09, D241) consumes this contract and adds the
T13.01 entitlement gate. Public link safety stays with Spec 7, and a refused
review is read-only: the draft, working copy and backup stay intact.

## Block registration boundary (T06.09, D229)

The eight M1 block types are the only entries in both `blockDraftSchemas` and
`blockPublishSchemas`. `blockPublishSchema` is built from those exact per-type
publish schemas, so a type that is missing from the publish map cannot parse
in `pageDocumentV1PublishSchema`; the same strict union rejects unknown types
from v1 drafts. A future owner (Spec 10 Newsletter, Spec 11 Quizzes, Spec 12
Booking, or T06.08 Contact) adds the type to **both** maps only as part of a
complete slice with its editor, inspector, validation, service and public
renderer. Unknown future-version documents carrying those types still pass
`futurePageDocumentSchema` unchanged under D233. The web registry in
`apps/web/src/editor/block-registration.ts` consumes both maps as its schema
and validation requirements; tests cover per-type map parity, unsupported type
rejection at the v1 contract seam and future-version preservation.

## Link preview contract (T07.04)

`lib/links.ts` defines the optional metadata preview surface `links.preview`. Its
strict input carries a trimmed destination bounded by
`limits.content.destinationChars` and a mode of `automatic` (creator committed a
valid eligible HTTPS URL) or `refresh` (explicit manual refresh). It also exports
the pure `isEligibleLinkPreviewDestination` HTTPS/credential/port predicate shared
by the dashboard and API so the UI never re-derives URL eligibility. The strict
output returns the same URL, `status: "ready" | "unavailable"`, a nullable title
bounded by `limits.text.linkTitle` and a nullable image
`{ assetId, url, expiresAt }` that points only at a processed, owner-scoped media
asset with a bounded signed URL. The contract is shape only: DNS/address safety,
robots permission, guards, caching, quotas, metadata parsing and image ingestion
live in `apps/api`, and the dashboard keeps suggestions separate from manual
fields.

## Visitor report contract (T07.06)

`lib/abuse-reports.ts` owns the strict public report and operator moderation
schemas and routes. `publicReportTokenSchema` is the server-minted native form
challenge (submission token, timing token, honeypot field, configured report
categories, 2,000-character details bound and 24-hour follow-up window);
`publicReportInputSchema` accepts a limited slug, one configured category,
bounded optional details, optional email, optional page/block/link target,
optional published revision id, separately supplied reported destination,
optional append-only follow-up reference, honeypot and timing token plus
optional Turnstile token. `publicReportAckSchema` returns the receipt id, case
id, follow-up reference, revision status (`verified`/`unknown`) and expiry.
Moderation routes (`moderation.list`, `review`, `reopen`, `merge`, `erase`,
`purgeExpired`) carry strict case/decision shapes with bounded reasons,
`upcomingExpiry` markers, merged case ids and audit decision records without
report evidence copies. All bounds and category/outcome vocabularies come from
`limits.abuseReports`; behaviour (rate limiting, validation, grouping,
enforcement, scrubbing) stays in `apps/api`/`@saas/db`.

## Entry points

| Export path          | File       |
| -------------------- | ---------- |
| `@saas/api-contract` | `index.ts` |

## Config keys

None. This package reads no environment variables; its page document bounds
are product limits imported from `@saas/config/limits`.

Section documents compose with the optional complete theme and scene contracts. Publish review collects both nested child assets and theme/font asset references.
