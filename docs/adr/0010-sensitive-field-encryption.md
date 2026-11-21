# Sensitive-field encryption

**Status:** accepted (from D89, D100, 2026-11-19)

## Context

Google OAuth tokens and similar sensitive fields must not sit in Postgres as
plaintext. The choice is hard to reverse because ciphertext written today has
to remain readable after a key rotation and after the schema evolves. The owner
approved the stronger of the two designs considered: AES-256-GCM rather than a
simple application-level cipher, with purpose-derived keys and an owner-bound
AAD. The full reasoning is recorded as D89 and D100 in
`.scratch/stack-reconciliation/decisions.md`.

## Decision

Encrypt each sensitive value with AES-256-GCM. Derive a per-purpose 256-bit key
with HKDF-SHA256 from a 32-byte master in a versioned key ring
(`SENSITIVE_DATA_KEYS`, with `SENSITIVE_DATA_KEY_ID` naming the current key).
The stored envelope is `sp1.<keyId>.<purpose>.<iv>.<tag>.<ct>`. The additional
authenticated data is `userId:field:purpose`, so a ciphertext moved to another
owner, another field or another purpose fails authentication. Reads under an
older key report that a lazy re-encrypt is due; the consumer rewrites the row
under the current key. Failures raise a typed `DecryptionError`.

The module lives in `@saas/security/lib/encryption.ts` and takes key material
and context from its caller. It never reads the environment, so the
`no-hand-written-crypto` boundary stays clean and key management remains an
operator concern documented in `docs/secrets.md`.

## Consequences

- A ciphertext cannot be decrypted as a different purpose or by a different
  owner/field; tampering, truncation and a wrong key all fail loudly rather
  than returning garbage.
- Rotation is eventual: old key ids stay in the ring until reads re-encrypt
  them. The ring is an operational secret, not code.
- The `sp1` envelope and the AAD format are wire contracts. Changing either
  requires a migration path, so they are pinned by tests in
  `packages/security/tests/encryption.test.ts` and enforced by `pnpm verify`.
- Stryker gates `packages/security` at 90%; the encryption module must stay
  above it through tests, not by lowering the threshold.
