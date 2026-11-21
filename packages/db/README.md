# `@saas/db`

Neon Postgres schema, Drizzle models and query helpers. Imported by `apps/api` and by nothing else.

## Status

Scaffold. `index.ts` is an empty placeholder; no tables, no migrations, no `drizzle.config.ts` yet. The schema follows the PRD.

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
