import { assert, property, string } from "fast-check";
import { describe, expect, it } from "vitest";

import {
  DecryptionError,
  decrypt,
  encrypt,
  reencrypt,
  type EncryptionContext,
  type KeyRing,
} from "../index";

/**
 * Behaviour: a value round-trips under the sp1 envelope; a ciphertext is bound
 * to its owner, field, purpose and key, so moving or altering it fails; reads
 * under an old key report that a lazy re-encrypt is due.
 */
const CONTEXT: EncryptionContext = {
  userId: "018f3c2a-7b5e-7c31-9a4d-2f8e1b6c0d77",
  field: "googleAccessToken",
  purpose: "google-oauth",
};

function key(byte: number): string {
  return Buffer.alloc(32, byte).toString("base64url");
}

const CURRENT = "2";
const OLD = "1";
const RING: KeyRing = {
  currentKeyId: CURRENT,
  keys: { [OLD]: key(7), [CURRENT]: key(13) },
};

function decryptionErrorOf(run: () => unknown): DecryptionError {
  try {
    run();
  } catch (error) {
    if (error instanceof DecryptionError) {
      return error;
    }
    throw error;
  }
  throw new Error("Expected a DecryptionError");
}

function reasonOf(run: () => unknown): string {
  return decryptionErrorOf(run).reason;
}

describe("field encryption (D89/D100)", () => {
  it("round-trips and uses the versioned sp1 envelope", () => {
    const envelope = encrypt("ya29.secret-token", RING, CONTEXT);
    const parts = envelope.split(".");
    expect(parts).toHaveLength(6);
    expect(parts[0]).toBe("sp1");
    expect(parts[1]).toBe(CURRENT);
    expect(parts[2]).toBe(CONTEXT.purpose);
    expect(decrypt(envelope, RING, CONTEXT)).toStrictEqual({
      value: "ya29.secret-token",
      needsReencrypt: false,
    });
  });

  it("produces a different ciphertext for the same plaintext (random IV)", () => {
    expect(encrypt("same", RING, CONTEXT)).not.toBe(
      encrypt("same", RING, CONTEXT),
    );
  });

  it("rejects tampering with the ciphertext or tag", () => {
    const envelope = encrypt("secret", RING, CONTEXT);
    const parts = envelope.split(".");
    const ct = parts[5] ?? "";
    parts[5] = `${ct.startsWith("A") ? "B" : "A"}${ct.slice(1)}`;
    const error = decryptionErrorOf(() =>
      decrypt(parts.join("."), RING, CONTEXT),
    );
    expect(error.reason).toBe("authentication-failed");
    expect(error.message).toBe("Ciphertext failed authentication");
    expect(error.cause).toBeInstanceOf(Error);
  });

  it.each([
    ["owner", { ...CONTEXT, userId: "someone-else" }],
    ["field", { ...CONTEXT, field: "refreshToken" }],
  ])(
    "rejects a ciphertext moved to another %s (wrong AAD)",
    (_name, context) => {
      const envelope = encrypt("secret", RING, CONTEXT);
      expect(reasonOf(() => decrypt(envelope, RING, context))).toBe(
        "authentication-failed",
      );
    },
  );

  it("rejects a different purpose and an unknown key id", () => {
    const envelope = encrypt("secret", RING, CONTEXT);
    expect(
      reasonOf(() => decrypt(envelope, RING, { ...CONTEXT, purpose: "other" })),
    ).toBe("wrong-purpose");
    const parts = envelope.split(".");
    parts[1] = "99";
    expect(reasonOf(() => decrypt(parts.join("."), RING, CONTEXT))).toBe(
      "unknown-key",
    );
  });

  it("rejects a different master key even under the same key id", () => {
    const envelope = encrypt("secret", RING, CONTEXT);
    const replacedRing: KeyRing = {
      currentKeyId: CURRENT,
      keys: { [CURRENT]: key(99) },
    };
    expect(reasonOf(() => decrypt(envelope, replacedRing, CONTEXT))).toBe(
      "authentication-failed",
    );
  });

  it("rejects truncation and a malformed envelope", () => {
    const envelope = encrypt("secret", RING, CONTEXT);
    expect(
      reasonOf(() =>
        decrypt(envelope.split(".").slice(0, 5).join("."), RING, CONTEXT),
      ),
    ).toBe("malformed-envelope");
    expect(reasonOf(() => decrypt("not-an-envelope", RING, CONTEXT))).toBe(
      "malformed-envelope",
    );
  });

  it("reports a lazy re-encrypt for an old key and upgrades on read", () => {
    const oldRing: KeyRing = { ...RING, currentKeyId: OLD };
    const oldEnvelope = encrypt("secret", oldRing, CONTEXT);
    const read = decrypt(oldEnvelope, RING, CONTEXT);
    expect(read).toStrictEqual({ value: "secret", needsReencrypt: true });
    const upgraded = reencrypt(oldEnvelope, RING, CONTEXT);
    expect(upgraded.split(".")[1]).toBe(CURRENT);
    expect(decrypt(upgraded, RING, CONTEXT).value).toBe("secret");
  });

  it("round-trips unicode, empty and long values", () => {
    assert(
      property(string({ maxLength: 500 }), (value) => {
        const result = decrypt(encrypt(value, RING, CONTEXT), RING, CONTEXT);
        expect(result.value).toBe(value);
        expect(result.needsReencrypt).toBe(false);
        return true;
      }),
      { numRuns: 200 },
    );
  });
});

describe("envelope and key-ring failures (D89/D100)", () => {
  it("refuses to encrypt when the current key id is not in the ring", () => {
    const broken: KeyRing = {
      currentKeyId: "missing",
      keys: { [OLD]: key(7) },
    };
    expect(reasonOf(() => encrypt("secret", broken, CONTEXT))).toBe(
      "unknown-key",
    );
  });

  it("refuses a master key that is not 32 bytes", () => {
    const broken: KeyRing = {
      currentKeyId: CURRENT,
      keys: { [CURRENT]: Buffer.alloc(16, 13).toString("base64url") },
    };
    expect(reasonOf(() => encrypt("secret", broken, CONTEXT))).toBe(
      "malformed-envelope",
    );
    const envelope = encrypt("secret", RING, CONTEXT);
    expect(reasonOf(() => decrypt(envelope, broken, CONTEXT))).toBe(
      "malformed-envelope",
    );
  });

  it.each([
    { name: "wrong prefix", envelope: "sp2.2.google-oauth.iv.tag.ct" },
    { name: "too few segments", envelope: "sp1.2.google-oauth.iv.tag" },
    {
      name: "too many segments",
      envelope: "sp1.2.google-oauth.iv.tag.ct.extra",
    },
    { name: "empty envelope", envelope: "" },
  ])("rejects an envelope with a $name", ({ envelope }) => {
    expect(reasonOf(() => decrypt(envelope, RING, CONTEXT))).toBe(
      "malformed-envelope",
    );
  });

  it("rejects an envelope whose iv or tag cannot form a decipher", () => {
    const envelope = encrypt("secret", RING, CONTEXT);
    const parts = envelope.split(".");
    parts[3] = "";
    const badIv = decryptionErrorOf(() =>
      decrypt(parts.join("."), RING, CONTEXT),
    );
    expect(badIv.reason).toBe("malformed-envelope");
    expect(badIv.message).toBe("Invalid envelope");
    expect(badIv.cause).toBeInstanceOf(Error);
    const again = encrypt("secret", RING, CONTEXT).split(".");
    again[4] = "AAAA";
    expect(reasonOf(() => decrypt(again.join("."), RING, CONTEXT))).toBe(
      "malformed-envelope",
    );
  });

  it("never writes the plaintext into the envelope", () => {
    const secret = "ya29.a-very-distinctive-access-token-value";
    const envelope = encrypt(secret, RING, CONTEXT);
    expect(envelope).not.toContain(secret);
    expect(envelope).not.toContain("access-token");
  });

  it("rejects a forged prefix even when every other segment is valid", () => {
    const envelope = encrypt("secret", RING, CONTEXT);
    const parts = envelope.split(".");
    parts[0] = "sp2";
    expect(reasonOf(() => decrypt(parts.join("."), RING, CONTEXT))).toBe(
      "malformed-envelope",
    );
  });

  it("names the error and gives a developer-useful message for each reason", () => {
    const envelope = encrypt("secret", RING, CONTEXT);
    const unknownKey = envelope.split(".");
    unknownKey[1] = "99";
    const wrongPurpose = decrypt.bind(null, envelope, RING, {
      ...CONTEXT,
      purpose: "different",
    });

    const cases: readonly { run: () => unknown; message: string }[] = [
      {
        run: () => decrypt("broken", RING, CONTEXT),
        message: "Invalid envelope",
      },
      {
        run: () => decrypt(unknownKey.join("."), RING, CONTEXT),
        message: "Unknown key id 99",
      },
      { run: wrongPurpose, message: "Envelope purpose does not match" },
    ];
    for (const { run, message } of cases) {
      const error = decryptionErrorOf(run);
      expect(error.name).toBe("DecryptionError");
      expect(error.message).toBe(message);
    }
  });

  it("reports a wrong-sized master key with a clear message", () => {
    const broken: KeyRing = {
      currentKeyId: CURRENT,
      keys: { [CURRENT]: Buffer.alloc(16, 13).toString("base64url") },
    };
    expect(
      decryptionErrorOf(() => encrypt("secret", broken, CONTEXT)).message,
    ).toBe("Master key must be 32 bytes");
  });

  it("re-encrypts under the current key and clears the reencrypt flag", () => {
    const oldRing: KeyRing = { ...RING, currentKeyId: OLD };
    const oldEnvelope = encrypt("secret", oldRing, CONTEXT);
    const upgraded = reencrypt(oldEnvelope, RING, CONTEXT);
    expect(upgraded.split(".")[1]).toBe(CURRENT);
    expect(decrypt(upgraded, RING, CONTEXT)).toStrictEqual({
      value: "secret",
      needsReencrypt: false,
    });
  });
});
