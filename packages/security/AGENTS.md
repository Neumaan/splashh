# Working in `@saas/security`

## What this package owns

Cryptography, tokens, rate-limit primitives and the SSRF guard.

## What it must never do

- **Constant time, always.** Signatures and tokens are compared with `timingSafeEqual`, never `===`.
- **Never `Math.random()`** for anything a user can see or reuse.
- **The SSRF guard is the only way to fetch a user-supplied URL.** No exceptions, no "just this once".
- **Check after resolution, not before.** A hostname that resolves to a private range is rejected; every redirect is re-checked.
- **Rate limits come from `@saas/config`.** A quota is a plan entitlement; this package only enforces abuse throttles.
