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
 * `newUuidv7`
 * - renders the canonical 8-4-4-4-12 form with the version 7 and RFC variant
 *   bits, a timestamp prefix that orders lexically with wall-clock time, and
 *   fresh randomness per call.
 *
 * Not tested: what happens for a negative or zero byte count. The spec does not
 * state a rule for it, and `randomBytes` already refuses invalid sizes.
 */
import { describe, expect, it } from "vitest";

import {
  SHORTCODE_LENGTH,
  hashOtpCode,
  newNumericOtp,
  newRequestId,
  newShortcode,
  newToken,
  newUuidv7,
  sha256Hex,
} from "../index";

// Restated from the spec, not read back from the implementation.
const SPEC_SHORTCODE_LENGTH = 8;
const DEFAULT_TOKEN_BYTES = 32;
const SMALL_TOKEN_BYTES = 16;
const SHORTCODE_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const SHORTCODE_SAMPLE = 1_000;
const BASE64URL_ONLY = /^[A-Za-z0-9_-]+$/;
const UUID_FORM =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const REQUEST_ID_FORM =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const UUID_SAMPLE = 200;
const VARIANT_SAMPLE = 32;
const FIXED_MS = 1_763_240_800_000;
const MS_TOLERANCE = 1;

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

describe("newRequestId", () => {
  it("returns a fresh UUIDv4-form request id on every call", () => {
    const ids = Array.from({ length: VARIANT_SAMPLE }, () => newRequestId());
    expect(ids.filter((id) => !REQUEST_ID_FORM.test(id))).toStrictEqual([]);
    expect(new Set(ids).size).toBe(VARIANT_SAMPLE);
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
    const codes = Array.from({ length: VARIANT_SAMPLE }, () =>
      newNumericOtp(6),
    );
    expect(codes.filter((code) => !/^[0-9]{6}$/u.test(code))).toStrictEqual([]);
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

describe("sha256Hex", () => {
  it("returns the SHA-256 hex digest of the UTF-8 input", () => {
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("distinguishes UTF-8 encodings and is deterministic", () => {
    expect(sha256Hex("é")).toBe(sha256Hex("é"));
    expect(sha256Hex("é")).not.toBe(sha256Hex("e"));
  });
});

describe("newRequestId", () => {
  it("returns a fresh UUID-form identifier per call", () => {
    const first = newRequestId();
    const second = newRequestId();
    expect(first).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
    );
    expect(first).not.toBe(second);
  });
});

describe("newUuidv7", () => {
  it("renders the canonical form with version 7 and the RFC variant bits", () => {
    const ids = Array.from({ length: VARIANT_SAMPLE }, () => newUuidv7());
    expect(ids.filter((id) => !UUID_FORM.test(id))).toStrictEqual([]);
  });

  it("prefixes the given millisecond timestamp and orders lexically over time", () => {
    const earlier = newUuidv7(FIXED_MS);
    const later = newUuidv7(FIXED_MS + 2 * MS_TOLERANCE);

    const hex = earlier.replace(/-/gu, "");
    const prefix = Number.parseInt(hex.slice(0, 12), 16);
    expect(prefix).toBe(FIXED_MS);
    expect(earlier < later).toBe(true);
  });

  it("draws fresh randomness per call at the same instant", () => {
    const ids = Array.from({ length: UUID_SAMPLE }, () => newUuidv7(FIXED_MS));
    expect(new Set(ids).size).toBe(UUID_SAMPLE);
    for (const id of ids) {
      expect(id.slice(0, 12)).toBe(ids[0]?.slice(0, 12));
    }
  });
});
