# Working in `@saas/api-contract`

## What this package owns

The oRPC and Zod contract: route shape, request schemas and declared response schemas, plus the versioned page document contract (`lib/page-document.ts`: draft, publish, future-version and union schemas, the eight-block catalog, the shared destination, text, placement and visibility validators, Link block fields with icon/thumbnail exclusivity and web-only new-tab refinement, and linked image destinations) and the pages management contract (`lib/pages-management.ts`: the owner-scoped list with search and cursor batches, atomic title+slug create/duplicate claims, the dashboard-only rename, and the typed current-slug deletion, T06.02/D234). `lib/link-handoff.ts` owns the typed Spec 7 handoff that separates tracked web destinations from direct untracked email and phone targets (T06.05/D235). `lib/provider-embeds.ts` owns the pure D236 Video/Music share-URL parser and schemas, and `lib/embed-handoff.ts` owns the typed public-host embed handoff and its cross-check against the parser (T06.07).

## What it must never do

- **Schemas, not interfaces.** Zod gives the runtime check and the type; a hand-written type that drifts is a bug. (The recursive text-list types are the documented zod exception: recursion needs an explicit interface.)
- **`z.strictObject`, never `z.object`.** Unknown keys are rejected, not stripped, so a client cannot smuggle `role: "admin"` past validation. A test scans this package and fails on `z.object(`. The one sanctioned `z.looseObject` is `futurePageDocumentSchema` (D233 future-version preservation); introduce another only with a decision.
- **Draft and publish share field validators.** Draft data fields are the publish validators made optional; a present value must satisfy the publish bound in both contexts (D233).
- **Bounds live in `@saas/config`.** Every page document and block limit is read from `@saas/config/limits`, never written as a literal here.
- **Refine the relation, brand the identity.** Cross-field rules use `.refine()` / `.superRefine()` on the schema; IDs use `.brand<"...">()`. A bare `string` is not a `UserId`, and a brand is compile-time only — the runtime check still runs.
- **One route, one entry.** Keep method, path, request and every response shape together.
- **No server imports.** Nothing from `@saas/db`, `@saas/auth`, `@saas/email` or `@saas/security` — this bundle ships to the browser.
- **No business logic.** Validation and shape only; behaviour lives in `apps/api`.
- **Status codes are part of the contract.** Declare the error responses, do not leave them implicit. Every code in the shared union is in the procedure's `.errors()` map with `errorEnvelopeSchema` as its data; the API owns the numeric status (D132).
- **Link visuals stay exclusive and new-tab stays web-only.** Both draft and publish Link data share the refinement rejecting an icon plus a thumbnail and accepting `openInNewTab: true` only for web destinations (D235). The renderer and editor consume these validators instead of re-deriving scheme policy; Spec 7 consumes `linkBlockHandoff` rather than classifying destinations itself.
- **Provider policy comes from `@saas/config/provider-embeds`.** `parseProviderShareUrl` and the Video/Music share URL schemas are the only URL authority for those blocks; parsing and handoff derivation are pure and never call a provider. Never accept raw iframe HTML or unsupported hosts/paths, and `embedBlockHandoff` must re-parse the canonical URL and match the provider, official embed URL and frame origin (D236, T06.07).
