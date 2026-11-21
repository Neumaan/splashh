import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";

/**
 * Sensitive-field encryption (D89, D100). Keys are injected by the caller —
 * this module never reads the environment. The envelope carries a key id so a
 * key can be rotated without re-encrypting every row at once; reads report
 * whether a lazy re-encrypt is due.
 */
const ALGORITHM = "aes-256-gcm";
const ENVELOPE_PREFIX = "sp1";
const MASTER_KEY_BYTES = 32;
const IV_BYTES = 12;
const SEGMENTS = 6;
const ENCODING: BufferEncoding = "base64url";
const UTF8: BufferEncoding = "utf8";

export type DecryptionReason =
  | "malformed-envelope"
  | "unknown-key"
  | "wrong-purpose"
  | "authentication-failed";

export class DecryptionError extends Error {
  readonly reason: DecryptionReason;

  constructor(
    reason: DecryptionReason,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "DecryptionError";
    this.reason = reason;
  }
}

export interface KeyRing {
  /** Id of the key used for new encryptions. */
  readonly currentKeyId: string;
  /** Base64url-encoded 32-byte master keys, keyed by id. */
  readonly keys: Readonly<Record<string, string>>;
}

export interface EncryptionContext {
  readonly userId: string;
  readonly field: string;
  readonly purpose: string;
}

export interface DecryptionResult {
  readonly value: string;
  readonly needsReencrypt: boolean;
}

function purposeKey(master: Buffer, purpose: string): Buffer {
  return Buffer.from(
    hkdfSync("sha256", master, Buffer.alloc(0), purpose, MASTER_KEY_BYTES),
  );
}

function aadFor(context: EncryptionContext): Buffer {
  return Buffer.from(
    `${context.userId}:${context.field}:${context.purpose}`,
    UTF8,
  );
}

function masterFor(ring: KeyRing, keyId: string): Buffer {
  const encoded = ring.keys[keyId];
  if (encoded === undefined) {
    throw new DecryptionError("unknown-key", `Unknown key id ${keyId}`);
  }
  const master = Buffer.from(encoded, ENCODING);
  if (master.byteLength !== MASTER_KEY_BYTES) {
    throw new DecryptionError(
      "malformed-envelope",
      "Master key must be 32 bytes",
    );
  }
  return master;
}

/** Encrypts a string into `sp1.<keyId>.<purpose>.<iv>.<tag>.<ct>`. */
export function encrypt(
  value: string,
  ring: KeyRing,
  context: EncryptionContext,
): string {
  const master = masterFor(ring, ring.currentKeyId);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(
    ALGORITHM,
    purposeKey(master, context.purpose),
    iv,
  );
  cipher.setAAD(aadFor(context));
  const ciphertext = Buffer.concat([
    cipher.update(value, UTF8),
    cipher.final(),
  ]);
  return [
    ENVELOPE_PREFIX,
    ring.currentKeyId,
    context.purpose,
    iv.toString(ENCODING),
    cipher.getAuthTag().toString(ENCODING),
    ciphertext.toString(ENCODING),
  ].join(".");
}

function makeDecipher(
  master: Buffer,
  context: EncryptionContext,
  ivPart: string,
  tagPart: string,
) {
  const decipher = createDecipheriv(
    ALGORITHM,
    purposeKey(master, context.purpose),
    Buffer.from(ivPart, ENCODING),
  );
  decipher.setAAD(aadFor(context));
  decipher.setAuthTag(Buffer.from(tagPart, ENCODING));
  return decipher;
}

/**
 * Decrypts an envelope and reports whether it was encrypted under an older key.
 * Any change to the AAD — owner, field or purpose — fails authentication.
 */
export function decrypt(
  envelope: string,
  ring: KeyRing,
  context: EncryptionContext,
): DecryptionResult {
  const parts = envelope.split(".");
  if (parts.length !== SEGMENTS || parts[0] !== ENVELOPE_PREFIX) {
    throw new DecryptionError("malformed-envelope", "Invalid envelope");
  }
  const [, keyId, purpose, ivPart, tagPart, ctPart] = parts;
  if (purpose !== context.purpose) {
    throw new DecryptionError(
      "wrong-purpose",
      "Envelope purpose does not match",
    );
  }
  if (
    keyId === undefined ||
    ivPart === undefined ||
    tagPart === undefined ||
    ctPart === undefined
  ) {
    throw new DecryptionError("malformed-envelope", "Invalid envelope");
  }

  const master = masterFor(ring, keyId);
  let decipher: ReturnType<typeof makeDecipher>;
  try {
    decipher = makeDecipher(master, context, ivPart, tagPart);
  } catch (error) {
    // A short IV/tag is a malformed envelope, not an authentication failure —
    // never let a raw node:crypto TypeError escape this module.
    throw new DecryptionError("malformed-envelope", "Invalid envelope", {
      cause: error,
    });
  }
  try {
    const value = Buffer.concat([
      decipher.update(Buffer.from(ctPart, ENCODING)),
      decipher.final(),
    ]).toString(UTF8);
    return { value, needsReencrypt: keyId !== ring.currentKeyId };
  } catch (error) {
    throw new DecryptionError(
      "authentication-failed",
      "Ciphertext failed authentication",
      {
        cause: error,
      },
    );
  }
}

/** Re-encrypts a read value under the current key; call after `needsReencrypt`. */
export function reencrypt(
  envelope: string,
  ring: KeyRing,
  context: EncryptionContext,
): string {
  return encrypt(decrypt(envelope, ring, context).value, ring, context);
}
