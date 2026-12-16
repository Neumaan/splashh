/**
 * Behaviours under test — the real job ports (T03.05):
 * a purge logs the number of removed rows; the count is not silently dropped.
 */
import type { PlatformDb } from "@saas/db";
import { describe, expect, it, vi } from "vitest";

const { remove } = vi.hoisted(() => ({ remove: vi.fn() }));

vi.mock("@saas/db", () => ({
  // The registry reads only the provider enum at module load.
  schema: { webhookProvider: { enumValues: ["dodo", "resend"] } },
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
  readSettingValue: vi.fn(),
  upsertSettingValue: vi.fn(),
}));

import { createJobPorts } from "../../src/jobs/ports";

const NOW = 1_700_000_000_000;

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
});
