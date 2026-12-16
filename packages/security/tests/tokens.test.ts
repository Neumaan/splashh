/**
 * Behaviour under test (`lib/tokens.ts`):
 *
 * `newToken`
 * - returns 32 bytes of entropy when no size is given, and exactly the size it
 *   is given otherwise;
 * - encodes as base64url, so the output is URL- and header-safe: only
 *   `A-Z a-z 0-9 - _`, never `+`, `/` or `=`;
 * - never repeats, because it is a credential, not an identifier.
 *
 * `newShortcode`
 * - returns exactly 8 characters;
 * - draws only from the lowercase base36 alphabet `0-9a-z`;
 * - does not repeat across a 1000-code sample.
 *
 * Not tested: what happens for a negative or zero byte count. The spec does not
 * state a rule for it, and `randomBytes` already refuses invalid sizes.
 */
import { describe, expect, it } from "vitest";

import {
  SHORTCODE_LENGTH,
  hashOtpCode,
  newNumericOtp,
  newShortcode,
  newToken,
} from "../index";

// Restated from the spec, not read back from the implementation.
const SPEC_SHORTCODE_LENGTH = 8;
const DEFAULT_TOKEN_BYTES = 32;
const SMALL_TOKEN_BYTES = 16;
const SHORTCODE_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const SHORTCODE_SAMPLE = 1_000;
const BASE64URL_ONLY = /^[A-Za-z0-9_-]+$/;

function decodedByteLength(token: string): number {
  return Buffer.from(token, "base64url").byteLength;
}

describe("newToken", () => {
  it("returns 32 bytes of entropy when no size is given", () => {
    const token = newToken();

    expect(decodedByteLength(token)).toBe(DEFAULT_TOKEN_BYTES);
    // 32 bytes need ceil(32 / 3) * 4 = 44 base64 characters, minus one "="
    // of padding, which base64url drops: 43 characters.
    expect(token).toHaveLength(43);
  });

  it("returns exactly the requested size when one is given", () => {
    // 16 bytes need ceil(16 / 3) * 4 = 24 characters, minus "==" padding: 22.
    expect(decodedByteLength(newToken(SMALL_TOKEN_BYTES))).toBe(
      SMALL_TOKEN_BYTES,
    );
    expect(newToken(SMALL_TOKEN_BYTES)).toHaveLength(22);
  });

  it("emits only base64url characters", () => {
    expect(newToken()).toMatch(BASE64URL_ONLY);
    expect(newToken(SMALL_TOKEN_BYTES)).toMatch(BASE64URL_ONLY);
  });

  it.each(["+", "/", "="])("never emits the %s character", (forbidden) => {
    expect(newToken()).not.toContain(forbidden);
    expect(newToken(SMALL_TOKEN_BYTES)).not.toContain(forbidden);
  });

  it("returns a different token on every call", () => {
    expect(newToken()).not.toBe(newToken());
  });
});

describe("newShortcode", () => {
  it("declares the documented code length", () => {
    expect(SHORTCODE_LENGTH).toBe(SPEC_SHORTCODE_LENGTH);
  });

  it("returns a code of exactly 8 characters", () => {
    expect(newShortcode()).toHaveLength(SPEC_SHORTCODE_LENGTH);
  });

  it("builds every character from the lowercase base36 alphabet", () => {
    const characters = Array.from(newShortcode());

    expect(characters).toHaveLength(SPEC_SHORTCODE_LENGTH);
    expect(
      characters.filter((char) => !SHORTCODE_ALPHABET.includes(char)),
    ).toStrictEqual([]);
  });

  it("gives 1000 shortcodes with no duplicates", () => {
    const codes = Array.from({ length: SHORTCODE_SAMPLE }, () =>
      newShortcode(),
    );

    expect(new Set(codes).size).toBe(SHORTCODE_SAMPLE);
  });
});

describe("newNumericOtp & hashOtpCode", () => {
  it("generates an exact-length zero-padded numeric OTP", () => {
    const code = newNumericOtp(6);
    expect(code).toMatch(/^[0-9]{6}$/u);
  });

  it("hashes OTP deterministically per salt and rejects mismatched inputs", () => {
    const h1 = hashOtpCode("123456", "salt-a");
    const h2 = hashOtpCode("123456", "salt-a");
    const h3 = hashOtpCode("123456", "salt-b");
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toMatch(/^[0-9a-f]{64}$/u);
  });
});
