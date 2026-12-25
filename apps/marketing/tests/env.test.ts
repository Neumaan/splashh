import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  createMarketingEnv,
  type EnvSource,
  marketingEnvKeys,
} from "../src/env";

/**
 * Behaviour: PUBLIC_ prefixed URLs validate; a missing, empty or malformed
 * value names only its key; the example lists exactly the schema keys with a
 * description. The real import.meta.env is never touched.
 */
const EXAMPLE = fileURLToPath(new URL("../.env.example", import.meta.url));

function validEnv(overrides: EnvSource = {}): EnvSource {
  return {
    PUBLIC_SITE_URL: "http://localhost:4321",
    PUBLIC_API_URL: "http://localhost:3000",
    ...overrides,
  };
}

describe("marketing environment schema", () => {
  it("accepts a valid Worker environment", () => {
    const env = createMarketingEnv(validEnv());
    expect(env.PUBLIC_SITE_URL).toBe("http://localhost:4321");
    expect(env.PUBLIC_API_URL).toBe("http://localhost:3000");
  });

  it("falls back to the canonical URLs when the optional values are absent", () => {
    const env = createMarketingEnv({});
    expect(env.PUBLIC_SITE_URL).toBe("https://splashh.me");
    expect(env.PUBLIC_API_URL).toBe("https://api.splashh.me");
    expect(env.PUBLIC_DEPLOY_ID).toBe("unknown");
  });

  it("keeps a supplied deployment id for the cache key", () => {
    const env = createMarketingEnv(validEnv({ PUBLIC_DEPLOY_ID: "abc1234" }));
    expect(env.PUBLIC_DEPLOY_ID).toBe("abc1234");
  });

  it("refuses a malformed value and names only the key", () => {
    try {
      createMarketingEnv({ PUBLIC_SITE_URL: "not-a-url" });
      expect.unreachable("validation should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      if (error instanceof Error) {
        expect(error.message).toContain("PUBLIC_SITE_URL");
        expect(error.message).not.toContain("not-a-url");
      }
    }
  });
});

describe(".env.example parity", () => {
  const lines = readFileSync(EXAMPLE, "utf8").split("\n");

  it("lists exactly the schema keys with a description", () => {
    const exampleKeys = lines
      .map((line) => /^([A-Z][A-Z0-9_]*)=/u.exec(line)?.[1])
      .filter((key): key is string => key !== undefined)
      .toSorted();
    expect(exampleKeys).toEqual(marketingEnvKeys);
    for (const [index, line] of lines.entries()) {
      if (/^[A-Z][A-Z0-9_]*=/u.test(line)) {
        expect((lines[index - 1] ?? "").startsWith("#")).toBe(true);
      }
    }
  });
});
