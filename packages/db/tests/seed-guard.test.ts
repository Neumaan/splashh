/**
 * Behaviours under test — the local-only seed guard (§6.3):
 *
 * - `NODE_ENV=production` is refused before any database work.
 * - A non-local host is refused, including a Neon-looking host.
 * - A localhost URL in development is accepted.
 * - The refusal names the rule, never the URL's credentials.
 *
 * No database is contacted: this is the guard that runs before a pool exists.
 */
import { describe, expect, it } from "vitest";

import { assertLocalSeedTarget, SeedTargetError } from "../index";

const LOCAL_URL = "postgres://app:app@localhost:5432/app";

function remoteRefusal(): void {
  assertLocalSeedTarget(
    { connectionString: "postgres://app:super-secret@remote:5432/app" },
    "development",
  );
}

describe("db:seed target guard", () => {
  it("accepts a local development URL", () => {
    expect(() =>
      assertLocalSeedTarget({ connectionString: LOCAL_URL }, "development"),
    ).not.toThrow();
  });

  it("accepts a loopback IP URL in test mode", () => {
    expect(() =>
      assertLocalSeedTarget(
        { connectionString: "postgres://app:app@127.0.0.1:5432/app" },
        "test",
      ),
    ).not.toThrow();
  });

  it("refuses production even when the URL is local", () => {
    expect(() =>
      assertLocalSeedTarget({ connectionString: LOCAL_URL }, "production"),
    ).toThrow(SeedTargetError);
    expect(() =>
      assertLocalSeedTarget({ connectionString: LOCAL_URL }, "production"),
    ).toThrow("db:seed refused: NODE_ENV is production");
    expect(() =>
      assertLocalSeedTarget({ connectionString: LOCAL_URL }, "production"),
    ).toThrow(
      expect.objectContaining({
        name: "SeedTargetError",
        code: "SEED_TARGET_REFUSED",
      }),
    );
  });

  it.each([
    "postgres://app:secret@neon.example:5432/app",
    "postgres://app:secret@db.internal:5432/app",
    "postgres://app:secret@127.0.0.2:5432/app",
  ])("refuses a remote URL before any query", (url) => {
    expect(() =>
      assertLocalSeedTarget({ connectionString: url }, "development"),
    ).toThrow(SeedTargetError);
    expect(() =>
      assertLocalSeedTarget({ connectionString: url }, "development"),
    ).toThrow("db:seed refused: the URL host is not local");
  });

  it("never includes the URL or its password in the refusal", () => {
    expect(remoteRefusal).toThrow(SeedTargetError);
    expect(remoteRefusal).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining("super-secret"),
      }),
    );
    expect(remoteRefusal).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining("remote"),
      }),
    );
  });
});
