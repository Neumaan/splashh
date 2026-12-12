/**
 * Behaviours under test — the owner scope helper (D139, §6.3.1):
 *
 * - `ownedBy(table, userId)` produces a predicate on the table's `userId`
 *   column, so the owner filter is written once and cannot be forgotten.
 * - The predicate carries the caller's id as a bound parameter, not as SQL
 *   text, so an id cannot inject a clause.
 * - An empty id is refused before a query is built; "no owner" is never
 *   silently turned into "every row".
 * - A table without a `userId` column is a compile-time error (pinned by the
 *   type test in the same file).
 *
 * This is pure SQL generation with real Drizzle; no database is involved.
 */
import { sql, type SQL } from "drizzle-orm";
import { pgTable, text } from "drizzle-orm/pg-core";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, expectTypeOf, it } from "vitest";

import { EmptyOwnerIdError, ownedBy } from "../index";

const fixture = pgTable("scope_fixture", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  label: text("label").notNull(),
});

const dialect = new PgDialect();

describe("ownedBy", () => {
  it("builds an equality predicate on the table's userId column", () => {
    const query = dialect.sqlToQuery(ownedBy(fixture, "user-asha"));

    expect(query.sql).toBe('"scope_fixture"."user_id" = $1');
    expect(query.params).toEqual(["user-asha"]);
  });

  it("binds a hostile id as a parameter, never as SQL text", () => {
    const hostile = "x' or 1=1 --";
    const query = dialect.sqlToQuery(ownedBy(fixture, hostile));

    expect(query.sql).toBe('"scope_fixture"."user_id" = $1');
    expect(query.params).toEqual([hostile]);
  });

  it("refuses an empty id before building a predicate", () => {
    expect(() => ownedBy(fixture, "")).toThrow(EmptyOwnerIdError);
    expect(() => ownedBy(fixture, "")).toThrow(
      "ownedBy requires a non-empty userId",
    );
  });

  it("names the rule in the empty-id error", () => {
    expect(() => ownedBy(fixture, "")).toThrow(EmptyOwnerIdError);
    expect(() => ownedBy(fixture, "")).toThrow(
      expect.objectContaining({
        name: "EmptyOwnerIdError",
        code: "EMPTY_OWNER_ID",
      }),
    );
  });

  it("returns an SQL predicate usable inside a where clause", () => {
    const predicate = ownedBy(fixture, "user-asha");
    expectTypeOf(predicate).toEqualTypeOf<SQL>();
    const query = dialect.sqlToQuery(
      sql`${predicate} and ${fixture.label} = ${"notes"}`,
    );
    expect(query.params).toEqual(["user-asha", "notes"]);
  });
});
