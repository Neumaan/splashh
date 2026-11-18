# UUIDv7 from a Postgres 18 column default

**Status:** accepted (from D10, 2026-11-14)

Every internal primary key is a UUIDv7 supplied by the column default `sql\`uuidv7()\``. Nothing generates ids in application code, and Better Auth defers to the database with `generateId: false`.

The database becomes the single source: raw SQL, migrations, seeds and the ORM all behave identically, and a code path cannot invent an id the schema would not have produced. UUIDv7 is timestamp-ordered, so B-tree inserts behave like integers while staying globally unique.

**Consequences:** `uuidv7()` is a Postgres 18 function and Neon fixes the major version at project creation, so this is close to irreversible — a 16 or 17 project needs the `$defaultFn(() => uuidv7())` fallback in the Drizzle schema instead.
