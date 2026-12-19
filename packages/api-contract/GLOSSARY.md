# Glossary — `@saas/api-contract`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                   | Meaning here                                                                                                                                                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Contract**           | The single typed route surface; `@orpc/contract` procedures with strict Zod input and output.                                                                                                                                              |
| **AppClient**          | The structural client shape the browser imports; no transport dependency in this package.                                                                                                                                                  |
| **Error code**         | One closed union shared with `@saas/errors`; each transport carries the same code (D132).                                                                                                                                                  |
| **Error envelope**     | The declared failure shape `{ error: { code, message, requestId, details? } }` carried by both transports (D132).                                                                                                                          |
| **Route**              | A contract entry: method, path, request schema, response schemas.                                                                                                                                                                          |
| **Schema**             | A Zod schema. It is the runtime check and the source of the TypeScript type.                                                                                                                                                               |
| **Page document**      | The versioned creator page content: `{ schemaVersion, profile?, blocks? }` with draft, publish and future schemas plus the union entry point `pageDocumentSchema` (D233, D234).                                                            |
| **Draft document**     | Strict v1 schema where `profile` and every block data field may be missing; a present value must satisfy the publish field validators (safe-partial, D233).                                                                                |
| **Publish document**   | The complete v1 document: profile with a required display name, complete block data, zero body blocks allowed (D233).                                                                                                                      |
| **Future document**    | A `schemaVersion` above one, carried by the one sanctioned `z.looseObject`; content is preserved verbatim and only the byte cap applies (D233).                                                                                            |
| **Block**              | One of the eight M1 catalog entries (`link`, `header`, `text`, `divider`, `image`, `social-icons`, `video`, `music`) wrapped in the `{ id, placement, visibility, type, data }` envelope.                                                  |
| **Placement**          | A block's alignment option: `left`, `center` or `right`.                                                                                                                                                                                   |
| **Visibility**         | A block's `hidden`, `pinned`, `startsAt`, `endsAt` envelope with visible-and-unpinned defaults (D237 rules arrive with T06.10).                                                                                                            |
| **LinkDestination**    | The shared destination form: an absolute https/http URL without embedded credentials, a single-recipient `mailto:`, or a normalized `tel:` number with 7–15 digits after the plus (D235).                                                  |
| **Destination kind**   | `linkDestinationKind`: `web`, `email` or `phone` for a validated destination, or `null` when invalid; drives web-only new-tab behavior and the Spec 7 handoff split (D235).                                                                |
| **Link icon**          | One curated key from `@saas/config/link-visuals` (`linkIconSchema`), the optional Link visual; exclusive with a ready `thumbnailAssetId` in both draft and publish (D235, T06.05).                                                         |
| **Link handoff**       | `linkBlockHandoff` output for a publish-complete Link block: a tracked `web` redirect handoff (redirect identity, required link check, optional unfurl, link-short-URL QR, new-tab flag) or a `direct` email/phone handoff (T06.05, D235). |
| **Text node**          | A `paragraph` or `list` entry of a text block's structured prose; lists nest up to three levels and the whole tree is capped by the per-block node count (D233).                                                                           |
| **Social network**     | One of the twelve offered networks (`instagram` … `phone`) in a `social-icons` item (D235).                                                                                                                                                |
| **Page summary**       | The `pages.list` row shape: id, slug, nullable title, `unpublished`/`live` status, `publishedAt` and timestamps; titles are nullable because legacy slug-only rows predate D234.                                                           |
| **Pages list cursor**  | The opaque keyset cursor on `pages.list`: absent for the first batch, returned as `nextCursor`, and bounded in length; batches are `limits.pages.batchSize` rows (D234).                                                                   |
| **Typed delete input** | `pages.delete` requires the page's exact current slug as `confirmSlug` alongside the id, mirroring the D212 typed confirmation the UI enforces.                                                                                            |

## Boundaries

- Imported by `apps/api`, `apps/web` and `apps/marketing`; the only channel types cross the API boundary through.
- No database imports, no server-only code — the SPA bundles this package.
- No build step (D8).
