# `@saas/api-contract`

The oRPC + Zod contract shared by the API and both clients.

One object describes every route: method, path, request schema, response schemas. `apps/api` implements it; `apps/web` and `apps/marketing` consume it.

## Status

Implemented for M0 (`system.info`) and Spec 4 (`auth.*`, `account.*`, `slug.*`, `onboarding.*`). `stub: false`.

Object schemas use `z.strictObject`, never `z.object`: unknown keys are rejected rather than stripped. `tests/strict-objects.test.ts` fails on a loose object, and `dependency-cruiser` keeps Node core modules out of the bundle.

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

## Entry points

| Export path          | File       |
| -------------------- | ---------- |
| `@saas/api-contract` | `index.ts` |
