/**
 * Behaviours under test — password policy (D188, NIST SP 800-63B-4):
 *
 * - Passwords shorter than 15 characters are rejected (`too-short`).
 * - Passwords longer than 128 characters are rejected (`too-long`).
 * - Passwords between 15 and 128 characters are accepted without requiring
 *   character-class complexity (all lowercase, spaces, unicode pass).
 * - Common or compromised passwords on the local blocklist are rejected
 *   (`common-password`), case-insensitively and after whitespace trimming.
 */
import { describe, expect, it } from "vitest";

import {
  assertValidPassword,
  validatePasswordPolicy,
} from "../password-policy";

const callShortPassword = (): void => assertValidPassword("short");
const callLongPassword = (): void => assertValidPassword("x".repeat(129));
const callCommonPassword = (): void => assertValidPassword("123456789012345");

describe("validatePasswordPolicy", () => {
  it.each([
    {
      password: "a".repeat(14),
      expected: { valid: false, reason: "too-short" },
    },
    { password: "", expected: { valid: false, reason: "too-short" } },
    {
      password: "a".repeat(129),
      expected: { valid: false, reason: "too-long" },
    },
    {
      password: "correcthorse123", // 15 lowercase+digits, no symbols
      expected: { valid: true },
    },
    {
      password: "simple lowercase words only!", // 28 chars
      expected: { valid: true },
    },
    {
      password: "x".repeat(128),
      expected: { valid: true },
    },
    {
      password: "123456789012345", // 15-char blocklisted sequence
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "Password1234567", // case-insensitive blocklist match
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "  qwertyuiopasdfg  ", // trimmed blocklist match
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "1234567890123456",
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "12345678901234567890",
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "password12345678",
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "qwertyuiop12345",
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "correcthorsebatterystaple",
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "letmein12345678",
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "welcome12345678",
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "admin1234567890",
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "iloveyou1234567",
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "splashh12345678",
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "000000000000000",
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "111111111111111",
      expected: { valid: false, reason: "common-password" },
    },
    {
      password: "aaaaaaaaaaaaaaa",
      expected: { valid: false, reason: "common-password" },
    },
  ] as const)(
    "evaluates password length and blocklist",
    ({ password, expected }) => {
      expect(validatePasswordPolicy(password)).toStrictEqual(expected);
    },
  );

  it("throws AppError VALIDATION_FAILED from assertValidPassword on invalid input", () => {
    expect(callShortPassword).toThrow(/at least 15/u);
    expect(callLongPassword).toThrow(/at most 128/u);
    expect(callCommonPassword).toThrow("Choose a less common password");
    for (const call of [
      callShortPassword,
      callLongPassword,
      callCommonPassword,
    ]) {
      try {
        call();
        expect.unreachable();
      } catch (error) {
        expect(error).toMatchObject({ code: "VALIDATION_FAILED", status: 400 });
      }
    }
    expect(() => assertValidPassword("correcthorse123")).not.toThrow();
  });
});
