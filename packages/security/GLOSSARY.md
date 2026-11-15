# Glossary — `@saas/security`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term           | Meaning here                                                                                                                                    |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Rate limit** | A sliding-window counter in Upstash, keyed by route and role.                                                                                   |
| **HMAC check** | Constant-time verification of an inbound webhook signature over the raw body.                                                                   |
| **SSRF guard** | The hardened fetcher: resolves DNS, rejects private ranges after resolution, re-checks every redirect, caps at 3 hops / 2 MB / 8 s, HTTPS only. |
| **Shortcode**  | The `nanoid(8)` identifier used in public short links.                                                                                          |

## Boundaries

- Imported by `apps/api` only; it reads secrets and makes outbound calls.
- Uses `node:crypto`; never `Math.random()`.
