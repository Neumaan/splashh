/**
 * Behaviours under test — the real job ports (T03.05, T07.03):
 * a purge logs the number of removed rows; the count is not silently dropped;
 * the six-hour click flush drains Upstash, filters invalid periods and applies
 * additive totals to Postgres.
 */
import type { PlatformDb } from "@saas/db";
import { describe, expect, it, vi } from "vitest";

const { addCounts, remove } = vi.hoisted(() => ({
  addCounts: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@saas/db", () => ({
  // The registry reads only the provider enum at module load.
  schema: { webhookProvider: { enumValues: ["dodo", "resend"] } },
  addClickCounts: addCounts,
  claimExpiredDeletions: vi.fn(),
  claimWebhookEvent: vi.fn(),
  deleteWebhookEventsBefore: remove,
  finishJobRun: vi.fn(),
  getExportBundleData: vi.fn(),
  hardDeleteClaimedUser: vi.fn(),
  insertJobRun: vi.fn(),
  listStuckWebhookEvents: vi.fn(),
  markDataExportStatus: vi.fn(),
  markWebhookFailed: vi.fn(),
  markWebhookProcessed: vi.fn(),
  purgeExpiredAbuseReports: vi.fn().mockResolvedValue({ redactedCount: 0 }),
  readSettingValue: vi.fn(),
  upsertSettingValue: vi.fn(),
}));

import { createJobPorts } from "../../src/jobs/ports";

const NOW = 1_700_000_000_000;
const LINK = "01980000-0000-7000-8000-0000000000a1";

describe("job ports", () => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unsafe-class-instance-assignment -- the ports need only mocked helpers; the Drizzle client type is wider
  const db = {} as PlatformDb;

  it("logs the purge count", async () => {
    remove.mockResolvedValue(3);
    const logger = { info: vi.fn(), warn: vi.fn() };
    const ports = createJobPorts(db, {}, () => NOW, false, logger);

    await expect(ports.purgeExpiredWebhooks()).resolves.toBe(3);

    expect(remove).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith({
      event: "job.purge",
      deleted: 3,
    });
  });

  it("warns instead of silently dropping an unconfigured alert", async () => {
    const logger = { info: vi.fn(), warn: vi.fn() };
    const ports = createJobPorts(db, {}, () => NOW, false, logger);

    await ports.alertFinalFailure("run-1", new Error("boom"));

    expect(logger.warn).toHaveBeenCalledWith({
      event: "ops.alert.unconfigured",
    });
  });

  it("drains Upstash click totals into Postgres and logs the applied result", async () => {
    addCounts.mockResolvedValue({ entries: 1, clicks: 2 });
    const logger = { info: vi.fn(), warn: vi.fn() };
    const ports = createJobPorts(db, {}, () => NOW, false, logger, {
      clickStore: {
        drain: vi.fn().mockResolvedValue([
          {
            linkId: LINK,
            period: "2026-12-14T10:00:00.000Z",
            source: "qr",
            count: 2,
          },
          {
            linkId: LINK,
            period: "not-a-date",
            source: "direct",
            count: 5,
          },
        ]),
      },
    });

    await expect(ports.flushClickCounts()).resolves.toStrictEqual({
      entries: 1,
      clicks: 2,
    });
    expect(addCounts).toHaveBeenCalledWith(db, [
      {
        linkId: LINK,
        period: new Date("2026-12-14T10:00:00.000Z"),
        source: "qr",
        count: 2,
      },
    ]);
    expect(logger.info).toHaveBeenCalledWith({
      event: "job.click_counts.flushed",
      entries: 1,
      clicks: 2,
    });
    expect(logger.warn).toHaveBeenCalledWith({
      event: "job.click_counts.malformed_period",
      dropped: 1,
    });
  });

  it("passes publication advance ids and the injected clock to the runner", async () => {
    const advance = vi.fn().mockResolvedValue({ advanced: true });
    const ports = createJobPorts(db, {}, () => NOW, false, undefined, {
      advancePublication: advance,
    });

    await expect(
      ports.advancePublication({ userId: "user-1", pageId: "page-1" }),
    ).resolves.toStrictEqual({ advanced: true });
    expect(advance).toHaveBeenCalledWith({
      userId: "user-1",
      pageId: "page-1",
      now: new Date(NOW),
    });

    const defaults = createJobPorts(db, {}, () => NOW, false);
    await expect(
      defaults.advancePublication({ userId: "user-1", pageId: "page-1" }),
    ).resolves.toStrictEqual({ advanced: false });
  });

  it("handles a configured drain failure and an empty default drain", async () => {
    addCounts.mockResolvedValue({ entries: 0, clicks: 0 });
    const failing = createJobPorts(db, {}, () => NOW, false, undefined, {
      clickStore: {
        drain: vi.fn().mockRejectedValue(new Error("upstash down")),
      },
    });
    await expect(failing.flushClickCounts()).rejects.toThrow("upstash down");

    const defaults = createJobPorts(db, {}, () => NOW, false);
    await expect(defaults.flushClickCounts()).resolves.toStrictEqual({
      entries: 0,
      clicks: 0,
    });
    expect(addCounts).toHaveBeenLastCalledWith(db, []);
  });

  it("fails closed when link safety job ports are not configured", async () => {
    const defaults = createJobPorts(db, {}, () => NOW, false);
    await expect(defaults.recheckLinkSafety()).rejects.toMatchObject({
      code: "INTERNAL",
      message: "Link safety job ports not configured",
    });
    await expect(
      defaults.refreshSupplementalSafetyFeed(),
    ).rejects.toMatchObject({
      code: "INTERNAL",
      message: "Link safety job ports not configured",
    });
  });
});
