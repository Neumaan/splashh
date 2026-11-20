# `@saas/security`

Rate limiting, HMAC verification, crypto utilities and the SSRF guard. Imported by `apps/api` only.

## Status

The SSRF guard is implemented (`lib/ip.ts`, `lib/ssrf.ts`, tests in `tests/`). The public signatures are pinned by `tests/types.test.ts`. Rate limiting, HMAC and shortcode generation land with the routes that need them.

`pnpm mutation:security` runs Stryker. `lib/ip.ts` is at 100%; `lib/ssrf.ts` is ~94% with only equivalent defensive branches surviving. The gate is 90%, not 100%: the valid-CIDR table throws at module load when mutated into an invalid network, which Stryker reports as a runtime error rather than a kill.

## Public surface

- `fetchUserUrl(input, options?)` — the only way to fetch a user-supplied URL. Returns the final URL, status, content type and body.
- `assertSafeUrl(url)` — the URL-only checks, for callers that need validation without a request.
- `isPublicAddress(address)` — the range check. `BlockList` maps IPv4-mapped IPv6, both dotted and hex, onto the IPv4 rules.
- `SsrfError` with a machine-readable `reason`.

## The guard's rules

- **HTTPS on port 443 only.** No `http:`, `file:`, `data:`, embedded credentials, or alternate ports.
- **Resolve, then reject if any answer is non-public** — loopback, private, CGNAT, link-local (cloud metadata), multicast, reserved, ULA. One bad answer rejects the host.
- **Pin the socket to the checked address.** The guard creates a per-hop undici `Agent`; the connector never re-resolves, so a DNS-rebinding race cannot swap in a private address.
- **Manual redirects, at most 3.** Every hop repeats the URL, DNS and range checks; a redirect to `http://169.254.169.254/` fails on the protocol before any connection.
- **One 8-second deadline** shared by every hop, and a **2 MB cap enforced while reading**, not from `Content-Length`.
- **Content type is returned, not judged.** An unfurler expects HTML; an avatar fetch expects an image. The caller rejects what it did not ask for.

## Boundary

- Node-only (`node:dns`, `node:net`, undici); never imported by a Worker or the SPA, and the dependency-cruiser edges enforce that.
- Quotas come from `@saas/config`. No literal rate limits in this package.

## Entry points

| Export path      | File       |
| ---------------- | ---------- |
| `@saas/security` | `index.ts` |
