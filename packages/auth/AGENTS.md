# Working in `@saas/auth`

## What this package owns

Better Auth configuration, the session model and the preview-host bearer gate.

## What it must never do

- **No new providers without a decision.** Email+password and Google OAuth are the whole set.
- **Never generate ids in TypeScript.** `generateId: false`; the column default owns them.
- **Never expose the auth tables.** Route code imports the configured instance, not the schema.
- **Cookie scope follows the site config.** Do not hardcode `.example.com`; read it from `@saas/config` once it exists.
- **Preview hosts use bearer tokens.** Do not add a cookie workaround for `workers.dev` or `onrender.com`. Match through `isPreviewHost`; a bare `endsWith("workers.dev")` accepts `evilworkers.dev`.
