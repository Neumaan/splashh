# `@saas/security`

Rate limiting, HMAC verification, crypto utilities and the SSRF guard. Imported by `apps/api` only.

## Status

The SSRF guard, field encryption (`lib/encryption.ts`), signed tokens with a unique `jti`, the form timing token, random helpers, SHA-256 hex hashing (`sha256Hex`, T07.02), rate-limit primitives, bot-protection helpers, webhook signature verification (`lib/webhooks.ts`), the Sentry scrubber and the response header helpers (`lib/headers.ts`: re-exporting `@saas/config/headers` `securityHeaders` and `contentSecurityPolicy` with optional exact `frameSources` for a D236 scoped `frame-src`) are implemented. The public signatures are pinned by `tests/types.test.ts`; the Fastify `preHandler` that consumes the limiters lands in Spec 4 (D131).

T07.04 extends the guard with `createGuardedSession(options?)`: one guarded fetch session sharing the configured deadline, cumulative response-byte budget and hop limit across a page request, its guarded robots-policy and image requests and redirects. A `beforeHop` policy hook runs after URL, DNS and range validation before every hop (including redirect hops) and receives a capability-scoped `GuardedPolicySession` for its own policy fetches; ordinary session callers cannot bypass the hook, and page, policy and image work count against the same session budgets. Mandatory safety inspection keeps its separate policy and budget. HTTP 304 is returned as a non-redirect response with validators so policy caches can revalidate.

`pnpm mutation:security` runs Stryker. `lib/ip.ts` is at 100%; `lib/ssrf.ts` is ~96% with only defensive or equivalent branches surviving. The gate is 90%, not 100%: the valid-CIDR table throws at module load when mutated into an invalid network, which Stryker reports as a runtime error rather than a kill.

## Public surface

- `fetchUserUrl(input, options?)` — the only way to fetch a user-supplied URL. Returns the final URL, status, content type and body.
- `createGuardedSession(options?)` — a single guarded fetch session with shared deadline, cumulative byte budget and hop limit. `beforeHop` enforces a per-hop policy (e.g. robots permission) before every request and receives a capability-scoped `GuardedPolicySession` for policy fetches that share the same budgets; 304 responses preserve `ETag`/`Last-Modified` for revalidation.
- `assertSafeUrl(url)` — the URL-only checks, for callers that need validation without a request.
- `isPublicAddress(address)` — the range check. `BlockList` maps IPv4-mapped IPv6, both dotted and hex, onto the IPv4 rules.
- `SsrfError` with a machine-readable `reason`; every rejection emits one structured D91 block event with no URL or body.
- `encrypt` / `decrypt` / `reencrypt` with the `sp1` envelope, HKDF purpose keys and lazy re-keying; `DecryptionError` is typed.
- `issueToken` / `verifyToken` for booking, unsubscribe, confirmation and downloads; `issueTimingToken` / `verifyTimingToken` for public forms.
- `buildRateLimitKey`, `slidingWindow`, `failOpen`, `createUpstashCheck` — functions only, no Fastify hook.
- `honeypotIsClean`, `verifyTurnstile`, `setSsrfBreadcrumb` and random helpers. `newShortcode` builds the lowercase base36 public short-link code with `limits.shortLinks.codeLength` from `@saas/config` (T07.03); uniqueness is enforced by the database, not here.
- `sha256Hex(input)` — UTF-8 SHA-256 hex digest through `node:crypto` for stable content hashing (publication revisions, T07.02).
- `deriveHmacToken(secret, purpose, value)` — deterministic base64url HMAC-SHA256 derivative with purpose separation for stable public capabilities whose database row stores only a hash (visitor report follow-up references, T07.06).
- `verifyDodoSignature(input)` — the Dodo SDK's Standard Webhooks `unwrap` over the raw bytes, with its five-minute tolerance (D141, O-S3-02).
- `verifyResendSignature(input)` and `signSvixPayload(input)` — Svix v1 HMAC-SHA256 over `${id}.${timestamp}.${rawBody}`, constant-time compare and the config replay window. The signer exists for tests and the local replay script.
- `scrubSensitive(value)` — the shared shape-preserving scrubber for Sentry events and breadcrumbs; it removes emails, bearer tokens, `sp1.`/`sk_`/`re_` prefixes and secret-named fields.
- `securityHeaders` and `contentSecurityPolicy({ apiOrigin, frameSources? })` — fixed security headers plus the baseline eight-directive CSP (`script-src 'self'`, no inline scripts). `frameSources` adds a `frame-src` directive only when it contains exact origins (never wildcards); omitted or empty keeps the baseline policy unchanged (D236, T06.07).

## The guard's rules

- **HTTPS on port 443 only.** No `http:`, `file:`, `data:`, embedded credentials, or alternate ports.
- **Resolve, then reject if any answer is non-public** — loopback, private, CGNAT, link-local (cloud metadata), multicast, reserved, ULA. One bad answer rejects the host.
- **Pin the socket to the checked address.** The guard creates a per-hop undici `Agent`; the connector never re-resolves, so a DNS-rebinding race cannot swap in a private address.
- **Manual redirects, at most 3.** Every hop repeats the URL, DNS and range checks; a redirect to `http://169.254.169.254/` fails on the protocol before any connection.
- **One 8-second deadline** shared by every hop, and a **2 MB cap enforced while reading**, not from `Content-Length`.
- **Per-hop policy shares the budgets.** `createGuardedSession` runs `beforeHop` after URL, DNS and range validation on every hop, including redirects, and its policy fetches draw from the same deadline, cumulative byte budget and hop limit; only the guard's own redirect statuses count as hops (304 is not a redirect).
- **Content type is returned, not judged.** An unfurler expects HTML; an avatar fetch expects an image. The caller rejects what it did not ask for.

## Boundary

- Node-only (`node:dns`, `node:net`, undici); never imported by a Worker or the SPA, and the dependency-cruiser edges enforce that.
- Quotas come from `@saas/config`. No literal rate limits in this package.

## Entry points

| Export path      | File       |
| ---------------- | ---------- |
| `@saas/security` | `index.ts` |

## Config keys

`RATE_LIMIT_SALT`, `SENSITIVE_DATA_KEYS`, `SENSITIVE_DATA_KEY_ID`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`. They are never read here: the validated environment object is passed in by `apps/api`, and this package only consumes the policy values it holds (`@saas/config/limits`, `/defaults`, `/site`).
