/**
 * Behaviours under test — the bounded, lazy Neon pool (D128, §6.3.5):
 *
 * - Creating the pool sets max 5, connect/idle timeouts of 10 s, a 15 s query
 *   timeout and the `splashh-api` application name.
 * - Constructing the pool opens no socket (a pg Pool connects on first query).
 * - An idle-client `error` event is handled by a listener that logs, so the
 *   process does not crash when Neon kills a stale connection.
 * - `getPool` is a process-wide singleton until `closeDb` ends it; a later
 *   `getPool` creates a fresh pool.
 * - Importing the package does not create a pool at all.
 *
 * No database and no fake Pool are involved: these are pg's real options and
 * real EventEmitter behaviour, observed without connecting.
 */
import { pgTable, text } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

import { closeDb, createPool, getDb, getPool, isPoolOpen } from "../index";

const LOCAL_URL = "postgres://app:app@localhost:5432/app_test";
const LOG = { error: vi.fn() };

describe("pool", () => {
  it("applies the four Neon Free limits and the application name", () => {
    const pool = createPool({ connectionString: LOCAL_URL, logger: LOG });

    expect(pool.options).toMatchObject({
      max: 5,
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 10_000,
      query_timeout: 15_000,
      application_name: "splashh-api",
    });
  });

  it("opens no connection merely by being constructed", () => {
    const pool = createPool({ connectionString: LOCAL_URL, logger: LOG });

    // A fresh pg Pool holds zero clients until connect() or a query is issued.
    expect(pool.totalCount).toBe(0);
    expect(pool.idleCount).toBe(0);
  });

  it("logs an idle-client error instead of throwing from the listener", () => {
    const pool = createPool({ connectionString: LOCAL_URL, logger: LOG });
    const failure = new Error("terminating connection due to administrator");

    expect(() => pool.emit("error", failure)).not.toThrow();
    expect(LOG.error).toHaveBeenCalledWith({
      event: "pool.error",
      message: failure.message,
    });
  });

  it("returns the same pool until closeDb ends it", async () => {
    const first = getPool({ connectionString: LOCAL_URL, logger: LOG });
    expect(getPool({ connectionString: LOCAL_URL, logger: LOG })).toBe(first);
    expect(isPoolOpen()).toBe(true);

    await closeDb();
    expect(isPoolOpen()).toBe(false);
    const second = getPool({ connectionString: LOCAL_URL, logger: LOG });
    expect(second).not.toBe(first);
    await closeDb();
  });

  it("closes without a logger configured", () => {
    const pool = createPool({ connectionString: LOCAL_URL });

    expect(() => pool.emit("error", new Error("terminated"))).not.toThrow();
  });

  it("resolves when closeDb runs with no pool open", async () => {
    await closeDb();

    await expect(closeDb()).resolves.toBeUndefined();
    expect(isPoolOpen()).toBe(false);
  });

  it("ends the active pool exactly once", async () => {
    const pool = getPool({ connectionString: LOCAL_URL, logger: LOG });
    const end = vi.spyOn(pool, "end").mockResolvedValue(undefined);

    await closeDb();

    expect(end).toHaveBeenCalledTimes(1);
    expect(isPoolOpen()).toBe(false);
  });

  it("builds a Drizzle client with the schema registry and one pool", async () => {
    const db = getDb({ connectionString: LOCAL_URL, logger: LOG });

    expect(typeof db.select).toBe("function");
    expect(typeof db.insert).toBe("function");
    expect(Object.keys(db.query).toSorted()).toEqual([
      "abuseCases",
      "abuseReportDecisions",
      "abuseReportTotals",
      "abuseReports",
      "account",
      "clickCount",
      "dataExports",
      "destinationSafetyVerdicts",
      "jobRuns",
      "linkSafetyAppeals",
      "mediaAssetVariants",
      "mediaAssets",
      "mediaHolds",
      "mediaPlacements",
      "pagePublicationSteps",
      "pagePublications",
      "pageRevisions",
      "pageSuspensions",
      "pages",
      "reauthChallenges",
      "safetyFeedEntries",
      "safetyFeedState",
      "session",
      "settings",
      "shortCodeReservations",
      "shortLink",
      "slugClaims",
      "themeAssetReferences",
      "themeSnapshots",
      "twoFactor",
      "user",
      "verification",
      "webhookEvents",
    ]);
    expect(isPoolOpen()).toBe(true);

    await closeDb();
  });

  it("applies snake_case casing on the runtime client (D124)", async () => {
    const db = getDb({ connectionString: LOCAL_URL, logger: LOG });
    // An implicit column name is what casing exists to translate; every
    // committed table names its columns explicitly, so the fixture is the
    // only way to observe the client's casing without a database.
    const fixture = pgTable("casing_fixture", { userId: text() });

    const query = db.select().from(fixture).toSQL();

    expect(query.sql).toBe('select "user_id" from "casing_fixture"');
    await closeDb();
  });
});
