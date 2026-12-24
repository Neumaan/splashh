import { getTableColumns, getTableName } from "drizzle-orm";
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { schema } from "../index";

/**
 * Offline contract for the T07.03 short-link tables and generated migration.
 * Real Postgres behaviour (reservations, collisions, cascading deletion and
 * additive click totals) lives in `short-links.db.test.ts`.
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

describe("short links schema", () => {
  it("declares the three T07.03 tables and both enums", () => {
    expect(getTableName(schema.shortLink)).toBe("short_link");
    expect(getTableName(schema.clickCount)).toBe("click_count");
    expect(getTableName(schema.shortCodeReservations)).toBe(
      "short_code_reservations",
    );
    expect(schema.shortLinkStatus.enumValues).toEqual(["active", "disabled"]);
    expect(schema.linkSafetyStatus.enumValues).toEqual([
      "unknown",
      "allow",
      "blocked",
    ]);
  });

  it("stores link identity, live target and safety evidence on short_link", () => {
    const columns = getTableColumns(schema.shortLink);
    expect(columns.id.notNull).toBe(true);
    expect(columns.id.hasDefault).toBe(true);
    expect(columns.userId.notNull).toBe(true);
    expect(columns.pageId.notNull).toBe(true);
    expect(columns.blockId.notNull).toBe(true);
    expect(columns.code.notNull).toBe(true);
    expect(columns.targetUrl.notNull).toBe(true);
    expect(columns.status.default).toBe("active");
    expect(columns.safetyStatus.default).toBe("unknown");
    expect(columns.safetyCheckedUrl.notNull).toBe(false);
    expect(columns.safetyCheckedAt.notNull).toBe(false);
    expect(columns.safetyExpiresAt.notNull).toBe(false);
    expect(columns.createdAt.notNull).toBe(true);
  });

  it("keeps one stable link per page block and a globally unique code", () => {
    const config = getTableConfig(schema.shortLink);
    const unique = config.indexes.filter((entry) => entry.config.unique);
    expect(
      unique.map((entry) => ({
        name: entry.config.name,
        columns: entry.config.columns.map((column) =>
          "name" in column ? column.name : undefined,
        ),
      })),
    ).toEqual(
      expect.arrayContaining([
        {
          name: "short_link_code_unique",
          columns: ["code"],
        },
        {
          name: "short_link_page_block_unique",
          columns: ["page_id", "block_id"],
        },
      ]),
    );
    expect(config.foreignKeys.map((key) => key.onDelete)).toEqual(
      expect.arrayContaining(["cascade"]),
    );
  });

  it("keeps the database checks for code length, target and safety evidence", () => {
    const dialect = new PgDialect();
    const config = getTableConfig(schema.shortLink);
    const checks = new Map(
      config.checks.map((entry) => [
        entry.name,
        dialect.sqlToQuery(entry.value).sql,
      ]),
    );
    expect(checks.get("short_link_code_format")).toContain("^[0-9a-z]{8}$");
    expect(checks.get("short_link_target_url_not_blank")).toContain("btrim");
    const safety = checks.get("short_link_safety_evidence_consistent");
    expect(safety).toContain("'unknown'");
    expect(safety).toContain("'blocked'");
    expect(safety).toContain("'allow'");
    expect(safety).toContain("safety_expires_at");
    expect(safety).toContain("safety_checked_url");
    expect(safety).toContain(
      'safety_expires_at" > "short_link"."safety_checked_at',
    );
  });

  it("stores additive click totals keyed by link, period and source", () => {
    const columns = getTableColumns(schema.clickCount);
    expect(columns.linkId.notNull).toBe(true);
    expect(columns.period.notNull).toBe(true);
    expect(columns.source.notNull).toBe(true);
    expect(columns.count.notNull).toBe(true);
    expect(columns.count.default).toBe(0);
    const config = getTableConfig(schema.clickCount);
    expect(config.primaryKeys[0]?.columns.map((column) => column.name)).toEqual(
      ["link_id", "period", "source"],
    );
    const dialect = new PgDialect();
    const checks = new Map(
      config.checks.map((entry) => [
        entry.name,
        dialect.sqlToQuery(entry.value).sql,
      ]),
    );
    expect(checks.get("click_count_non_negative")).toContain(">= 0");
    expect(checks.get("click_count_source_allowed")).toContain("'direct'");
  });

  it("stores only a permanent code reservation without identifying columns", () => {
    const columns = getTableColumns(schema.shortCodeReservations);
    expect(Object.keys(columns).toSorted()).toEqual(["code", "reservedAt"]);
    expect(columns.code.primary).toBe(true);
    expect(columns.reservedAt.notNull).toBe(true);
    expect(getTableConfig(schema.shortCodeReservations).foreignKeys).toEqual(
      [],
    );
    const dialect = new PgDialect();
    const check = getTableConfig(schema.shortCodeReservations).checks[0];
    expect(check?.name).toBe("short_code_reservations_code_format");
    if (check === undefined) {
      return;
    }
    const rendered = dialect.sqlToQuery(check.value).sql;
    expect(rendered).toContain("^[0-9a-z]{8}$");
  });

  it("commits the generated migration with its journal entry", () => {
    expect(journalTags()).toContain("0008_married_microbe");
    const migration = readPackageFile("drizzle/0008_married_microbe.sql");
    expect(migration).toContain('CREATE TABLE "short_link"');
    expect(migration).toContain('CREATE TABLE "click_count"');
    expect(migration).toContain('CREATE TABLE "short_code_reservations"');
    expect(migration).toContain('CREATE TYPE "public"."short_link_status"');
    expect(migration).toContain('CREATE TYPE "public"."link_safety_status"');
    expect(migration).toContain("ON DELETE cascade");
    expect(migration).toContain("short_link_code_unique");
    expect(migration).toContain("short_link_page_block_unique");
    expect(migration).toContain("-- Purpose:");
    expect(migration).toContain("-- Rollback:");
    expect(migration).toContain("-- Deploy order:");
  });
});
