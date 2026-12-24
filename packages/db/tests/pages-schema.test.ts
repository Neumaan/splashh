import { getTableColumns } from "drizzle-orm";
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, expectTypeOf, it } from "vitest";

import { schema, type PageMetadata } from "../index";

/**
 * Offline contract for the Spec 6 pages lifecycle columns (T06.01, D234) and
 * the Spec 7 publication snapshot tables (T07.02): the nullable management
 * title for legacy slug-only rows, the default unpublished status, the live
 * implies published_at and immutable snapshot checks, and the migrations that
 * carry them. The real-Postgres behaviours live in `pages.db.test.ts`.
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

  it("requires a published revision snapshot and exposes the publication tables (T07.02)", () => {
    const config = getTableConfig(schema.pages);
    const check = config.checks.find(
      (entry) => entry.name === "pages_live_requires_published_snapshot",
    );
    expect(check).toBeDefined();
    if (check !== undefined) {
      const rendered = new PgDialect().sqlToQuery(check.value).sql;
      expect(rendered).toContain(`"pages"."status" <> 'live'`);
      expect(rendered).toContain(`"pages"."published_version_id" is not null`);
    }
    expect(getTableColumns(schema.pages).publishedVersionId.name).toBe(
      "published_version_id",
    );
    expect(getTableColumns(schema.pageRevisions).contentHash.name).toBe(
      "content_hash",
    );
    expect(
      getTableColumns(schema.pagePublications).attemptDeadlineAt.name,
    ).toBe("attempt_deadline_at");
    expect(getTableColumns(schema.pagePublicationSteps).lastError.name).toBe(
      "last_error",
    );
    expect(
      getTableConfig(schema.pagePublications).checks.map((entry) => entry.name),
    ).toContain("page_publications_failure_reason_length");
    const stepChecks = getTableConfig(schema.pagePublicationSteps).checks.map(
      (entry) => entry.name,
    );
    expect(stepChecks).toContain("page_publication_steps_last_error_length");
    const publicationChecks = getTableConfig(
      schema.pagePublications,
    ).checks.find(
      (entry) => entry.name === "page_publications_failure_reason_length",
    );
    if (publicationChecks !== undefined) {
      expect(new PgDialect().sqlToQuery(publicationChecks.value).sql).toContain(
        "char_length",
      );
    }
    expect(schema.pagePublicationStatus.enumValues).toEqual([
      "queued",
      "publishing",
      "published",
      "failed",
      "superseded",
    ]);
    expect(schema.pagePublicationStepKind.enumValues).toEqual([
      "short_links",
      "origin_activation",
      "cache_purge",
      "share_image",
      "sitemap",
    ]);
    expect(journalTags()).toContain("0007_big_the_order");
    const migration = readPackageFile("drizzle/0007_big_the_order.sql");
    expect(migration).toContain("page_publications_one_publishing");
    expect(migration).toContain("page_publications_failure_reason_length");
    expect(migration).toContain("page_publication_steps_last_error_length");
    expect(migration).toContain("pages_live_requires_published_snapshot");
    expect(migration).toContain(
      `UPDATE "pages" SET "status" = 'unpublished', "published_at" = NULL`,
    );
    expect(migration).not.toContain("ON DELETE set null");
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
