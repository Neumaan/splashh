# Glossary — `@saas/db`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term            | Meaning here                                                                        |
| --------------- | ----------------------------------------------------------------------------------- |
| **User**        | The account row. One user owns many pages (D7); there is no separate creator table. |
| **Page**        | A creator profile: slug, theme, links, publish state.                               |
| **Link**        | A row inside a page, with its `nanoid` shortcode.                                   |
| **Click**       | A server-side count written when `/l/{nanoid}` resolves. No client beacons.         |
| **Auth tables** | Better Auth-owned tables. Application code never imports their schema module.       |

## Boundaries

- Imported by `apps/api` only. Frontends never hold a database connection.
- IDs are UUIDv7 from the Postgres column default; the app never generates them.
- Migrations are Drizzle-generated; the schema is the source of truth.
