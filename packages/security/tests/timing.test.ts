import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import { issueTimingToken, verifyTimingToken } from "../index";

/**
 * Behaviour: a timing token is valid only when the form was displayed long
 * enough ago and not too long ago. Expected bounds are the decided values from
 * D99, written here independently of the config the implementation reads.
 */
const SECRET = "timing-secret";
const ISSUED = 1_800_000_000_000;
const SECOND = 1000;
const MIN_FILL_SECONDS = 2;
const MAX_AGE_SECONDS = 30 * 60;

function at(seconds: number): number {
  return ISSUED + seconds * SECOND;
}

describe("form timing token (D99)", () => {
  it("accepts a fill exactly on both boundaries", () => {
    const token = issueTimingToken(SECRET, ISSUED);
    expect(
      verifyTimingToken(
        token,
        SECRET,
        at(MIN_FILL_SECONDS),
        at(MAX_AGE_SECONDS),
      ),
    ).toBe(true);
  });

  it("rejects an instant bot before the minimum fill", () => {
    const token = issueTimingToken(SECRET, ISSUED);
    expect(
      verifyTimingToken(token, SECRET, at(MIN_FILL_SECONDS - 1), ISSUED),
    ).toBe(false);
  });

  it("rejects a token older than the maximum age", () => {
    const token = issueTimingToken(SECRET, ISSUED);
    expect(
      verifyTimingToken(
        token,
        SECRET,
        at(MAX_AGE_SECONDS),
        at(MAX_AGE_SECONDS + 1),
      ),
    ).toBe(false);
  });

  it("rejects a wrong signing key and an altered token", () => {
    const token = issueTimingToken(SECRET, ISSUED);
    const fill = at(MIN_FILL_SECONDS);
    expect(verifyTimingToken(token, "other-secret", fill, ISSUED)).toBe(false);
    const parts = token.split(".");
    parts[0] = `${(parts[0] ?? "").slice(0, -1)}X`;
    expect(verifyTimingToken(parts.join("."), SECRET, fill, ISSUED)).toBe(
      false,
    );
  });

  it("rejects a malformed token", () => {
    expect(verifyTimingToken("garbage", SECRET, ISSUED, ISSUED)).toBe(false);
  });

  it("rejects a token whose issue time is in the future", () => {
    const token = issueTimingToken(SECRET, ISSUED);
    // A negative age must fail even when the fill itself is long enough.
    expect(
      verifyTimingToken(token, SECRET, at(MIN_FILL_SECONDS), ISSUED - SECOND),
    ).toBe(false);
  });

  it("accepts a fill one millisecond past the minimum", () => {
    const token = issueTimingToken(SECRET, ISSUED);
    expect(
      verifyTimingToken(token, SECRET, at(MIN_FILL_SECONDS) + 1, ISSUED),
    ).toBe(true);
  });

  it("rejects a token with extra segments", () => {
    const token = issueTimingToken(SECRET, ISSUED);
    expect(
      verifyTimingToken(`${token}.extra`, SECRET, at(MIN_FILL_SECONDS), ISSUED),
    ).toBe(false);
  });
});

/** A valid signature over hand-built claims, to test the claim checks alone. */
function signedClaims(body: string, secret: string): string {
  const encoded = Buffer.from(body, "utf8").toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(encoded, "utf8")
    .digest("base64url");
  return `${encoded}.${signature}`;
}

describe("timing token claim validation (D99)", () => {
  const fill = at(MIN_FILL_SECONDS);

  it.each([
    { body: "not json", description: "a non-JSON body" },
    { body: "[]", description: "an array body" },
    { body: "null", description: "a null body" },
    {
      body: JSON.stringify({ issuedAt: "when", jti: "j" }),
      description: "a non-numeric issue time",
    },
    {
      body: JSON.stringify({ issuedAt: ISSUED, jti: 7 }),
      description: "a non-string id",
    },
    { body: JSON.stringify({ jti: "j" }), description: "a missing issue time" },
    {
      body: JSON.stringify({ issuedAt: ISSUED }),
      description: "a missing id",
    },
  ])("refuses $description", ({ body }) => {
    const token = signedClaims(body, SECRET);
    expect(verifyTimingToken(token, SECRET, fill, ISSUED)).toBe(false);
  });
});
