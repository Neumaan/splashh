# Glossary — `@saas/security`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term           | Meaning here                                                                                                                                    |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Rate limit** | A sliding-window counter in Upstash, keyed by route plus a hashed identity. API-only; fail-open with an alert.                                  |
| **Seal**       | Encrypting a sensitive value into a versioned envelope bound to its owner and field. Reversible only by `open`.                                 |
| **Open**       | Decrypting a sealed value. A wrong key, wrong owner, wrong field, wrong purpose or a tampered envelope is a failure, never a fallback.          |
| **Key ring**   | The current key plus previous keys, addressed by an id in the envelope, so a rotation does not require re-encrypting every row at once.         |
| **HMAC check** | Constant-time verification of an inbound webhook signature over the raw body.                                                                   |
| **SSRF guard** | The hardened fetcher: resolves DNS, rejects private ranges after resolution, re-checks every redirect, caps at 3 hops / 2 MB / 8 s, HTTPS only. |
| **Shortcode**  | The `nanoid(8)` identifier used in public short links.                                                                                          |

## Boundaries

- Imported by `apps/api` only; it reads secrets, makes outbound calls and holds the sealing key material.
- Uses `node:crypto`; never `Math.random()`.
- The rate-limit hook is API-only. It never runs on a Worker, and it never stores a raw IP or email as a key.
