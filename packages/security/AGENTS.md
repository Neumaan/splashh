# Working in `@saas/security`

## Rules

- **Constant time, always.** Signatures and tokens are compared with `timingSafeEqual`, never `===`.
- **Never `Math.random()`** for anything a user can see or reuse.
- **The SSRF guard is the only way to fetch a user-supplied URL.** No exceptions, no "just this once".
- **Check after resolution, not before.** A hostname that resolves to a private range is rejected; every redirect is re-checked.
- **Quotas come from `@saas/config`.** No literal rate limits in this package.
