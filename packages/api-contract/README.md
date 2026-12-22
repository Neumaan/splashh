# `@saas/api-contract`

The oRPC + Zod contract shared by the API and both clients.

One object describes every route: method, path, request schema, response schemas. `apps/api` implements it; `apps/web` and `apps/marketing` consume it.

## Status

Implemented for M0 (`system.info`), Spec 4 (`auth.*`, `account.*`, `slug.*`, `onboarding.*`), Spec 6's versioned page document contract (`lib/page-document.ts`: draft, publish, future-version and union entry schemas plus the shared block and destination validators, T06.01/D233–D235), and the Spec 6 pages management contract (`lib/pages-management.ts`: `pages.list` with search and cursor batches, `pages.create`, `pages.renameTitle`, `pages.duplicate` and `pages.delete` behind the typed slug confirmation, plus the onboarding claim that now carries the page title with the slug atomically, T06.02/D234/D212); and the Spec 6 image media contract (`lib/media.ts`: `media.list`, `media.initUpload`, `media.confirmUpload`, `media.get`, `media.previewAccess`, `media.replacePlacements`, `media.delete`, `media.holds.acquire` and `media.holds.release`, with `kind: "image" | "avatar"`, strict bounds from `limits.media`, and the T06.11 media schemas, D228/D234/D238–D240). `stub: false`.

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
`tel:+1234567890123` destinations (D235). Image block data carries `assetId`,
optional `role` (`meaningful`/`decorative`) with its matching alt rule
(nonblank alt for meaningful, `alt=""` for decorative), optional `caption`, and
optional `crop` (`original`/`1:1`/`4:5`/`16:9` with optional focal point), so
each placement stores its own presentation (D238).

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

## Entry points

| Export path          | File       |
| -------------------- | ---------- |
| `@saas/api-contract` | `index.ts` |

## Config keys

None. This package reads no environment variables; its page document bounds
are product limits imported from `@saas/config/limits`.
