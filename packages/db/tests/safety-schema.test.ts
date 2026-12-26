import { getTableColumns, getTableName } from "drizzle-orm";
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { limits } from "@saas/config/limits";
import { schema } from "../index";

/**
 * Offline contract for the T07.05 link-safety tables, constraints, partial
 * unique index and generated migration. Real Postgres behaviour lives in
 * `safety.db.test.ts`.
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

describe("link safety schema", () => {
  it("declares the four T07.05 tables and both new enums", () => {
    expect(getTableName(schema.destinationSafetyVerdicts)).toBe(
      "destination_safety_verdicts",
    );
    expect(getTableName(schema.linkSafetyAppeals)).toBe("link_safety_appeals");
    expect(getTableName(schema.safetyFeedState)).toBe("safety_feed_state");
    expect(getTableName(schema.safetyFeedEntries)).toBe("safety_feed_entries");
    expect(schema.safetyAppealStatus.enumValues).toEqual([
      "pending",
      "approved",
      "rejected",
    ]);
    expect(schema.safetyFeedKind.enumValues).toEqual([
      "primary",
      "supplemental",
    ]);
  });

  it("enforces destination verdict consistency, bounds and cascades", () => {
    const columns = getTableColumns(schema.destinationSafetyVerdicts);
    expect(columns.id.hasDefault).toBe(true);
    expect(columns.userId.notNull).toBe(true);
    expect(columns.pageId.notNull).toBe(true);
    expect(columns.targetUrl.notNull).toBe(true);
    expect(columns.status.default).toBe("unknown");

    const config = getTableConfig(schema.destinationSafetyVerdicts);
    expect(config.foreignKeys.map((key) => key.onDelete)).toEqual(
      expect.arrayContaining(["cascade"]),
    );
    expect(config.indexes.map((entry) => entry.config.name)).toEqual(
      expect.arrayContaining([
        "destination_safety_verdicts_page_target_unique",
      ]),
    );

    const dialect = new PgDialect();
    const checks = new Map(
      config.checks.map((entry) => [
        entry.name,
        dialect.sqlToQuery(entry.value).sql,
      ]),
    );
    const targetCheck = checks.get(
      "destination_safety_verdicts_target_url_valid",
    );
    expect(targetCheck).toContain("btrim");
    expect(targetCheck).toContain(String(limits.content.destinationChars));
    const evidenceCheck = checks.get(
      "destination_safety_verdicts_evidence_consistent",
    );
    expect(evidenceCheck).toContain("'unknown'");
    expect(evidenceCheck).toContain("'blocked'");
    expect(evidenceCheck).toContain("'allow'");
    expect(evidenceCheck).toContain("flag_id");
    expect(evidenceCheck).toContain("expires_at");
    expect(
      checks.get("destination_safety_verdicts_reason_code_length"),
    ).toContain(String(limits.safety.reasonCodeMaxChars));
    expect(
      checks.get("destination_safety_verdicts_last_attempt_error_length"),
    ).toContain(String(limits.ops.errorMaxChars));
  });

  it("enforces appeal resolution consistency, one pending per flag and cascades", () => {
    const columns = getTableColumns(schema.linkSafetyAppeals);
    expect(columns.id.hasDefault).toBe(true);
    expect(columns.flagId.notNull).toBe(true);
    expect(columns.status.default).toBe("pending");

    const config = getTableConfig(schema.linkSafetyAppeals);
    const pendingIdx = config.indexes.find(
      (entry) =>
        entry.config.name === "link_safety_appeals_one_pending_per_flag",
    );
    expect(pendingIdx?.config.unique).toBe(true);
    expect(pendingIdx?.config.where).toBeDefined();

    const dialect = new PgDialect();
    const checks = new Map(
      config.checks.map((entry) => [
        entry.name,
        dialect.sqlToQuery(entry.value).sql,
      ]),
    );
    expect(checks.get("link_safety_appeals_creator_note_valid")).toContain(
      String(limits.safety.appealNoteMaxChars),
    );
    const resolution = checks.get("link_safety_appeals_resolution_consistent");
    expect(resolution).toContain("'pending'");
    expect(resolution).toContain("'approved'");
    expect(resolution).toContain("'rejected'");
    expect(resolution).toContain("reviewed_by_user_id");
    expect(resolution).toContain(
      String(limits.safety.appealDecisionReasonMaxChars),
    );
  });

  it("commits the generated T07.05 migration with header comments", () => {
    const tags = journalTags();
    const safetyTag = "0009_wealthy_lionheart";
    expect(tags).toContain(safetyTag);
    expect(tags.length).toBeGreaterThanOrEqual(10);
    const migration = readPackageFile(`drizzle/${safetyTag}.sql`);
    expect(migration).toContain('CREATE TABLE "destination_safety_verdicts"');
    expect(migration).toContain('CREATE TABLE "link_safety_appeals"');
    expect(migration).toContain('CREATE TABLE "safety_feed_state"');
    expect(migration).toContain('CREATE TABLE "safety_feed_entries"');
    expect(migration).toContain("link_safety_appeals_one_pending_per_flag");
    expect(migration).toContain("ON DELETE cascade");
    expect(migration).toContain("-- Purpose:");
    expect(migration).toContain("-- Rollback:");
    expect(migration).toContain("-- Deploy order:");
  });
});
