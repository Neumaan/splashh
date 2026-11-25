# `@saas/db`

Neon Postgres schema, Drizzle models and query helpers. Imported by `apps/api` and by nothing else.

## Status

The M0 platform is implemented: a lazy five-connection pool, the retry and
`ownedBy` helpers, three tables with generated migrations and an append-only
trigger, a local seed and a real-Postgres Vitest project. `pnpm test:db` requires
`TEST_DATABASE_URL` and never skips. `pingDb` is the ownerless readiness probe
the API passes through its injected port.

## Facts

- **IDs are UUIDv7** from the Postgres 18 column default `uuidv7()`. Application code never generates them.
- **`user` → 1:N `page`.** There is no `creator` table.
- **Auth tables are private.** The Better Auth schema module is imported by the auth package, not by route code.
- **Docker Postgres 18 locally**, not a Neon branch (D34).
- **Constraints live in the schema.** Use `check()` for row invariants and a partial unique index for "unique among live rows"; a validation-only guard in `apps/api` is not sufficient.

## Schema invariants

Drizzle 0.45 takes the table extras as an array. The database refuses the write even if the handler forgets:

```ts
export const records = pgTable(
  "records",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    slug: text().notNull(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    check("records_slug_not_blank", sql`length(btrim(${table.slug})) > 0`),
    uniqueIndex("records_live_slug_unique")
      .on(table.slug)
      .where(sql`${table.deletedAt} is null`),
  ],
);
```

The names are examples of the pattern, not a table definition — the columns arrive with the PRD.

## Entry points

| Export path | File       |
| ----------- | ---------- |
| `@saas/db`  | `index.ts` |

## Config keys

`DATABASE_URL`, `DIRECT_URL`, `NODE_ENV`.

The runtime pool is handed its pooled URL by `apps/api`; `drizzle.config.ts` and
`seed.ts` are CLI tools and read these three names directly (the ast-grep raw-env
rule ignores exactly those two files). `DIRECT_URL` is for DDL only (D128).
