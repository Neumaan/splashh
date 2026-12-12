# Working in `@saas/api-contract`

## What this package owns

The oRPC and Zod contract: route shape, request schemas and declared response schemas.

## What it must never do

- **Schemas, not interfaces.** Zod gives the runtime check and the type; a hand-written type that drifts is a bug.
- **`z.strictObject`, never `z.object`.** Unknown keys are rejected, not stripped, so a client cannot smuggle `role: "admin"` past validation. A test scans this package and fails on `z.object(`.
- **Refine the relation, brand the identity.** Cross-field rules use `.refine()` / `.superRefine()` on the schema; IDs use `.brand<"...">()`. A bare `string` is not a `UserId`, and a brand is compile-time only — the runtime check still runs.
- **One route, one entry.** Keep method, path, request and every response shape together.
- **No server imports.** Nothing from `@saas/db`, `@saas/auth`, `@saas/email` or `@saas/security` — this bundle ships to the browser.
- **No business logic.** Validation and shape only; behaviour lives in `apps/api`.
- **Status codes are part of the contract.** Declare the error responses, do not leave them implicit. Every code in the shared union is in the procedure's `.errors()` map with `errorEnvelopeSchema` as its data; the API owns the numeric status (D132).
