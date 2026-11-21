import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { createWebEnv, type EnvSource, webEnvKeys } from "../src/env";

/**
 * Behaviour: a VITE_ prefixed URL validates; a missing, empty or malformed
 * value names only its key; the example lists exactly the schema keys with a
 * description. The real import.meta.env is never touched.
 */
const EXAMPLE = fileURLToPath(new URL("../.env.example", import.meta.url));

function validEnv(overrides: EnvSource = {}): EnvSource {
  return { VITE_API_URL: "http://localhost:3000", ...overrides };
}

describe("web environment schema", () => {
  it("accepts a valid browser environment", () => {
    expect(createWebEnv(validEnv()).VITE_API_URL).toBe("http://localhost:3000");
  });

  it("falls back to the canonical API URL when the optional value is absent", () => {
    expect(createWebEnv({}).VITE_API_URL).toBe("https://api.splashh.me");
    expect(createWebEnv({ VITE_API_URL: "" }).VITE_API_URL).toBe(
      "https://api.splashh.me",
    );
  });

  it("refuses a malformed value and names only the key", () => {
    try {
      createWebEnv({ VITE_API_URL: "not-a-url" });
      expect.unreachable("validation should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      if (error instanceof Error) {
        expect(error.message).toContain("VITE_API_URL");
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
    expect(exampleKeys).toEqual(webEnvKeys);
    for (const [index, line] of lines.entries()) {
      if (/^[A-Z][A-Z0-9_]*=/u.test(line)) {
        expect((lines[index - 1] ?? "").startsWith("#")).toBe(true);
      }
    }
  });
});
