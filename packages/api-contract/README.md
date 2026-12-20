# `@saas/api-contract`

The oRPC + Zod contract shared by the API and both clients.

One object describes every route: method, path, request schema, response schemas. `apps/api` implements it; `apps/web` and `apps/marketing` consume it.

## Status

Implemented for M0 (`system.info`), Spec 4 (`auth.*`, `account.*`, `slug.*`, `onboarding.*`), Spec 6's versioned page document contract (`lib/page-document.ts`: draft, publish, future-version and union entry schemas plus the shared block, Link field, destination and visual validators, T06.01/D233–D235), the typed Spec 7 Link handoff (`lib/link-handoff.ts`: tracked web redirect handoff versus direct email/phone handoff, T06.05/D235), and the Spec 6 pages management contract (`lib/pages-management.ts`: `pages.list` with search and cursor batches, `pages.create`, `pages.renameTitle`, `pages.duplicate` and `pages.delete` behind the typed slug confirmation, plus the onboarding claim that now carries the page title with the slug atomically, T06.02/D234/D212). T06.07 adds the pure D236 provider share-URL parser (`lib/provider-embeds.ts`) and the typed public-host embed handoff (`lib/embed-handoff.ts`). `stub: false`.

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
phone destinations stay direct and untracked. `embedBlockHandoff` turns a
publish-complete Video or Music block into the typed public-host handoff
(`kind`, `blockId`, `provider`, `canonicalUrl`, `embedUrl`, `frameOrigin`,
`activation: "visitor-action-and-consent"`, `networkBeforeActivation:
"none"`), re-parsing the canonical URL and checking the provider, official
embed URL and frame origin (D20, D224, D236).

## Entry points

| Export path          | File       |
| -------------------- | ---------- |
| `@saas/api-contract` | `index.ts` |

## Config keys

None. This package reads no environment variables; its page document bounds
are product limits imported from `@saas/config/limits`.
