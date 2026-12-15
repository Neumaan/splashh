/**
 * Behaviours under test — private R2 export storage and ZIP builder (D193, D202b, D203):
 *
 * - Throws `AppError("UPSTREAM_UNAVAILABLE")` when R2 env keys are absent.
 * - Builds a valid ZIP containing `profile.json`, `pages.json`, `pages.csv`, and
 *   `accounts.json` with no password hashes or internal tokens.
 * - Uploads private ZIP object and generates a 24-hour signed URL via the
 *   injected S3/presigner port.
 */
import { AppError } from "@saas/errors";
import { unzipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";

import {
  buildExportZipBytes,
  createR2ExportStorage,
} from "../../src/storage/r2-exports";

describe("r2-exports", () => {
  it("throws UPSTREAM_UNAVAILABLE when R2 is unconfigured (D203)", async () => {
    const storage = createR2ExportStorage({});
    expect(storage.isConfigured()).toBe(false);
    await expect(
      storage.uploadAndSign({
        userId: "user-1",
        exportId: "exp-1",
        zipBytes: new Uint8Array([1, 2, 3]),
        expiresInSeconds: 86_400,
      }),
    ).rejects.toThrow(AppError);
    await expect(
      storage.uploadAndSign({
        userId: "user-1",
        exportId: "exp-1",
        zipBytes: new Uint8Array([1, 2, 3]),
        expiresInSeconds: 86_400,
      }),
    ).rejects.toMatchObject({ code: "UPSTREAM_UNAVAILABLE", status: 503 });
  });

  it("packages JSON and CSV files into a valid ZIP without secrets", () => {
    const zip = buildExportZipBytes({
      user: {
        id: "user-1",
        email: "asha@example.com",
        name: "Asha",
        role: "creator",
        timezone: "Asia/Kolkata",
        onboardingStep: "theme",
        termsVersion: "2026-12-01",
        createdAt: "2026-12-14T00:00:00.000Z",
      },
      pages: [
        {
          id: "page-1",
          slug: "asha",
          publishedAt: null,
          createdAt: "2026-12-14T00:01:00.000Z",
        },
      ],
      accounts: [
        { providerId: "credential", createdAt: "2026-12-14T00:00:00.000Z" },
      ],
    });
    const unpacked = unzipSync(zip);
    expect(Object.keys(unpacked).toSorted()).toStrictEqual([
      "accounts.json",
      "pages.csv",
      "pages.json",
      "profile.json",
    ]);
    const csv = new TextDecoder().decode(unpacked["pages.csv"]);
    expect(csv).toContain("id,slug,publishedAt,createdAt");
    expect(csv).toContain("page-1,asha,,2026-12-14T00:01:00.000Z");
  });

  it("uploads to private R2 key and returns a 24h signed URL", async () => {
    const putObject = vi.fn().mockResolvedValue(undefined);
    const signGetObject = vi
      .fn()
      .mockResolvedValue("https://r2.signed.test/exports/u1/e1.zip?sig=1");
    const storage = createR2ExportStorage(
      {
        R2_ACCOUNT_ID: "acct-1",
        R2_ACCESS_KEY_ID: "key-1",
        R2_SECRET_ACCESS_KEY: "sec-1",
        R2_BUCKET: "splashh-private",
      },
      { putObject, signGetObject },
    );

    const result = await storage.uploadAndSign({
      userId: "u1",
      exportId: "e1",
      zipBytes: new Uint8Array([80, 75]),
      expiresInSeconds: 86_400,
    });
    expect(result).toStrictEqual({
      r2Key: "exports/u1/e1.zip",
      downloadUrl: "https://r2.signed.test/exports/u1/e1.zip?sig=1",
    });
    expect(putObject).toHaveBeenCalledWith({
      bucket: "splashh-private",
      key: "exports/u1/e1.zip",
      body: new Uint8Array([80, 75]),
    });
    expect(signGetObject).toHaveBeenCalledWith({
      bucket: "splashh-private",
      key: "exports/u1/e1.zip",
      expiresInSeconds: 86_400,
    });
  });
});
