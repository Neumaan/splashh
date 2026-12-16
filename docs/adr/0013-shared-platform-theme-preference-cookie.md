# Shared platform theme preference cookie

**Status:** accepted (from D206, 2026-12-14)

## Context

Marketing and dashboard use sibling hosts. A browser-local preference stored only in one origin cannot carry the user's explicit color-mode choice between them. D133's host-only authentication cookie posture must remain intact, and public cacheable HTML must not vary by personal preference.

## Decision

Use a small, non-auth theme preference cookie scoped to the configured parent domain. Store an explicit System/Light/Dark selection for a configured 365 days, renewing only when the user changes it. This is a narrowly documented exception to D133 for the preference alone. Authentication cookies retain their separate host-only, Secure, HttpOnly requirements.

## Consequences

Apply the validated preference before first paint and resync on navigation/tab focus. System follows device preference; invalid/missing/expired values use System. Name/domain/lifetime/default live in config. The preference must be readable by platform frontend code and is never trusted for identity, authorization or creator appearance.

Keep cached public HTML/cache keys independent of preference and avoid cookie-varying responses or Set-Cookie on cacheable pages. Include actual storage purpose/retention in the inventory and obtain Spec 15 classification before release. Implementation must verify cross-host behavior, expiry/system changes, no flash and cache independence through real tests and `pnpm verify`; recording the ADR does not deliver that behavior.
