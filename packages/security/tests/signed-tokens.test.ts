import { createHmac } from "node:crypto";

import { assert, dictionary, property, string } from "fast-check";
import { describe, expect, it } from "vitest";

import { issueToken, TokenError, verifyToken } from "../index";

/**
 * Behaviour: a signed token verifies for its purpose until expiry; a token from
 * another flow, an expired token, a tampered token and a wrong-secret token all
 * fail. The jti is unique per issue so a consumer can enforce single use.
 */
const SECRET = "a-signing-secret";
const NOW = 1_800_000_000_000;
const TOKEN = {
  purpose: "booking",
  ttlSeconds: 3600,
  payload: { pageId: "p1" },
};

function failureOf(
  token: string,
  secret: string,
  purpose: string,
  now: number,
): string {
  try {
    verifyToken(token, secret, purpose, now);
  } catch (error) {
    if (error instanceof TokenError) {
      return error.message;
    }
    throw error;
  }
  throw new Error("Expected a TokenError");
}

describe("signed tokens (unique jti)", () => {
  it("verifies an in-date token and returns its claims", () => {
    const token = issueToken(TOKEN, SECRET, NOW);
    const claims = verifyToken(token, SECRET, "booking", NOW + 1000);
    expect(claims).toMatchObject({
      purpose: "booking",
      exp: NOW + 3600,
      payload: { pageId: "p1" },
    });
    expect(claims.jti.length).toBeGreaterThan(0);
  });

  it("gives every issued token a unique id", () => {
    const ids = new Set(
      Array.from(
        { length: 100 },
        () => issueToken(TOKEN, SECRET, NOW).split(".")[0],
      ),
    );
    expect(ids.size).toBe(100);
  });

  it("fails when the token has expired", () => {
    const token = issueToken(TOKEN, SECRET, NOW);
    expect(failureOf(token, SECRET, "booking", NOW + 3600)).toBe(
      "Token expired",
    );
  });

  it("fails for a different flow's purpose", () => {
    const token = issueToken(TOKEN, SECRET, NOW);
    expect(failureOf(token, SECRET, "unsubscribe", NOW)).toBe(
      "Wrong token purpose",
    );
  });

  it("fails when the signature or payload is altered", () => {
    const token = issueToken(TOKEN, SECRET, NOW);
    const parts = token.split(".");
    const body = parts[0] ?? "";
    parts[1] = `${(parts[1] ?? "").startsWith("A") ? "B" : "A"}${(parts[1] ?? "").slice(1)}`;
    expect(failureOf(parts.join("."), SECRET, "booking", NOW)).toBe(
      "Invalid signature",
    );
    expect(failureOf(`${body}.bad`, SECRET, "booking", NOW)).toBe(
      "Invalid signature",
    );
  });

  it("fails with a different signing secret and a malformed token", () => {
    const token = issueToken(TOKEN, SECRET, NOW);
    expect(failureOf(token, "another-secret", "booking", NOW)).toBe(
      "Invalid signature",
    );
    expect(failureOf("only-one-part", SECRET, "booking", NOW)).toBe(
      "Malformed token",
    );
  });
});

/** Signs a hand-built body with node:crypto so malformed claims still verify. */
function signedBody(body: string, secret: string): string {
  const encoded = Buffer.from(body, "utf8").toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(encoded, "utf8")
    .digest("base64url");
  return `${encoded}.${signature}`;
}

describe("signed token boundaries and malformed claims", () => {
  it("verifies one millisecond before expiry and refuses at expiry", () => {
    const token = issueToken(TOKEN, SECRET, NOW);
    expect(verifyToken(token, SECRET, "booking", NOW + 3599).purpose).toBe(
      "booking",
    );
    expect(failureOf(token, SECRET, "booking", NOW + 3600)).toBe(
      "Token expired",
    );
  });

  it("issues an already-expired token when the ttl is zero", () => {
    const token = issueToken({ ...TOKEN, ttlSeconds: 0 }, SECRET, NOW);
    expect(failureOf(token, SECRET, "booking", NOW)).toBe("Token expired");
  });

  it("refuses a validly signed body that is not JSON or not an object", () => {
    expect(
      failureOf(signedBody("not json", SECRET), SECRET, "booking", NOW),
    ).toBe("Malformed token payload");
    expect(failureOf(signedBody("[]", SECRET), SECRET, "booking", NOW)).toBe(
      "Malformed token payload",
    );
    expect(
      failureOf(signedBody('"a string"', SECRET), SECRET, "booking", NOW),
    ).toBe("Malformed token payload");
    expect(failureOf(signedBody("null", SECRET), SECRET, "booking", NOW)).toBe(
      "Malformed token payload",
    );
  });

  it("names the typed error so callers can distinguish a bad token", () => {
    const token = issueToken(TOKEN, SECRET, NOW);
    try {
      verifyToken(token, "wrong-secret", "booking", NOW);
    } catch (error) {
      expect(error).toBeInstanceOf(TokenError);
      if (error instanceof TokenError) {
        expect(error.name).toBe("TokenError");
      }
    }
  });

  it.each([
    ["purpose", 7],
    ["exp", "later"],
    ["jti", 9],
    ["payload", []],
  ] as const)("refuses a %s claim with the wrong type", (field, value) => {
    const claims = {
      purpose: "booking",
      exp: NOW + 3600,
      jti: "jti_1",
      payload: {},
    };
    const body = JSON.stringify({ ...claims, [field]: value });
    expect(failureOf(signedBody(body, SECRET), SECRET, "booking", NOW)).toBe(
      "Malformed token payload",
    );
  });

  it("refuses a token with extra segments or an empty body", () => {
    const token = issueToken(TOKEN, SECRET, NOW);
    expect(failureOf(`${token}.extra`, SECRET, "booking", NOW)).toBe(
      "Malformed token",
    );
    expect(failureOf(".", SECRET, "booking", NOW)).toBe("Invalid signature");
  });

  it("round-trips an empty payload and a unicode payload", () => {
    const empty = issueToken(
      { purpose: "unsubscribe", ttlSeconds: 60, payload: {} },
      SECRET,
      NOW,
    );
    expect(
      verifyToken(empty, SECRET, "unsubscribe", NOW).payload,
    ).toStrictEqual({});
    const unicode = issueToken(
      {
        purpose: "confirmation",
        ttlSeconds: 60,
        payload: { note: "naïve café – 東京" },
      },
      SECRET,
      NOW,
    );
    expect(
      verifyToken(unicode, SECRET, "confirmation", NOW).payload,
    ).toStrictEqual({
      note: "naïve café – 東京",
    });
  });

  it("gives each jti the fixed base64url shape of 16 random bytes", () => {
    const claims = verifyToken(
      issueToken(TOKEN, SECRET, NOW),
      SECRET,
      "booking",
      NOW,
    );
    expect(claims.jti).toMatch(/^[A-Za-z0-9_-]+$/u);
    expect(Buffer.from(claims.jti, "base64url").byteLength).toBe(16);
  });
});

/** Reads the public jti claim without asserting a JSON.parse result's shape. */
function jtiOf(token: string): string {
  const body = token.split(".")[0] ?? "";
  const parsed: unknown = JSON.parse(
    Buffer.from(body, "base64url").toString("utf8"),
  );
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("jti" in parsed) ||
    typeof parsed.jti !== "string"
  ) {
    throw new Error("issued token has no jti claim");
  }
  return parsed.jti;
}

describe("signed token properties", () => {
  it("round-trips arbitrary string payloads (200 cases)", () => {
    assert(
      property(dictionary(string(), string(), { maxKeys: 6 }), (payload) => {
        const token = issueToken(
          { purpose: "download", ttlSeconds: 600, payload },
          SECRET,
          NOW,
        );
        const claims = verifyToken(token, SECRET, "download", NOW + 1);
        // fast-check may generate a null-prototype object; JSON round-tripping
        // yields a plain one, so compare against a plain projection of the input.
        expect(claims.payload).toStrictEqual(
          Object.fromEntries(Object.entries(payload)),
        );
        return true;
      }),
      { numRuns: 200 },
    );
  });

  it("issues a fresh unique jti on every call (200 cases)", () => {
    assert(
      property(string({ minLength: 1, maxLength: 12 }), (purpose) => {
        const first = issueToken(
          { purpose, ttlSeconds: 60, payload: {} },
          SECRET,
          NOW,
        );
        const second = issueToken(
          { purpose, ttlSeconds: 60, payload: {} },
          SECRET,
          NOW,
        );
        return jtiOf(first) !== jtiOf(second);
      }),
      { numRuns: 200 },
    );
  });
});
