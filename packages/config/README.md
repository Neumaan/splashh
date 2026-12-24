# `@saas/config`

The single source of truth for anything a product decision can change: site metadata, PWA policy, plans, routes, limits, defaults and social network policy.

## Status

Live. The settled Spec 2 decisions are encoded as typed values with Vitest invariants (D76-D118, D156-D162), alongside the Spec 6 social network host policy (D235), editor working-copy bounds (D231–D232), schedule input/zone bounds (D237), image media bounds and public media path (T06.11, D228, D234, D238, D239), and the Spec 7 public profile routes, deploy-versioned normalized cache-key/verified-public permission policy, shared security/CSP header policy and beacon bounds (T07.01, D134, D223). A change ships as a config pull request, `pnpm verify` and a deploy (D80).

## Design

Ten independent root entry points plus the package root, implementation in `lib/`, no aggregate barrel (D78, D39, D43). Marketing bundles the entries it needs, so importing `site` must not drag in plan quotas. Validation is `as const satisfies` plus the invariant suite — there is no runtime validator and no runtime dependency (D80).

| Entry                | Owns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Decisions                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `site.ts`            | Product name, canonical origin, `app.`/`api.` subdomains, `www` redirect, support address, tagline, sender names, languages, approved brand assets, PWA policy (`site.pwa`), verified legal identity                                                                                                                                                                                                                                                                                                                                                                                      | D95, D108, D117, D156-D158, D214, D215, D220, D226                                        |
| `plans.ts`           | The `pro` plan, intervals, Dodo product-id env names, quotas, `entitlementsFor`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | D75, D76, D97, D98, D109, D115                                                            |
| `routes.ts`          | Typed route builders by surface (including the Spec 7 marketing profile pattern and public profile API/beacon routes), slug rules, reserved slugs, app `/media` route and public `/media/{assetId}` path                                                                                                                                                                                                                                                                                                                                                                                  | D79, D95, D96, D238, D134                                                                 |
| `limits.ts`          | Rate limits, per-IP bursts, Upstash and Inngest budgets, click buffer, ops retention, uploads, text and sending limits, page-document content bounds (D233), publish-review field-path bound (`content.reviewFieldMaxChars`, T06.12), Pages management batch and search bounds (D234), editor undo/pending-input/backup bounds (D231, D232), schedule input and creator-zone bounds (D237), image media pipeline/quota/library bounds (D238–D239), public cache verified ceiling/normalized query filters/edge TTL/short deploy-id length and fallback, and public beacon bounds (T07.01) | D86, D87, D113, D114, D116, D119, D123, D140, D160-D162, D231-D234, D237-D239, D134, D223 |
| `defaults.ts`        | Double opt-in, reminder, confirmation TTL, timing token, badge, analytics retention, static flags                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | D77, D98, D99, D117, D135                                                                 |
| `link-visuals.ts`    | Curated `linkIconKeys` allow-list and `LinkIconKey` for the optional Link block icon visual (D235, T06.05)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | D235                                                                                      |
| `social.ts`          | Social/contact network address kinds and allowed hosts (`socialNetworkPolicy`) for destination validation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | D235                                                                                      |
| `provider-embeds.ts` | Exact D236 provider-embed allow-list: `providerEmbedKinds`, `providerEmbedProviderIds`, `providerEmbedPolicy` (approved HTTPS share hosts, canonical origins, official embed origins) and the derived `providerEmbedFrameOrigins` for scoped `frame-src` (T06.07)                                                                                                                                                                                                                                                                                                                         | D20, D224, D236                                                                           |
| `headers.ts`         | Shared `securityHeaders` and `contentSecurityPolicy` (strict `script-src 'self'`, optional exact `frameSources` only), re-exported by `@saas/security` and imported directly by hosts that cannot depend on it (T07.01)                                                                                                                                                                                                                                                                                                                                                                   | D110, D236, T06.07, T07.01                                                                |
| `public-cache.ts`    | Deploy-versioned public profile cache key with source/campaign normalization, five-minute verified-public permission and renewal policy (inherited `Age`, visibility-transition bound) and cache/CDN/surrogate header decisions (T07.01)                                                                                                                                                                                                                                                                                                                                                  | D18a, D134, T07.01                                                                        |

Quotas and rate limits are different types in different files: a quota is a plan entitlement (`plans.ts`), a rate limit is an abuse throttle (`limits.ts`). `plans.ts` also exports the `Plan` type so consumers import the config-owned shape instead of re-declaring it.

Static product flags live in `defaults.flags`. Runtime operational switches (for example pausing sending) belong to the Spec 3 `settings` table; this package does not create it (D135).

`site.assets` and `site.legalIdentity` are deliberately empty/null until the reviewed artwork (O-S5-02) and the operator-verified legal name and postal address (O-S5-03) exist. Consumers must branch on `null`/`verified` and omit the surface; no placeholder image, invented address or unverified legal text is allowed (D220). `site.pwa` owns the manifest, service-worker and offline-fallback paths, scope, start URL, display mode, cache/update/lock names and the token names mapped to manifest colors; `site.assets.pwaIcons` stays empty until approved icons land (O-S5-02), and generated manifests omit the icon list until then.

## Boundary

- Leaf package: imports nothing from the workspace, no Node API, no secrets.
- Read by every app and package, including the Workers build.
- Exported as source; no build step (D8).

## Entry points

| Export path                    | File                 |
| ------------------------------ | -------------------- |
| `@saas/config`                 | `index.ts`           |
| `@saas/config/site`            | `site.ts`            |
| `@saas/config/plans`           | `plans.ts`           |
| `@saas/config/routes`          | `routes.ts`          |
| `@saas/config/limits`          | `limits.ts`          |
| `@saas/config/defaults`        | `defaults.ts`        |
| `@saas/config/link-visuals`    | `link-visuals.ts`    |
| `@saas/config/social`          | `social.ts`          |
| `@saas/config/provider-embeds` | `provider-embeds.ts` |
| `@saas/config/headers`         | `headers.ts`         |
| `@saas/config/public-cache`    | `public-cache.ts`    |

## Tests

- `tests/invariants.test.ts` — concrete decided values, unique and well-formed paths, positive integers, unique plan ids, lowercase URL-safe reserved slugs.
- `tests/routes.test.ts` — every declared route has a file on disk.
- `tests/product-name.test.ts` — builds a consumer with esbuild against a copied `site.ts`, changes only the product name and greps the built output.
- `tests/types.test.ts` — `expect-type` pins for the public signatures.
- `tests/pwa.test.ts` ? PWA paths/values, root-relative non-API paths, and empty `pwaIcons` policy until O-S5-02.
- `tests/social.test.ts` — the twelve D235 networks, their decided hosts and address kinds.
- `tests/provider-embeds.test.ts` — D236 provider allow-list values, unique share hosts, exact HTTPS origins and derived frame origins.
- `tests/public-cache.test.ts` — deploy-versioned key normalization, tagged/untagged parity, five-minute permission at t0/t0+4m/t0+5m, inherited `Age`, visibility-transition bound and fresh-verification-only renewal.
- `tests/routes.test.ts` / `tests/invariants.test.ts` — Spec 7 public route/config bounds and invariants; the shared header/CSP policy is pinned by `packages/security/tests/headers.test.ts` through the re-export.
