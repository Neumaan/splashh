# The error vocabulary is a leaf package

**Status:** accepted (from D22, 2026-11-14)

`AppError`, `assertFound`, `safeTry`, `safeFetch` and the Postgres-code-to-HTTP mapping live in `packages/errors`, which imports nothing internal and has no runtime dependency beyond the HTTP client.

The API, the background jobs and the dashboard all need it, so it cannot belong to any one of them. Folding it into `api-contract` would put runtime helpers in a schema-only package that the edge imports; folding it into `security` would mislabel crypto as error handling.

**Consequences:** it is a leaf, enforced in dependency-cruiser. `safeFetch` being here means every outbound call goes through one configured `ky` instance, which is what makes the timeout and retry policy impossible to opt out of.
