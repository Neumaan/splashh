import { assert, property, string, stringMatching } from "fast-check";
import { describe, expect, it } from "vitest";

import {
  buildRateLimitKey,
  slidingWindow,
  type LimiterDecision,
} from "../index";

/**
 * D91/D114: a rate-limit key must never carry a raw IP or email, must be stable
 * for the same inputs, and must isolate different identities. D87: a rejected
 * decision yields exactly one Retry-After header and a positive delay.
 */
const SALT = "a-stable-salt";
const emailLike = stringMatching(/^[a-z0-9]{3,12}@[a-z]{3,8}\.com$/u);

describe("rate-limit key properties", () => {
  it("never embeds an email identity", () => {
    assert(
      property(emailLike, (identity) => {
        const key = buildRateLimitKey({
          route: "newsletter",
          identity,
          salt: SALT,
        });
        return !key.includes(identity) && key.startsWith("newsletter:");
      }),
      { numRuns: 200 },
    );
  });

  it("never embeds an IP identity", () => {
    assert(
      property(
        stringMatching(/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/u),
        (identity) => {
          const key = buildRateLimitKey({
            route: "contact",
            identity,
            salt: SALT,
          });
          return !key.includes(identity);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("is deterministic and isolates identities, salts and routes", () => {
    assert(
      property(emailLike, emailLike, (left, right) => {
        const make = (identity: string, salt = SALT, route = "quiz") =>
          buildRateLimitKey({ route, identity, salt });
        return (
          make(left) === make(left) &&
          (left === right || make(left) !== make(right)) &&
          make(left) !== make(left, "other-salt") &&
          make(left) !== make(left, SALT, "booking")
        );
      }),
      { numRuns: 200 },
    );
  });

  it("never leaks an arbitrary identity, even one containing separators", () => {
    // An identity longer than the 21-character digest cannot fit inside it,
    // so containment would prove the raw value leaked rather than coincidence.
    assert(
      property(string({ minLength: 22, maxLength: 120 }), (identity) => {
        const key = buildRateLimitKey({
          route: "contact",
          identity,
          salt: SALT,
        });
        const segments = key.split(":");
        return (
          segments.length === 2 &&
          segments[0] === "contact" &&
          (segments[1]?.length ?? 0) === 21 &&
          !key.includes(identity)
        );
      }),
      { numRuns: 200 },
    );
  });
});

describe("429 contract at its boundaries (D87)", () => {
  const now = 1_800_000_000_000;

  it.each([
    { offset: 1, expected: 1 },
    { offset: 999, expected: 1 },
    { offset: 1000, expected: 1 },
    { offset: 30_000, expected: 30 },
  ])(
    "returns Retry-After $expected for a $offset ms window",
    async ({ offset, expected }) => {
      // Hand-worked: retryAfter = ceil(reset - now in ms / 1000), min 1.
      const decision: LimiterDecision = { success: false, reset: now + offset };
      const result = await slidingWindow(() => Promise.resolve(decision))(
        "key",
        now,
      );
      expect(result).toStrictEqual({
        allowed: false,
        status: 429,
        code: "RATE_LIMITED",
        message: "Too many requests",
        retryAfter: expected,
        headers: { "Retry-After": String(expected) },
      });
    },
  );

  it("never returns a retry delay of zero", async () => {
    const decision: LimiterDecision = { success: false, reset: now - 5000 };
    const result = await slidingWindow(() => Promise.resolve(decision))(
      "key",
      now,
    );
    expect(result.retryAfter).toBe(1);
  });
});
