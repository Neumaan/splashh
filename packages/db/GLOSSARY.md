# Glossary — `@saas/db`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                      | Meaning here                                                                                                                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **User**                  | The account row. One user owns many pages (D7); there is no separate creator table.                                                                                                                                      |
| **Page**                  | A creator profile row (`id`, `user_id`, `slug`, `title`, `status`, `published_at`, timestamps); the minimal table arrived with Spec 4 (`D7`, `D191`) and Spec 6 adds the management title and lifecycle status (`D234`). |
| **Page title**            | Dashboard management metadata on `pages.title`, nullable so legacy slug-only rows stay valid; it changes without Publish and is never public content (D234).                                                             |
| **Page lifecycle status** | `page_lifecycle_status` enum on `pages.status`: `unpublished` by default, `live` while published; a live page must carry `published_at` (check constraint, D234).                                                        |
| **Slug claim**            | Active or cooling-down canonical slug reservation in `slug_claims` with 30-day `reusable_at` cooldown (`D191`, `D201`).                                                                                                  |
| **Data export**           | Throttled (1 per 24h) async account ZIP export row in `data_exports` pointing at a private R2 object (`D193`).                                                                                                           |
| **Reauth challenge**      | Hashed 6-digit single-use OTP in `reauth_challenges` for email-based freshness verification (`D202c`).                                                                                                                   |
| **Link**                  | A row inside a page, with its `nanoid` shortcode.                                                                                                                                                                        |
| **Click**                 | A server-side count written when `/l/{nanoid}` resolves. No client beacons.                                                                                                                                              |
| **Auth tables**           | Better Auth-owned tables. Application code never imports their schema module.                                                                                                                                            |
| **Settings**              | Runtime operational switches and small state, one row per key, each validated by a Zod schema map. Not a product config store (D124).                                                                                    |
| **Webhook event**         | An inbound provider event. Signature-verified before insert, unique per `(provider, provider_event_id)`, retained 30 days (D125).                                                                                        |
| **Scoped query**          | A helper that takes a `userId` and puts it in the `where`. The only sanctioned way to read a creator-owned row (D139).                                                                                                   |
| **Pages list cursor**     | The base64url keyset on `listOwnedPages`: `{ updatedAt, id }` decoded from the request, walked with `updated_at desc, id desc` so concurrent edits never shift offsets (D234).                                           |
| **Job run**               | One row per Inngest run, keyed by a unique `run_id`; the durable heartbeat (D123).                                                                                                                                       |
| **Drift check**           | A fresh database plus `drizzle-kit generate` into a throwaway output; any written file fails the check (D127).                                                                                                           |
| **Append-only**           | A trigger that allows only status, processed_at, attempts and last_error to change; deletes remain allowed for retention (D125).                                                                                         |

## Boundaries

- Imported by `apps/api` only. Frontends never hold a database connection.
- IDs are UUIDv7 from the Postgres column default; the app never generates them.
- Migrations are Drizzle-generated; the schema is the source of truth.
