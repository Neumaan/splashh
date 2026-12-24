# Glossary — `@saas/security`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                     | Meaning here                                                                                                                                                                                                                                                                            |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Rate limit**           | A sliding-window counter in Upstash, keyed by route plus a hashed identity. API-only; fail-open with an alert.                                                                                                                                                                          |
| **Seal**                 | Encrypting a sensitive value into a versioned envelope bound to its owner and field. Reversible only by `open`.                                                                                                                                                                         |
| **Open**                 | Decrypting a sealed value. A wrong key, wrong owner, wrong field, wrong purpose or a tampered envelope is a failure, never a fallback.                                                                                                                                                  |
| **Key ring**             | The current key plus previous keys, addressed by an id in the envelope, so a rotation does not require re-encrypting every row at once.                                                                                                                                                 |
| **Signature check**      | Constant-time verification of an inbound webhook signature over the raw body. Dodo uses the SDK's Standard Webhooks `unwrap`; Resend uses Svix v1 HMAC-SHA256.                                                                                                                          |
| **Replay window**        | The five-minute tolerance a signature timestamp must fall inside; it comes from `@saas/config` and rejects a stale delivery.                                                                                                                                                            |
| **Scrubber**             | The shape-preserving function that removes emails, bearer tokens, known secret prefixes and secret-named fields from Sentry events and breadcrumbs.                                                                                                                                     |
| **SSRF guard**           | The hardened fetcher: resolves DNS, rejects private ranges after resolution, re-checks every redirect, caps at 3 hops / 2 MB / 8 s, HTTPS only.                                                                                                                                         |
| **Shortcode**            | The `nanoid(8)` identifier used in public short links (`newNumericOtp` generates 6-digit challenge OTPs for email reauth).                                                                                                                                                              |
| **OTP hash**             | HMAC-SHA256 digest of a reauthentication challenge OTP (`hashOtpCode`), scoped by challenge id and salted (D202c).                                                                                                                                                                      |
| **jti**                  | The unique token id carried by a signed token so the consuming flow can enforce single use; Spec 2 supplies it, Specs 4/9/12 enforce it.                                                                                                                                                |
| **Timing token**         | A signed form token with a 2 s minimum fill and 30 min maximum age (D99), injected from `@saas/config/defaults`.                                                                                                                                                                        |
| **Block event**          | The closed D91 log shape for a rejected URL: reason, host, resolvedIp, requestId and optional actor/link ids — never a URL or body.                                                                                                                                                     |
| **Scoped frame-src**     | The optional `frame-src` directive added by `contentSecurityPolicy` only when the caller supplies exact frame origins, used for D236 provider embeds after activation and consent; no wildcard, and omitted/empty keeps the baseline policy (`T06.07`).                                 |
| **Shared header policy** | `securityHeaders` and `contentSecurityPolicy` implemented in the dependency-free `@saas/config/headers` leaf and re-exported by this package (`lib/headers.ts`), so the API, SPA and marketing profile emit one strict policy without crossing package boundaries (`T06.07`, `T07.01`). |

## Boundaries

- Imported by `apps/api` only. Keys and the validated environment are injected by the caller; this package never reads `process.env` or holds a secret.
- Uses `node:crypto`; never `Math.random()`.
- The rate-limit hook is API-only. It never runs on a Worker, and it never stores a raw IP or email as a key.
