import { getTableColumns } from "drizzle-orm";
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, expectTypeOf, it } from "vitest";

import { schema, type PageMetadata } from "../index";

/**
 * Offline contract for the Spec 6 pages lifecycle columns (T06.01, D234):
 * the nullable management title for legacy slug-only rows, the default
 * unpublished status, the live ⇒ published_at check, and the migration that
 * carries them. The real-Postgres behaviours live in `pages.db.test.ts`.
 */

const PACKAGE_ROOT = fileURLToPath(new URL("..", import.meta.url));

function readPackageFile(relative: string): string {
  return readFileSync(`${PACKAGE_ROOT}/${relative}`, "utf8");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function journalTags(): string[] {
  const parsed: unknown = JSON.parse(
    readPackageFile("drizzle/meta/_journal.json"),
  );
  if (!isRecord(parsed) || !Array.isArray(parsed["entries"])) {
    return [];
  }
  return parsed["entries"].flatMap((entry) =>
    isRecord(entry) && typeof entry["tag"] === "string" ? [entry["tag"]] : [],
  );
}

describe("pages lifecycle schema", () => {
  it("adds the nullable management title and the lifecycle status column", () => {
    const columns = getTableColumns(schema.pages);
    expect(columns.title.name).toBe("title");
    expect(columns.title.notNull).toBe(false);
    expect(columns.status.name).toBe("status");
    expect(columns.status.notNull).toBe(true);
    expect(columns.status.enumValues).toEqual(["unpublished", "live"]);
  });

  it("defaults the status to unpublished for new and legacy rows", () => {
    const columns = getTableColumns(schema.pages);
    expect(columns.status.default).toBe("unpublished");
  });

  it("keeps the live requires published_at check in the table", () => {
    const config = getTableConfig(schema.pages);
    const check = config.checks.find(
      (entry) => entry.name === "pages_live_requires_published_at",
    );
    expect(check).toBeDefined();
    if (check === undefined) {
      return;
    }
    const rendered = new PgDialect().sqlToQuery(check.value).sql;
    expect(rendered).toContain(`"pages"."status" <> 'live'`);
    expect(rendered).toContain(`"pages"."published_at" is not null`);
  });

  it("keeps the page lifecycle status enum in the schema object", () => {
    expect(schema.pageLifecycleStatus.enumValues).toEqual([
      "unpublished",
      "live",
    ]);
  });

  it("types the metadata view of a page row", () => {
    expectTypeOf<PageMetadata["status"]>().toEqualTypeOf<
      "unpublished" | "live"
    >();
    expectTypeOf<PageMetadata["title"]>().toEqualTypeOf<string | null>();
    expectTypeOf<PageMetadata["publishedAt"]>().toEqualTypeOf<Date | null>();
  });

  it("commits the migration with its journal entry", () => {
    expect(journalTags()).toContain("0002_page_lifecycle");

    const migration = readPackageFile("drizzle/0002_page_lifecycle.sql");
    expect(migration).toContain("page_lifecycle_status");
    expect(migration).toContain(`ADD COLUMN "title" text`);
    expect(migration).toContain(`ADD COLUMN "status"`);
    expect(migration).toContain("pages_live_requires_published_at");
  });
});
