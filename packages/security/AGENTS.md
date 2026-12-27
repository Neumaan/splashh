# Working in `@saas/security`

## What this package owns

Cryptography, tokens, rate-limit primitives and the SSRF guard.

## What it must never do

- **Constant time, always.** Signatures and tokens are compared with `timingSafeEqual`, never `===`.
- **Never `Math.random()`** for anything a user can see or reuse.
- **The SSRF guard is the only way to fetch a user-supplied URL.** No exceptions, no "just this once". `inspectUserUrlChain` must share `runGuard` internally rather than duplicating redirect/DNS/socket logic (T07.05).
- **Check after resolution, not before.** A hostname that resolves to a private range is rejected; every redirect is re-checked.
- **Rate limits come from `@saas/config`.** A quota is a plan entitlement; this package only enforces abuse throttles. Short-link code length and alphabet are config-owned too (`limits.shortLinks`), never a local literal (T07.03).
- **Per-hop policy is a guard hook, not a second fetcher.** `createGuardedSession` runs `beforeHop` after URL/DNS validation before every hop (including redirects), pins each hop to its checked address, and hands the hook a capability-scoped policy session for its own policy fetches; ordinary callers cannot bypass the hook, and policy fetches consume the shared deadline, cumulative byte budget and hop limit. Mandatory safety inspection keeps its own separate policy and budget; never weaken the shared budgets or accept a policy result cached beyond its permitted freshness (T07.04).

- **Webhook signatures verify the raw bytes.** Never a re-serialized object, never a parsed body; a malformed or stale request is `false`, not a thrown error.
- **Replay tests freeze `Date`.** The Dodo SDK owns the replay clock, so a test must use `vi.useFakeTimers()` rather than `Date.now()` for a signed window.
- **The scrubber is shared.** Sentry events and breadcrumbs pass through `scrubSensitive`; the redaction list lives here so all three apps agree.
- **No secret is logged.** Signature failures report a reason and ids, never the payload, key or header.
- **CSP stays strict.** `contentSecurityPolicy` never adds `'unsafe-inline'` to `script-src` and emits `frame-src` only when the caller supplies exact frame origins (the D236 `providerEmbedFrameOrigins`); never emit a wildcard frame source or add a default frame allowance (T06.07). The implementation lives in the dependency-free `@saas/config/headers` leaf and this package re-exports it, so hosts with a narrower boundary emit the same policy (T07.01).
- **Hashing comes from `node:crypto` here.** `sha256Hex` is the only SHA-256 helper consumers use for content hashes; never write a second hash implementation or use `Math.random()` for identifiers (T07.02). `deriveHmacToken` is the only deterministic HMAC derivative for stored-hash public capabilities (purpose-separated, base64url, e.g. visitor report follow-up references, T07.06); never hand-roll HMAC or persist its plaintext output as a secret.
