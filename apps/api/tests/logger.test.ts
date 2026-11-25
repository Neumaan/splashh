/**
 * The redaction list is proven against real pino output, not only its shape.
 * A log line containing credentials must contain only the sentinel (D135).
 */
import pino from "pino";
import { describe, expect, it } from "vitest";

import { REDACT_PATHS } from "../src/logger";

describe("pino redaction", () => {
  it.each([
    ["authorization", "Bearer super-secret"],
    ["cookie", "session=abc123"],
    ["email", "asha@example.com"],
    ["password", "hunter2"],
    ["token", "sk_live_123"],
    ["secret", "whsec_123"],
  ])("redacts %s from a real log line", (field, secret) => {
    let output = "";
    const sink = {
      write: (chunk: string) => {
        output += chunk;
      },
    };
    const logger = pino(
      { level: "info", redact: { paths: REDACT_PATHS, censor: "[REDACTED]" } },
      sink,
    );

    logger.info({
      event: "sample",
      req: { headers: { [field]: secret } },
      body: { [field]: secret },
    });

    expect(output).toContain("[REDACTED]");
    expect(output).not.toContain(secret);
  });
});
