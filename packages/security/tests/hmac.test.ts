import { createHmac } from "node:crypto";

import { assert, property, string } from "fast-check";
import { describe, expect, it } from "vitest";

import { deriveHmacToken, safeEqual, verifyWebhookSignature } from "../index";

/**
 * Behaviour under test, written before the implementation:
 *
 * - A signature that really is the HMAC-SHA256 of the payload under the shared
 *   secret is accepted.
 * - A signature with one hex digit changed is rejected.
 * - A signature computed over a different payload is rejected.
 * - A signature computed with a different secret is rejected.
 * - An empty signature is rejected.
 * - A non-hex signature (`"zz"`) is rejected without throwing, and so is a real
 *   digest with non-hex characters appended.
 * - A signature of the wrong length is rejected without throwing.
 * - `safeEqual` returns true only for byte-identical strings, and returns false
 *   (never throws) when the byte lengths differ.
 *
 * Every expected signature below is produced by `node:crypto` directly, or is a
 * committed literal whose inputs are written out, never by the code under test.
 */

// Fixtures, not credentials. The values are deliberately low-entropy so a
// secret scanner reads them as test data rather than a leaked key; the tests
// only need two fixed, distinct secrets.
const WEBHOOK_SECRET = "whsec_test_0000000000000000";
const OTHER_SECRET = "whsec_test_1111111111111111";
const PAYLOAD =
  '{"event":"payment.succeeded","data":{"orderId":"ord_7Qp2","amountPaise":50000}}';
/**
 * HMAC-SHA256(PAYLOAD, WEBHOOK_SECRET), computed out of band with
 * `createHmac("sha256", secret).update(payload, "utf8").digest("hex")` and
 * recorded here so the literal is reviewable on its own.
 */
const KNOWN_DIGEST =
  "ef9a3c6767e9a3551546bd4438b3534769db668ee5a0760692615fb91bd8e701";
/** KNOWN_DIGEST with its first hex digit changed from "e" to "f". */
const TAMPERED_DIGEST =
  "ff9a3c6767e9a3551546bd4438b3534769db668ee5a0760692615fb91bd8e701";

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

describe("verifyWebhookSignature", () => {
  it("accepts the known digest for a literal payload and secret", () => {
    expect(verifyWebhookSignature(PAYLOAD, KNOWN_DIGEST, WEBHOOK_SECRET)).toBe(
      true,
    );
  });

  it("accepts a signature computed out of band for the payload and secret", () => {
    const signature = sign(PAYLOAD, WEBHOOK_SECRET);

    expect(verifyWebhookSignature(PAYLOAD, signature, WEBHOOK_SECRET)).toBe(
      true,
    );
  });

  it("rejects a signature with one character changed", () => {
    expect(
      verifyWebhookSignature(PAYLOAD, TAMPERED_DIGEST, WEBHOOK_SECRET),
    ).toBe(false);
  });

  it("rejects a signature computed over a different payload", () => {
    const otherPayload =
      '{"event":"payment.succeeded","data":{"orderId":"ord_9Xr4","amountPaise":50000}}';

    expect(
      verifyWebhookSignature(otherPayload, KNOWN_DIGEST, WEBHOOK_SECRET),
    ).toBe(false);
  });

  it("rejects a signature computed with a different secret", () => {
    const wrongSecretSignature = sign(PAYLOAD, OTHER_SECRET);

    expect(
      verifyWebhookSignature(PAYLOAD, wrongSecretSignature, WEBHOOK_SECRET),
    ).toBe(false);
  });

  it("rejects an empty signature", () => {
    expect(verifyWebhookSignature(PAYLOAD, "", WEBHOOK_SECRET)).toBe(false);
  });

  it("rejects a non-hex signature without throwing", () => {
    expect(verifyWebhookSignature(PAYLOAD, "zz", WEBHOOK_SECRET)).toBe(false);
  });

  it("rejects a real digest with non-hex characters appended", () => {
    // Buffer.from(hex) would drop the "zz" and decode the digest; accepting it
    // would let an unsigned caller replay a captured digest with a suffix.
    expect(
      verifyWebhookSignature(PAYLOAD, `${KNOWN_DIGEST}zz`, WEBHOOK_SECRET),
    ).toBe(false);
  });

  it("rejects a signature one byte too short", () => {
    const shortSignature = KNOWN_DIGEST.slice(0, -2);

    expect(
      verifyWebhookSignature(PAYLOAD, shortSignature, WEBHOOK_SECRET),
    ).toBe(false);
  });

  it("rejects a signature one byte too long", () => {
    const longSignature = `${KNOWN_DIGEST}00`;

    expect(verifyWebhookSignature(PAYLOAD, longSignature, WEBHOOK_SECRET)).toBe(
      false,
    );
  });

  it("rejects an odd-length hex signature", () => {
    const oddLengthSignature = KNOWN_DIGEST.slice(0, -1);

    expect(
      verifyWebhookSignature(PAYLOAD, oddLengthSignature, WEBHOOK_SECRET),
    ).toBe(false);
  });

  it("rejects an odd-length hex suffix that would decode to the digest length", () => {
    // 64 hex chars is the real digest; adding one more hex char is odd-length.
    // Buffer.from would silently decode the first 64 chars into the exact
    // expected bytes, so the length check must reject it before decoding.
    expect(
      verifyWebhookSignature(PAYLOAD, `${KNOWN_DIGEST}a`, WEBHOOK_SECRET),
    ).toBe(false);
  });

  it("rejects a same-length signature with different content", () => {
    const sameLength = "0".repeat(KNOWN_DIGEST.length);

    expect(verifyWebhookSignature(PAYLOAD, sameLength, WEBHOOK_SECRET)).toBe(
      false,
    );
  });

  it("accepts a payload containing non-ASCII characters", () => {
    const unicodePayload = '{"note":"naïve café – ünïcode"}';

    expect(
      verifyWebhookSignature(
        unicodePayload,
        sign(unicodePayload, WEBHOOK_SECRET),
        WEBHOOK_SECRET,
      ),
    ).toBe(true);
  });

  it("accepts an empty payload", () => {
    expect(
      verifyWebhookSignature("", sign("", WEBHOOK_SECRET), WEBHOOK_SECRET),
    ).toBe(true);
  });

  it("accepts an uppercase hex signature", () => {
    expect(
      verifyWebhookSignature(
        PAYLOAD,
        KNOWN_DIGEST.toUpperCase(),
        WEBHOOK_SECRET,
      ),
    ).toBe(true);
  });

  it("rejects a signature padded with whitespace", () => {
    expect(
      verifyWebhookSignature(PAYLOAD, ` ${KNOWN_DIGEST}`, WEBHOOK_SECRET),
    ).toBe(false);
  });
});

describe("safeEqual", () => {
  it("returns true for identical strings", () => {
    expect(safeEqual("a1b2c3d4e5f6", "a1b2c3d4e5f6")).toBe(true);
  });

  it("returns true for two empty strings", () => {
    expect(safeEqual("", "")).toBe(true);
  });

  it("returns false when one character differs in a same-length string", () => {
    expect(safeEqual("a1b2c3d4e5f6", "a1b2c3d4e5f7")).toBe(false);
  });

  it("returns false without throwing when the lengths differ", () => {
    expect(safeEqual("a1b2c3d4e5f6", "a1b2c3d4e5f6aa")).toBe(false);
  });

  it("compares UTF-8 bytes rather than characters", () => {
    // "é" is two bytes in UTF-8, "e" is one, so the byte lengths differ.
    expect(safeEqual("café", "cafe")).toBe(false);
  });
});

describe("deriveHmacToken", () => {
  const DERIVED_SECRET = "secret_test_0000000000000000";
  const OTHER_DERIVED_SECRET = "secret_test_1111111111111111";
  /**
   * HMAC-SHA256("follow-up\0report-1", DERIVED_SECRET) base64url encoded,
   * computed out of band with `node:crypto` and recorded as a literal.
   */
  const KNOWN_DERIVED_TOKEN = "bf4NwC9IlufiQA7J-sZATm3gotNpUy1iUftL3zCtMxk";

  it("derives the known base64url token for a literal secret, purpose and value", () => {
    expect(deriveHmacToken(DERIVED_SECRET, "follow-up", "report-1")).toBe(
      KNOWN_DERIVED_TOKEN,
    );
  });

  it("is deterministic for identical inputs so stored-hash retries recompute it", () => {
    const first = deriveHmacToken(DERIVED_SECRET, "follow-up", "report-1");
    const second = deriveHmacToken(DERIVED_SECRET, "follow-up", "report-1");

    expect(first).toBe(second);
  });

  it("separates the purpose even for the same value and secret", () => {
    expect(deriveHmacToken(DERIVED_SECRET, "follow-up", "report-1")).not.toBe(
      deriveHmacToken(DERIVED_SECRET, "other", "report-1"),
    );
  });

  it("binds both the value and the secret into the token", () => {
    expect(deriveHmacToken(DERIVED_SECRET, "follow-up", "report-1")).not.toBe(
      deriveHmacToken(DERIVED_SECRET, "follow-up", "report-2"),
    );
    expect(deriveHmacToken(DERIVED_SECRET, "follow-up", "report-1")).not.toBe(
      deriveHmacToken(OTHER_DERIVED_SECRET, "follow-up", "report-1"),
    );
  });

  it("emits URL-safe base64url characters without padding", () => {
    const token = deriveHmacToken(DERIVED_SECRET, "follow-up", "report-1");

    expect(token).toMatch(/^[A-Za-z0-9_-]+$/u);
    expect(token).not.toContain("=");
  });
});

describe("HMAC properties", () => {
  it("accepts an out-of-band signature for arbitrary payloads and rejects a changed digit", () => {
    assert(
      property(
        string({ maxLength: 80 }),
        string({ minLength: 1, maxLength: 20 }),
        (payload, secret) => {
          const signature = sign(payload, secret);
          const changed = `${signature[0] === "0" ? "1" : "0"}${signature.slice(1)}`;
          expect(verifyWebhookSignature(payload, signature, secret)).toBe(true);
          expect(verifyWebhookSignature(payload, changed, secret)).toBe(false);
          return true;
        },
      ),
      { numRuns: 200 },
    );
  });

  it("compares arbitrary strings by byte identity", () => {
    assert(
      property(string({ maxLength: 60 }), (value) => {
        expect(safeEqual(value, value)).toBe(true);
        expect(safeEqual(value, `${value}x`)).toBe(false);
        return true;
      }),
      { numRuns: 200 },
    );
  });
});
