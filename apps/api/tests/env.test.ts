import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { assert, constantFrom, property } from "fast-check";
import { describe, expect, it } from "vitest";

import { apiEnvKeys, createApiEnv, type EnvSource } from "../src/env";

/**
 * Behaviour: a complete environment validates; a missing or empty required key
 * stops validation and names only the key; a malformed value names its key;
 * SENTRY_DSN is required in production; the example lists every schema key
 * with a description and no secret value. The real process.env is never read
 * or mutated — every case injects its own source.
 */
const EXAMPLE = fileURLToPath(new URL("../.env.example", import.meta.url));
const SECRET_KEYS = [
  "CLERK_SECRET_KEY",
  "UPSTASH_REDIS_REST_TOKEN",
  "RATE_LIMIT_SALT",
  "SENSITIVE_DATA_KEYS",
  "DODO_PAYMENTS_API_KEY",
  "DODO_PAYMENTS_WEBHOOK_KEY",
  "RESEND_API_KEY",
  "RESEND_WEBHOOK_SECRET",
  "INNGEST_EVENT_KEY",
  "INNGEST_SIGNING_KEY",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "CLOUDFLARE_API_TOKEN",
  "TURNSTILE_SITE_KEY",
  "TURNSTILE_SECRET_KEY",
  "POSTHOG_API_KEY",
  "WEB_RISK_API_KEY",
  "SAFETY_SUPPLEMENTAL_FEED_TOKEN",
];

function validEnv(overrides: EnvSource = {}): EnvSource {
  return {
    NODE_ENV: "development",
    DATABASE_URL: "postgres://app:app@localhost:5432/app",
    CLERK_SECRET_KEY: "sk_test_local_secret",
    CLERK_PUBLISHABLE_KEY: "pk_test_local_publishable",
    UPSTASH_REDIS_REST_URL: "http://localhost:8079",
    UPSTASH_REDIS_REST_TOKEN: "local-token",
    SENSITIVE_DATA_KEY_ID: "1",
    SENSITIVE_DATA_KEYS: "{}",
    RATE_LIMIT_SALT: "local-salt",
    INNGEST_EVENT_KEY: "local-event-key",
    INNGEST_SIGNING_KEY: "local-signing-key",
    RESEND_API_KEY: "local-resend-key",
    RESEND_WEBHOOK_SECRET: "local-resend-secret",
    DODO_PAYMENTS_WEBHOOK_KEY: "local-dodo-key",
    ...overrides,
  };
}

function expectKeyFailure(source: EnvSource, key: string): void {
  expect(() => createApiEnv(source)).toThrow(key);
  try {
    createApiEnv(source);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    for (const value of Object.values(source)) {
      if (value !== "") {
        expect(message).not.toContain(value);
      }
    }
  }
}

describe("API environment schema", () => {
  it("accepts a complete environment and applies defaults", () => {
    const env = createApiEnv(validEnv());
    expect(env.DATABASE_URL).toBe("postgres://app:app@localhost:5432/app");
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe("development");
    expect(env.CLERK_PUBLISHABLE_KEY).toBe("pk_test_local_publishable");
  });

  it.each([
    "DATABASE_URL",
    "CLERK_SECRET_KEY",
    "CLERK_PUBLISHABLE_KEY",
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
    "RATE_LIMIT_SALT",
    "SENSITIVE_DATA_KEY_ID",
    "SENSITIVE_DATA_KEYS",
    "DODO_PAYMENTS_WEBHOOK_KEY",
    "RESEND_API_KEY",
    "RESEND_WEBHOOK_SECRET",
    "INNGEST_EVENT_KEY",
    "INNGEST_SIGNING_KEY",
  ])("refuses a missing required %s and names only that key", (key) => {
    const source = validEnv();
    delete source[key];
    expectKeyFailure(source, key);
  });

  it("stops on any missing schema key and names only that key", () => {
    // D81's required set: operational keys with defaults are not in it.
    const required = [
      "DATABASE_URL",
      "CLERK_SECRET_KEY",
      "CLERK_PUBLISHABLE_KEY",
      "UPSTASH_REDIS_REST_URL",
      "UPSTASH_REDIS_REST_TOKEN",
      "RATE_LIMIT_SALT",
      "SENSITIVE_DATA_KEY_ID",
      "SENSITIVE_DATA_KEYS",
      "DODO_PAYMENTS_WEBHOOK_KEY",
      "RESEND_API_KEY",
      "RESEND_WEBHOOK_SECRET",
      "INNGEST_EVENT_KEY",
      "INNGEST_SIGNING_KEY",
    ];
    assert(
      property(constantFrom(...required), (key) => {
        const source = validEnv();
        delete source[key];
        try {
          createApiEnv(source);
          return false;
        } catch (error) {
          return (
            error instanceof Error &&
            error.message.includes(key) &&
            Object.values(source).every(
              (value) =>
                value === undefined ||
                value === "" ||
                !error.message.includes(value),
            )
          );
        }
      }),
      { numRuns: 200 },
    );
  });

  it("treats an empty string as an unset required key", () => {
    expectKeyFailure(validEnv({ DATABASE_URL: "" }), "DATABASE_URL");
  });

  it("names a malformed value's key without printing the value", () => {
    expectKeyFailure(validEnv({ PORT: "not-a-number" }), "PORT");
  });

  it("requires SENTRY_DSN only in production", () => {
    expect(
      createApiEnv(validEnv({ SENTRY_DSN: "" })).SENTRY_DSN,
    ).toBeUndefined();
    expectKeyFailure(validEnv({ NODE_ENV: "production" }), "SENTRY_DSN");
    expect(
      createApiEnv(
        validEnv({
          NODE_ENV: "production",
          SENTRY_DSN: "https://sentry.test/1",
        }),
      ).SENTRY_DSN,
    ).toBe("https://sentry.test/1");
  });
});

describe(".env.example parity", () => {
  const lines = readFileSync(EXAMPLE, "utf8").split("\n");

  it("lists exactly the schema keys", () => {
    const exampleKeys = lines
      .map((line) => /^([A-Z][A-Z0-9_]*)=/u.exec(line)?.[1])
      .filter((key): key is string => key !== undefined)
      .toSorted();
    expect(exampleKeys).toEqual(apiEnvKeys);
  });

  it("gives every variable a one-line description", () => {
    for (const [index, line] of lines.entries()) {
      if (!/^[A-Z][A-Z0-9_]*=/u.test(line)) {
        continue;
      }
      const previous = lines[index - 1] ?? "";
      expect(previous.startsWith("#")).toBe(true);
    }
  });

  it("commits no secret value", () => {
    // The REST token names a local-only shim credential, not a real secret.
    const localOnlyToken = "local-dev-token";
    for (const line of lines) {
      const match = /^([A-Z][A-Z0-9_]*)=(.*)$/u.exec(line);
      if (match !== null && SECRET_KEYS.includes(match[1] ?? "")) {
        expect(match[2]).toBe(
          match[1] === "UPSTASH_REDIS_REST_TOKEN" ? localOnlyToken : "",
        );
      }
    }
  });
});
