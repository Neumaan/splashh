# Spec 2 — Core packages

Status: ready-for-agent
Category: enhancement
Source tickets: `docs/saas/phase-one-tickets.md` §7 (T02.01–T02.07)
Source decisions: `.scratch/stack-reconciliation/decisions.md` D76–D82, D84–D87, D89, D91, D93, D95–D106, D108–D118, D156–D162 (the settled Spec 2 decisions), plus D119, D123 and D140 for the config values they place in `@saas/config`, and the inherited pins D8, D22, D28, D38–D48, D60, D66–D73, D93, D104, D111, D132, D136–D139, D150
Architecture: `docs/ARCHITECTURE.md` §3, §4, §7, §8
Milestone: M0
Depends on: spec 1 (closed, commit `8442647`)
Builds: the small shared packages every other spec imports — config, environment, errors, security, rate limiting and role contracts. No product feature, no HTTP route, no screen.

---

## 0. How an agent should read this spec

This spec is the vocabulary the rest of the product is built from. There is no screen to draw, so the deliverables are **typed values, closed unions and pure helpers** whose correctness is proved by tests and by the guardrail harness Spec 1 seeded.

Five things an agent must not "improve" away:

1. **On a conflict, `decisions.md` wins.** The tickets in `docs/saas/phase-one-tickets.md` §7 were written before the grilling. Where a ticket says one thing and `decisions.md` says another, use the decision. `docs/ARCHITECTURE.md` carries the settled decisions in readable form and agrees with them.
2. **What no decision overrides stays as the ticket wrote it.** If `decisions.md` is silent on a field, variable, limit, acceptance check or test that the ticket names, keep that item in scope exactly as described. Record an open item only when a **value** is missing — never delete the item and never invent the value.
3. **No product values are invented.** Every number, name and URL comes from `decisions.md` or is a deterministic derivation of a decided value — the plan display name is the title-cased key `Pro` (D75), and a rename is a config pull request (D80/D97). The Spec 2 frontier is empty, including D156–D162. A ticket's "decided later" marker is not a value. If a genuinely new question appears, record it in `decisions.md` with the ticket it blocks (rule 14), never in code.
4. **Config is a pure leaf.** It imports no workspace package, runs no Node API, and has no runtime validation dependency. Marketing bundles it, so anything that reaches into Node breaks the Workers build.
5. **Every rule has already been proven to fail once** by Spec 1's `tests/guardrails/` harness. This spec extends that harness with the rules it introduces; it does not build a second one (D66, D93, D104).

### Source of truth and precedence

When two documents disagree, resolve it in this order. Do not guess and do not "average" the answers.

1. **`.scratch/stack-reconciliation/decisions.md` is the only truth for decisions.** For each question, the recorded answer is the one in force. Where a ticket and a decision disagree, the decision wins; where the decision log is silent, the ticket's scope item stays exactly as written.
2. **`docs/ARCHITECTURE.md` is the only architecture document.** §3 (config), §4 (security, identity, abuse, secrets) and §7.2 (error contract) are the readable restatement of the settled decisions. It is not a decision log, so the decision log wins on any decision.
3. **The source files under `docs/saas/`** — `phase-one-tickets.md`, `phase-one-specs (4).md`, `architecture (4).md`, `feature (5).md`, `prd (4).md`, `phase-one (6).md`, `techstack (5).md`, `opensource (5).md` — are consulted only when the two above are silent. The tickets file is a build decomposition, not a decision source.
4. **This spec describes the work.** It never overrides 1–3. If it appears to, the higher source is right and this spec has a bug: record it and fix the spec.

Read in this order before writing code:

1. `decisions.md` — the settled Spec 2 decisions named in the header.
2. Root `AGENTS.md` — the 15 working rules, the pins and the stop-and-ask rule.
3. `docs/ARCHITECTURE.md` §3, §4, §7.2, §8.
4. This spec, then the seven ticket subsections in §5.
5. The local `AGENTS.md`, `README.md` and `GLOSSARY.md` of every package you touch.

Use the repository vocabulary: a **creator** owns **pages**; a **page** holds **blocks**; a **slug** addresses a public page at `/@{slug}`; a **short link** is `/l/{nanoid}`; a **subscriber** has consents; an **event type** is a booking resource. A **quota** is a plan entitlement (subscribers, emails, quizzes, event types); a **rate limit** is an abuse throttle. They are different types and live in different files (`plans.ts` and `limits.ts`).

---

## 1. Problem Statement

Spec 1 made the repository safe for agents to work in. It did not give those agents anything to build against. Today every product-facing rule still lives in prose: "no hardcoded URL", "rate limits come from config", "errors use the shared vocabulary", "crypto comes from `@saas/security`". An agent following that prose has to decide, on the spot, what the product name is, what a plan costs, which slugs are reserved, which error code a duplicate row produces and which role may suspend a page. Given high commit volume, those on-the-spot answers become hard-coded values in components and one-off error strings in routes.

The underlying problem is that the decisions exist but have not been **encoded as typed values and pure functions**. Specifically:

- `@saas/config` is `export {}` with `stub: true`. There is no single place to change the product name, the domain, a plan, a route or a limit — which is the promise every architectural rule depends on.
- `@saas/errors` and `@saas/security` implement an incomplete contract. The error table, 413/415, `details` shapes and the SQLSTATE corrections are missing; sensitive-field encryption, the form timing token and structured SSRF-block logging are absent.
- Each app's `.env.example` lists variables, but nothing validates them at boot, and the names drift from the settled env contract. A missing key is discovered at the first failed request, not at startup.
- The rate-limit, bot-protection and role rules are decisions without functions. There is no key builder that keeps a raw IP out of Redis, no timing-token helper with the decided bounds, and no closed role union with a capability matrix. Without them, the first public write route in Spec 4 will invent its own.

For the owner, the failure mode is the same as in Spec 1, one layer up: **a decision that exists in a document but not in a typed value is a decision that will be re-made by whichever agent arrives next.**

---

## 2. Solution

Encode every settled Spec 2 decision as a typed, testable value in the shared packages, and prove the encoding with pure tests plus the guardrail harness.

When this spec is done:

- `@saas/config` exposes five root entry points — `site`, `plans`, `routes`, `limits`, `defaults` — with all values from the decision log, validated by compile-time `as const satisfies` and Vitest invariants. Changing the product name in `site.ts` changes the interface, emails and metadata with no other code change.
- Each app validates its environment at boot with `@t3-oss/env-core`; a missing required key stops startup and prints only the key's name. Optional keys turn their feature off. `.env.example` and the schemas cannot drift.
- `@saas/errors` owns one closed `ErrorCode` union and one code→status→meaning→retryable table, the settled `details` shapes, and the corrected SQLSTATE map. Every response carries a request id; no driver text reaches a client.
- `@saas/security` adds sensitive-field encryption (AES-256-GCM, HKDF purpose keys, a versioned key ring, AAD bound to owner and field), the signed form timing token with the decided bounds, and structured SSRF-block logging. The existing `fetchUserUrl` guard is confirmed against every acceptance case.
- Rate-limit and bot-protection primitives exist as functions: the key builder that HMAC-salts identity, the sliding-window wrapper bound to `limits.ts`, the 429 result with `Retry-After`, fail-open behaviour, the honeypot/timing-token pair, and the Turnstile verifier with the decided failure policy. No Fastify hook is mounted here.
- The role contract is a closed `creator | admin` union with the full capability matrix, plus the shapes of `requireRole` and `requireOwner`. No Better Auth wiring, no database, no admin endpoint — those arrive with Specs 3 and 4.
- The `tests/guardrails/` harness gains fixtures for hand-written crypto, literal routes, config invariants, environment validation, unscoped queries and a real-package import smoke test, and each is observed failing.

The measure of success is negative, as in Spec 1: an agent who tries to hard-code a domain, invent an error code, reach for `node:crypto` outside `@saas/security`, or write a quota literal gets a failure that names the rule and the file.

---

## 3. Current state — what already exists

Factual inventory as of 2026-11-20, after Spec 1 closed at commit `8442647`. An agent must verify it before starting; the repo moves.

### 3.1 Present and working

| Area                 | What exists                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace            | pnpm 12.8.1, Node `>=26`, 13-step `pnpm verify`, Lefthook, Renovate, `.npmrc`, `tests/guardrails/` seeded by Spec 1.                                                                                                                                                                                                                                                                                                                                       |
| `@saas/config`       | `index.ts` is `export {}`; `package.json` exports only `.` and carries `stub: true`. No `site.ts`, `plans.ts`, `routes.ts`, `limits.ts` or `defaults.ts`. Zero tests.                                                                                                                                                                                                                                                                                      |
| `@saas/errors`       | Real implementation: `AppError` family (`AppError`, `BadRequestError`, `ConflictError`, `NotFoundError`, `UpstreamError`), `assertFound`, `safeFetch` (ky), `safeTry`, `pgCode`, `sanitizeDatabaseError`. Tests: `errors.test.ts`, `properties.test.ts`, `types.test.ts`. `ky@^2.2.0` is its only runtime dependency. `stub: true` still set.                                                                                                              |
| `@saas/security`     | Real implementation: `isPublicAddress` (IPv4/IPv6, CIDR table), `fetchUserUrl` with manual redirects, pinned socket, 2 MB cap and 8 s deadline, `assertSafeUrl`, `SsrfError`/`SsrfReason`, HMAC `safeEqual` and `verifyWebhookSignature`, `newToken`/`newShortcode`, security headers. Eight test files, `expect-type` type tests, fast-check properties, a Stryker config at the 90% gate. Runtime deps `ky`, `nanoid`, `undici`. `stub: true` still set. |
| `@saas/auth`         | Only `isPreviewHost` in `lib/preview.ts` plus three test files; `stub: true`. `package.json` already declares `@saas/config`, `@saas/db`, `@upstash/redis` and `better-auth`, none of which are wired.                                                                                                                                                                                                                                                     |
| Other packages       | `api-contract` has a `strict-objects` contract test; `db` has `lib/retry.ts` and `tests/retry.test.ts`; `email`, `ui` and the apps are shells. All carry the three doc files and the two required `AGENTS.md` headings from Spec 1.                                                                                                                                                                                                                        |
| Environment examples | `apps/{api,web,marketing}/.env.example` exist. The API example already names `RATE_LIMIT_SALT`, `SENSITIVE_DATA_KEYS`/`SENSITIVE_DATA_KEY_ID` and Resend/Dodo keys, but nothing validates them or cross-checks the list.                                                                                                                                                                                                                                   |
| Docs                 | `docs/ARCHITECTURE.md` §3, §4, §7.2 and §8 already restate the settled decisions in readable form. `docs/adr/` holds ADRs 0001–0009 plus the template.                                                                                                                                                                                                                                                                                                     |
| Test tooling         | One root `vitest.config.ts` (a project per environment arrives with Spec 3's Postgres suite, D138), fast-check at 200 cases, `expect-type`, MSW sanctioned by D73 but no handlers yet, Stryker `auth` 100% / `security` 90%.                                                                                                                                                                                                                               |

### 3.2 Recorded but not applied (the work of this spec)

| Gap                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Five config entry points do not exist; config is `export {}` with no invariants or tests (D78, D80).                                                             |
| No canonical origin, `/@{slug}` namespace, slug validator or reserved list anywhere in code (D95, D96).                                                          |
| No plan, quota, budget, click-buffer or badge values (D76, D97, D98, D109, D113, D116, D117).                                                                    |
| No typed route builders and no route-file-on-disk test (D79).                                                                                                    |
| No `src/env.ts` in any app; no fail-fast boot; no `.env.example` parity test (D81).                                                                              |
| No `docs/secrets.md`; secrets inventory, owner, rotation cadence and leak response exist only in the decision log (D82, D110).                                   |
| The closed error table, 413/415, `details` shapes and corrected SQLSTATE map are absent (D103).                                                                  |
| No sensitive-field encryption, key ring, HKDF purpose keys or typed `DecryptionError` (D89, D100).                                                               |
| No signed timing-token helper with the decided bounds (D99).                                                                                                     |
| `fetchUserUrl` does not yet emit the structured, PII-free block log (D91).                                                                                       |
| No rate-limit key builder, sliding-window wrapper, 429 result, Turnstile verifier or Redis test shim (D85–D87, D102, D106, D114).                                |
| No closed role union, no capability matrix, no `requireRole`/`requireOwner` contract (D84, D118).                                                                |
| The guardrail harness has no fixtures for crypto, route literals, config invariants, environment, unscoped queries or the real-package import smoke (D93, D104). |
| Every acceptance list in §5 is unmet; no package in this spec has cleared its `stub` flag.                                                                       |

### 3.3 Verified facts the agent can rely on

- `fetchUserUrl` already implements the SSRF contract mechanically (HTTPS/443, resolve-and-reject every answer, socket pinning, manual redirects with a three-hop cap, 2 MB read cap, one 8 s deadline, `retry: 0`, `redirect: "manual"`, `credentials: "omit"`). The work is verification, logging, a user agent and named constants — not a rewrite.
- `safeFetch` is a configured ky instance with an 8-second timeout and GET-only retries (D28). Do not add a second HTTP client.
- Config is read by marketing, which is a Workers build. Config must stay free of Node APIs and workspace imports (package `AGENTS.md`).
- `@saas/security` is Node-only. Its rate-limit and crypto helpers cannot run in a Worker (D85).
- `@saas/errors` is a leaf and browser-safe; `@saas/api-contract` carries no Node or Fastify import (D22, D147).

---

## 4. User Stories

1. As a maintainer, I want the product name to live in one config entry, so that a rename reaches the interface, emails and metadata without a code change.
2. As a maintainer, I want the canonical origin, the `app.` and `api.` subdomains and the `www` redirect in `site.ts`, so that no component hardcodes a domain.
3. As a maintainer, I want `splashh.me` canonical and `www` a redirect, so that SEO authority is not split across origins.
4. As a maintainer, I want support email in config, so that changing the support address is a config pull request.
5. As a maintainer, I want no social links in config until the accounts exist, so that the package contains no placeholder fields.
6. As a creator, I want one `pro` plan at a published price, so that I know exactly what I am buying.
7. As a maintainer, I want monthly and annual intervals as two Dodo products with ids from environment variables, so that a price change is a new product plus an env id, not a code edit.
8. As a maintainer, I want displayed prices, intervals and tax/FX labels in config, so that UI and checkout copy come from one place.
9. As a maintainer, I want quotas for subscribers, marketing emails, quizzes, event types, version history, custom CSS, embeds and uploaded fonts, so that a quota is a typed entitlement and not a literal in a route.
10. As a maintainer, I want every quota per creator and pages unlimited, so that the plan matches the decided data model.
11. As a maintainer, I want `teamSeats: 1` to be a truthful description of a one-person account and not the start of a team feature, so that no invitation UI is implied.
12. As a maintainer, I want a pure `entitlementsFor(planId)` function, so that the shape an enforcement spec consumes is defined before enforcement exists.
13. As a maintainer, I want config validated by `as const satisfies` and Vitest invariants, so that a broken path, a duplicate route or a non-positive limit fails `pnpm verify` without a runtime validator.
14. As a maintainer, I want config to have no runtime dependency and no Node API, so that the marketing Worker can bundle it.
15. As a maintainer, I want config split into five small root entry points with no aggregate barrel, so that marketing does not bundle plan quotas.
16. As a maintainer, I want a repo test that maps every declared marketing route to a file on disk and every app route to a route module, so that config and the filesystem cannot drift.
17. As a creator, I want my page at `https://splashh.me/@{slug}`, so that my slug can never collide with a product route.
18. As a maintainer, I want a slug validator (3–30 characters, lowercase `a-z0-9-`, no leading/trailing hyphen, no `--`, not all digits), so that a bad slug is refused with a clear reason.
19. As a maintainer, I want a reserved list of brand, impersonation and system names only, so that `pricing` and `blog` do not need reserving under `/@{slug}`.
20. As a maintainer, I want per-route rate limits, the Upstash command budget, click-buffer intervals and ops thresholds in `limits.ts`, so that an abuse throttle can be retuned without a deploy.
21. As a maintainer, I want per-IP ceilings separate from per-email and per-creator limits, so that IP values act as burst protection while the real limit is per identity.
22. As a maintainer, I want the in-memory click buffer's flush intervals in config, so that the storage tiers are fixed while the timings can change.
23. As a maintainer, I want double opt-in, one 12-hour booking reminder, an 8-hour confirmation TTL and the badge defaults in config, so that product defaults are data rather than a branch in a component.
24. As a maintainer, I want the "Made with Splashh" badge on by default and removable, so that the decision is visible and changeable in one place.
25. As a maintainer, I want custom domains absent from `plans.ts` and the UI, so that phase one does not promise routing work that has no design.
26. As a maintainer, I want analytics retention set to lifetime, so that "forever" is not represented by an arbitrary expiry number.
27. As a developer, I want each app to validate its environment at boot with the right prefix, so that a bad deploy fails immediately instead of at the first request.
28. As a developer, I want a missing required variable to stop startup and name only the variable, so that I can fix it without a secret appearing in a log.
29. As a developer, I want an empty string treated as undefined, so that `KEY=` in a copied `.env` does not count as configured.
30. As a maintainer, I want optional provider keys to disable their feature, so that an unconfigured provider is off rather than faked.
31. As an operator, I want `/health` to report booleans and never values, so that a probe cannot leak configuration.
32. As a maintainer, I want a test that asserts every schema key appears in that app's `.env.example`, so that the example and the validator cannot drift.
33. As a developer, I want no code to read `process.env` directly, so that every read is validated and typed.
34. As a maintainer, I want secrets in platform-native stores and a `docs/secrets.md` inventory, so that owner, rotation and leak response are written down without adopting a hosted sync service.
35. As a maintainer, I want gitleaks to remain the only secret scanner, so that no second tool duplicates the gate.
36. As a developer, I want error codes to come from one closed union, so that a client has a stable set of cases to switch on.
37. As a maintainer, I want one table mapping a code to its status, meaning and retryability, so that adding a code is a single-file change.
38. As a maintainer, I want `PAYLOAD_TOO_LARGE` and `UNSUPPORTED_MEDIA_TYPE` in the union now, so that uploads and forms do not force a second contract change.
39. As a developer, I want `message` to be developer-facing English and the UI to localize by code, so that a server string is never the source of translated copy.
40. As a client, I want `details` with documented shapes for validation, quota, rate limit and upstream failures, so that I can render a specific error without parsing prose.
41. As a client, I want `details` to carry no driver text or raw values, so that a database error cannot leak a table name.
42. As a maintainer, I want every error response to carry a request id, so that a report can be traced to one request.
43. As a maintainer, I want the SQLSTATE map corrected so that a foreign-key failure is a conflict and a Neon suspend is a retryable upstream failure.
44. As a developer, I want `assertFound` instead of an undefined check, so that a missing row is a 404 rather than a silent continue.
45. As a developer, I want `safeTry` to keep its discriminated tuple type, so that error handling is exhaustively checked.
46. As a developer, I want `safeFetch` to be the only general outbound client with an 8-second timeout and GET-only retries, so that no call site can opt out of the policy.
47. As a developer, I want `sanitizeDatabaseError` to map a Postgres code and never expose SQL, so that the client sees a stable code only.
48. As a developer, I want `57P01` retried exactly once, so that a second retry does not hide a real outage.
49. As a maintainer, I want type tests pinning the public signatures of the shared packages, so that a widened type fails compilation even when runtime tests pass.
50. As a developer, I want random values to come only from `@saas/security` wrappers around `node:crypto`, so that no one reaches for `Math.random`.
51. As a developer, I want HMAC signing and constant-time verification in `@saas/security`, so that signatures cannot be compared with `===`.
52. As a developer, I want signed tokens carrying payload, expiry, purpose and a unique id, so that a token from one flow cannot be used in another and the consuming flow can enforce single use.
53. As a developer, I want a token to fail after expiry, with the wrong purpose or if altered, so that a leaked link has a bounded life.
54. As a developer, I want short codes from `nanoid` with a fixed length, so that public short links are compact and collision-retried.
55. As a maintainer, I want sensitive fields encrypted with AES-256-GCM and HKDF-derived purpose keys, so that a ciphertext for one purpose cannot be decrypted as another.
56. As a maintainer, I want an envelope carrying a key id, so that keys can be rotated without re-encrypting everything at once.
57. As a maintainer, I want additional authenticated data bound to owner, field and purpose, so that a ciphertext moved to another creator fails.
58. As a maintainer, I want reads to re-encrypt lazily under the current key, so that rotation is eventual and does not need a migration.
59. As a developer, I want a typed `DecryptionError`, so that a bad ciphertext is distinguishable from a missing key.
60. As a maintainer, I want tamper, wrong-AAD, wrong-key, wrong-purpose and truncation tests, so that the encryption design is proven rather than described.
61. As a maintainer, I want an ADR for the encryption design, so that the hard-to-reverse choice is recorded with its consequences.
62. As a developer, I want a signed timing token with a 2-second minimum fill and a 30-minute maximum age on public forms, so that instant bots are caught without punishing fast humans.
63. As a developer, I want the honeypot to stay alongside the timing token, so that protection does not depend on one signal.
64. As a maintainer, I want a Turnstile verifier that fails open on a siteverify network error or timeout and closed on a missing or invalid token, so that a Cloudflare outage does not lock out sign-in while a bot cannot skip the check.
65. As a maintainer, I want Turnstile on dashboard sign-up, sign-in and password reset only, so that creator-facing pages carry no captcha widget.
66. As a maintainer, I want Bot Fight Mode off and no Cloudflare edge rate rule, so that the unproxied API is not challenged and no second edge dependency appears.
67. As a maintainer, I want `fetchUserUrl` to reject HTTP, loopback, private, link-local and metadata addresses in both IP families, so that a creator-submitted URL cannot reach internal services.
68. As a maintainer, I want every DNS answer checked and the socket pinned to the checked address, so that DNS rebinding cannot bypass the check.
69. As a maintainer, I want redirects re-checked and capped at three, so that a public host cannot redirect into a private one.
70. As a maintainer, I want a 2 MB response cap and one 8-second deadline, so that a slow or huge response cannot hold a request.
71. As a maintainer, I want a clear user agent on guarded fetches, so that a target can identify the caller.
72. As a developer, I want a structured block result with a closed reason union, so that I can tell a creator why a URL was rejected.
73. As a maintainer, I want blocked attempts logged with reason, host, resolved address, actor, link and request id — never the full URL or body — so that debugging does not leak personal data.
74. As a maintainer, I want no SSRF allowlist in phase one, so that there is no bypass path to maintain.
75. As a maintainer, I want rate-limit keys built from route plus an HMAC-salted identity, so that Redis never sees a raw IP or email.
76. As a maintainer, I want sliding-window limits read from `limits.ts` by route, so that a limit change is a config edit.
77. As a client, I want a 429 with `Retry-After` and `RATE_LIMITED`, so that I know when to retry.
78. As a client, I want no `X-RateLimit-*` headers, so that the response contract has one way to express a limit.
79. As an operator, I want the limiter to fail open with a Sentry error and a throttled warning log, so that an Upstash outage is not a product outage.
80. As a maintainer, I want Better Auth to own its own `/api/auth/*` limits and our functions to own public write routes, so that no route is counted twice.
81. As a maintainer, I want per-IP ceilings for newsletter, contact, booking, quiz, checkout and redirect, so that bursts are bounded even where the real limit is per identity.
82. As a maintainer, I want the redirect limiter backed by memory rather than Upstash, so that a click does not spend a command.
83. As a maintainer, I want one Upstash budget split across rate limits, auth, draft sync, clicks and headroom with 70% and 90% alerts, so that the free quota is a managed resource.
84. As a developer, I want a real Redis-compatible test backend, so that window boundaries and key isolation are tested against the actual limiter rather than an in-memory fake.
85. As a maintainer, I want an abuse script that floods a route, so that the limit is observed from outside.
86. As a maintainer, I want a closed role union of `creator` and `admin`, so that no code invents a role by string.
87. As a maintainer, I want `support` deferred until a real support person exists, so that no reserved role is a placeholder.
88. As a maintainer, I want a capability matrix stating exactly what a creator and an admin may do, so that a route guard has one source to consult.
89. As a developer, I want `requireRole` and `requireOwner` contracts, so that cross-creator access is refused before any query runs.
90. As a maintainer, I want a banned creator's page to return 404 with no data, so that a ban does not confirm that the creator exists.
91. As an operator, I want admin bootstrap to be an operator command that refuses in production without `--confirm` and takes an email, so that no admin address is hardcoded.
92. As a maintainer, I want admin overrides audited and no impersonation, so that an admin cannot silently become a creator.
93. As an agent, I want every package I touch to keep its docs and `AGENTS.md` sections accurate, so that the next agent inherits the same vocabulary.
94. As a maintainer, I want each new runtime dependency justified in its pull request, so that `@t3-oss/env-core`, `@upstash/ratelimit` and the Redis shim enter the tree deliberately.
95. As a maintainer, I want `pnpm verify` green after each phase, so that a half-built config cannot hide a broken gate.
96. As a maintainer, I want the tagline, sender names and language list to be config values I can change by a pull request, so that copy changes never need a code deploy.

---

## 5. Ticket coverage

The tickets define **scope**. Each subsection restates the ticket's work in neutral terms, then gives the current state, the settled decisions that answer it, and the remaining work. Where a ticket conflicts with `decisions.md`, only the decision is recorded; where no decision covers a ticket item, the ticket's wording is kept as-is and only a missing value becomes an open item. An agent builds only what a ticket lists; anything else is out of scope.

### T02.01 — `@saas/config`

**Requirement:** LOC-01 (product name), BIL-02 (plan in config).

**Ticket asks for:** `site.ts` (product name, tagline, support email, sender names, default language, supported languages, canonical origin), `plans.ts` (the single paid plan: key, display name, Dodo product-id env names, entitlements), `routes.ts` (typed route constants by surface plus a reserved-slug list), `limits.ts` (all numeric limits), config validation, and a route-file-exists test helper.

**Acceptance (ticket):** changing the product name updates interface, emails and metadata with no other code change; config validation fails fast with a readable message.

**Tests (ticket):** config invariant tests, a route-file-exists test, a test that every reserved slug is lowercase and URL-safe.

**Current state:** `index.ts` is `export {}`; `stub: true`; one `exports` entry; no tests.

**Settled decisions:**

- **D78** — five root entry points (`site`, `plans`, `routes`, `limits`, `defaults`), implementation in `lib/`, subpath exports, no aggregate barrel.
- **D80** — `as const satisfies` plus Vitest invariants; no runtime validator. Config has no runtime dependency at all. `plans.ts` exports a pure `entitlementsFor(planId)`; enforcement of the entitlements is Spec 13, not this spec.
- **D95, D108** — name `Splashh`, canonical `https://splashh.me`, `www` 301s to apex, `app.splashh.me`, `api.splashh.me`, support `support@splashh.me`, no social links, legal entity deferred, preview origins from env. No second registered domain; if `splashh.com` is owned it 301s to `splashh.me`.
- **D76, D97, D98, D109** — one `pro` plan, $5/month and $48/year, USD, no trial; two Dodo products named by `DODO_PRODUCT_ID_PRO_MONTHLY` / `DODO_PRODUCT_ID_PRO_YEARLY`; quotas 5,000 subscribers, 20,000 marketing emails per month, 20 quizzes, 10 event types, 50 versions per page, custom CSS/embeds/fonts on, `teamSeats: 1`, unlimited pages. Subscribers count active + pending; the email quota counts marketing mail only, never transactional; versions are per page; quizzes and event types are per creator. A quota hard-blocks at the write, warns at 80% and resets on the UTC calendar month. Inclusive FX and tax; lifetime retention; no custom domain field.
- **D79, D96** — typed route builders grouped by `marketing`, `app`, `api`, `public`; only routes with files on disk are declared and `reservedSlugs` covers names whose files do not yet exist; `/@{slug}` is the public namespace; reserved list is brand/impersonation/system names only, matched exactly and case-insensitively; blog post slugs come from the content collection, not config.
- **D86, D114, D116, D113, D119** — rate limits, per-IP ceilings, the Upstash command budget split (250K/75K/75K/50K/50K), 70%/90% alerts and click-buffer intervals (60 s to Upstash, 6 h to Postgres). `limits.budget.inngest` also holds D119's 50,000 executions/month ceiling with the same 70%/90% alerts and a 25,000/month (50%) revisit point.
- **D77, D99, D117** — double opt-in on, one 12-hour reminder (not two), 8-hour confirmation TTL, unsubscribe immediate and not reversible by the creator, timing-token bounds, badge on and removable, with its link read from `site.ts` (not a literal).
- **D156, D157, D158** — tagline `"Everything you are, in one place."`, sender name `Splashh` for both transactional and marketing mail, default language `en`, supported languages `["en"]` at launch. All are config values changed by a config pull request.

**Work remaining:**

- Create the five root entry files and a private `lib/` implementation; expand `exports` to the five root subpaths (targets must be root files, D43). Clear `stub: true` only when the package has real behaviour (D67).
- Write `site.ts` with the D108 values plus D156/D157/D158: tagline `"Everything you are, in one place."`, sender name `Splashh` for transactional and marketing, default language `en`, supported languages `["en"]`. Every one is a config value, not a literal in code.
- Write `plans.ts` with the plan **key and display name** (`pro` / `Pro`, the title-cased key from D75; a display-name change is a config pull request under D80/D97), the Dodo product-id env names (`DODO_PRODUCT_ID_PRO_MONTHLY` / `DODO_PRODUCT_ID_PRO_YEARLY`, D97/D144), and the D76/D97/D98/D109 values plus a pure `entitlementsFor(planId)`. Prices and interval values live in `plans.ts`; the displayed price, interval and tax/FX label copy is resolved through the message layer, with Spec 5 owning the exact translated strings. The numbers are decided; do not write "decided later".
- Write `routes.ts` with builders by surface and the D96 slug rules/reserved list. Declare only routes whose files exist: at M0 that is the marketing root and the app shell; the API routes are declared when their files land in Spec 3. The map grows per milestone.
- Write `limits.ts` with **every numeric-limit family the ticket names**: rate limits per route, per-IP ceilings, `limits.budget` (including `limits.budget.inngest`, D119), `limits.analytics.clickBuffer`, `limits.ops` retention and alert thresholds, upload sizes, block counts, text lengths, sending limits for new accounts, pause thresholds, grace period, export time and the `/l/:code` redirect max. Reminder timing is **not** here: D77 and `docs/ARCHITECTURE.md` §3 put it in `defaults.ts`; the ticket's `limits.ts` wording is superseded on placement only. The settled values are D160 (images 5 MiB, other uploads 10 MiB, avatars 2 MiB, 100 blocks/page, text maxima 60/80/160/40), D161 (50 marketing emails/day for the first 7 days; pause at ≥10% bounce over ≥100 sends in a UTC calendar month), D162 (14-day deletion grace, 1-hour export), D123/D140 (ops retention: `webhook_events` 30 days, `audit_log` 2 years; 70%/90% consumption alerts) and D119 (`budget.inngest` 50,000 executions/month). Every one is a config value the owner can change by a config pull request. Keep quota values in `plans.ts` and abuse values here; they are different types.
- Write `defaults.ts` with the D77/D99/D117 values, the analytics retention field (D98: lifetime, so `null` rather than an arbitrary expiry) and the D135 static product flags. Do not invent a flag before a spec needs one.
- Add the product-name test the acceptance asks for: change the name in a fixture copy of `site.ts`, build, and grep the built output for the old and new name so the interface, email and metadata consumers are proven to read config. Do not assert on source text.
- Add Vitest invariants: unique paths, leading slash, no trailing slash except `/`, reserved names disjoint from route segments, positive integers, unique plan ids, lowercase URL-safe slugs. Add the route-file-on-disk test mapping marketing routes to `apps/marketing/src/pages/**` and app routes to their route modules.
- Keep config a leaf: no workspace imports, no Node APIs, no runtime validator.

**Decisions needed:** S2-1 (plan values and price) is closed by D76 and D97; S2-3 (reserved slugs) by D96; S5-4 (product name) by D108. No open decision blocks this ticket.

### T02.02 — Typed environment and secrets

**Ticket asks for:** per-app `@t3-oss/env-core` schemas (server and public variables); a rule banning direct `process.env`; a secrets document; `.env.example` for every variable.

**Acceptance (ticket):** the API refuses to start when a required variable is missing, naming it; secrets never appear in logs or errors; `.env.example` and the schemas never drift.

**Tests (ticket):** missing, malformed and valid environments.

**Current state:** three `.env.example` files exist; the API's already names `RATE_LIMIT_SALT`, `SENSITIVE_DATA_KEYS`/`SENSITIVE_DATA_KEY_ID` and Resend/Dodo keys. No `src/env.ts`, no boot validation, no parity test. The `no-raw-process-env` ast-grep rule exists from Spec 1.

**Settled decisions:**

- **D81** — per-app `src/env.ts` with `@t3-oss/env-core`; API unprefixed, marketing `PUBLIC_`, web `VITE_`; `emptyStringAsUndefined: true`; required API variables `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SENSITIVE_DATA_KEYS`, `SENSITIVE_DATA_KEY_ID`, `RATE_LIMIT_SALT`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `DODO_PAYMENTS_WEBHOOK_KEY`, with `SENTRY_DSN` required in production. The optional server variables the ticket names are declared too: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `DODO_PAYMENTS_API_KEY`, `DODO_PRODUCT_ID_PRO_MONTHLY`, `DODO_PRODUCT_ID_PRO_YEARLY` (optional at M0; required when Spec 13 mounts checkout, D97/D144), `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ZONE_ID`; a missing optional key turns its feature off. The R2 and Cloudflare key names are this spec's engineering shape — no product decision fixes them — and every one appears in `docs/secrets.md`. `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` are optional (D159): when absent Turnstile is off, and D102's fail-closed rule applies only when Turnstile is enabled. `/health` reports booleans only; invalid required env exits non-zero with names only; a test compares every schema key with that app's `.env.example`.
- **D82** — secrets live in platform-native stores: Render env for the API, `wrangler secret` for a Worker if one is needed, GitHub Actions secrets for CI, and a local `.env` copied from `.env.example`. The only secrets document is `docs/secrets.md`: inventory, owner, rotation cadence and leak response.
- **D110** — gitleaks is the secret scanner, in the Lefthook pre-commit stage and in CI. No second scanner.
- **D144** — Resend is the email provider; use `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET`. Dodo keys are `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_PRODUCT_ID_PRO_MONTHLY`, `DODO_PRODUCT_ID_PRO_YEARLY`.

**Work remaining:**

- Add `src/env.ts` to each app with its own schema and prefix. Inject the environment object into the schema factory in tests; never mutate the real `process.env` in a test.
- Make the API fail at boot on a missing required key, printing only the key name. Never log a value.
- Add the `.env.example` parity test per app; every variable gets a one-line description and no committed secret value, and names must match the schema exactly. Leave provider keys optional and empty where the feature is off.
- Write `docs/secrets.md` with the D82 inventory. Do not add a hosted-secret-sync document or a rotation ADR.
- Keep the existing `no-raw-process-env` rule. Every runtime dependency added here needs the D54 justification in its pull request.

**Decisions needed:** S2-2 (rate-limit values) is closed by D86/D114. Secrets access, rotation and leak response are closed by D82/D110. None open.

### T02.03 — `@saas/errors`

**Ticket asks for:** `AppError` with a stable code, HTTP status and safe details; the shared vocabulary; `assertFound`, `safeTry`, `safeFetch` (ky, 8 s, GET-only retries) and `sanitizeDatabaseError`; a leaf with no runtime dependency beyond ky.

**Acceptance (ticket):** a database error never exposes SQL, table or constraint names; every code maps to one HTTP status; `errors` has no internal imports.

**Tests (ticket):** each code, each Postgres mapping, the retry-only-GET rule.

**Current state:** all helpers exist with three test files and type tests. `stub: true` still set. The closed code table, 413/415, `details` shapes and the corrected SQLSTATE map are missing.

**Settled decisions:**

- **D103** — one table in `lib/codes.ts`: code → HTTP status → meaning → retryable. Closed codes: `VALIDATION_FAILED`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `QUOTA_EXCEEDED`, `UPSTREAM_UNAVAILABLE`, `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`, `INTERNAL`. `message` is developer-facing English; the UI localizes by code.
- **D103** — `details` shapes: validation `{ fields: [{ path, code }] }`, quota `{ dimension, limit, used, resetsAt }`, rate limit `{ retryAfter }`, upstream `{ provider, retryable }`. No driver text or raw values. Every response carries `x-request-id`.
- **`docs/ARCHITECTURE.md` §7.2** — SQLSTATE: `23505`→409, `23503`→409, `23502`/`23514`→400, `23P01`→409, `40001`/`40P01`→503 with retry, `57P01`→503 with retry once.
- **D132, D147** — plain Fastify routes return the envelope; oRPC procedures use oRPC's own error channel carrying `{ requestId, details }`. **Transport shaping stays in `apps/api` (Spec 3)**; this package owns the table, the mapping and the types only.
- **D28** — `safeFetch` is the configured ky instance (8 s, GET-only retries). No second client.

**Work remaining:**

- Replace the current union/status switch with the one code table. Add 413 and 415. Derive status from the table, never from a separate switch.
- Correct the SQLSTATE map and keep `57P01` at exactly one retry.
- Add the `details` types and keep the envelope shape as types/helpers here; do not add a Fastify reply mapper.
- Keep `assertFound`, `safeTry` and `safeFetch` behaviour and their `expect-type` assertions (D48). Add a type assertion for the closed `ErrorCode` union.
- Keep the package a leaf with `ky` as its only runtime dependency. Clear `stub` when the contract tests pass.

**Decisions needed:** "Are error messages translated?" is closed by D103: the server sends English `message` and the UI localizes by `code`. None open.

### T02.04 — `@saas/security` utilities

**Ticket asks for:** random helpers (`randomBytes`, `randomInt`) wrapping `node:crypto`; HMAC signing/verification with `timingSafeEqual`; signed token helpers for booking links, unsubscribe, confirmation and lead-magnet downloads (payload, expiry, purpose, signature, unique id); AES-GCM field encryption for Google tokens with a versioned key id; safe comparison and `nanoid` short-code wrappers.

**Acceptance (ticket):** no file outside the package imports `node:crypto`; tokens fail on expiry, wrong purpose or tampering; encryption round-trips and a tampered ciphertext is rejected.

**Tests (ticket):** unit tests, property tests for round-trips, the 90% mutation gate.

**Current state:** randomness, HMAC, tokens, short codes, headers, the IP table and the SSRF guard exist with eight test files and a 90% Stryker gate (94.01% at Spec 1 closure). Encryption is absent. `stub: true` still set.

**Settled decisions:**

- **D89, D100** — AES-256-GCM, HKDF-SHA256 purpose keys from a 32-byte master, envelope `sp1.<keyId>.<purpose>.<iv>.<tag>.<ct>`, AAD `userId:field:purpose`, key ring `SENSITIVE_DATA_KEYS` with `SENSITIVE_DATA_KEY_ID`, lazy re-encrypt on read, typed `DecryptionError`, an ADR, and tests for tamper, wrong AAD, wrong key, wrong purpose and truncation.
- **D99** — the form timing token is signed, minimum fill 2 seconds, maximum age 30 minutes; the honeypot stays.
- **D104** — `no-hand-written-crypto` bans `node:crypto`, `createHash`, `createHmac`, `createCipheriv`, `randomBytes`, `crypto.subtle` and `Math.random` outside `packages/security/lib/**` and tests. The fixture is part of the guardrail harness.
- **D91** — SSRF block logs carry `{ reason, host, resolvedIp, actorId?, linkId?, requestId }` and never the full URL or the response body.
- **D28** — the SSRF unfurler keeps its own ky instance with `retry: 0` and `redirect: "manual"`.

**Work remaining:**

- Add the encryption module behind a root export: encrypt/decrypt with the decided envelope, AAD and key ring; typed `DecryptionError`; lazy re-encrypt on read. Add the ADR from the decision log; do not redesign it.
- Add signed token helpers for the ticket's later consumers — booking links, unsubscribe, confirmation and lead-magnet downloads — carrying payload, expiry, purpose, signature and a unique token id (`jti`). A token fails after expiry, with the wrong purpose or if altered. Single-use enforcement needs a used-id store and belongs to the consuming spec (Specs 4/9/12); Spec 2 supplies the id and proves it is unique. This is separate from the form timing token.
- Add the signed timing-token helper. Its bounds come from `defaults.ts`; the signing key is injected by the caller from the validated environment, never a literal.
- Add a clear user agent to the guarded fetch (ticket requirement).
- Add the structured, PII-free block log at the point a URL is rejected. Sentry receives a breadcrumb, not an exception.
- Verify the existing random helpers are exposed through the root entry point; add `randomInt` if the ticket's full list is not yet exported.
- Extend property tests to encryption round-trips and keep the 90% mutation gate. Clear `stub` when real.

**Decisions needed:** none.

### T02.05 — SSRF-safe fetchers

**Requirement:** PGE-14 (rules).

**Ticket asks for:** `fetchUserUrl` — HTTPS only, resolve DNS and reject private/loopback/link-local/metadata addresses in IPv4 and IPv6, re-check every redirect, at most three redirects, pin the resolved IP, cap the response, enforce a timeout, set a user agent; a structured block result; PII-free logging.

**Acceptance (ticket):** HTTP, `127.0.0.1`, `169.254.169.254`, `[::1]` and a hostname resolving to a private address are rejected; a public→private redirect is rejected; a fourth redirect is rejected; an oversized response is cut off.

**Tests (ticket):** a local test server and a stub resolver covering every case, including DNS rebinding.

**Current state:** the guard is fully implemented with the `Resolver`/`Transport` injection seams, a CIDR table, pinned sockets, manual redirects, a 2 MB cap, one deadline and eight test files. Missing: a clear user agent, the D91 block log and named protocol constants.

**Settled decisions:**

- **D91** — no SSRF allowlist. The guard is HTTPS/443 only, resolves DNS and rejects every non-public answer, re-checks on every redirect, pins the socket, caps the response at 2 MB and enforces one 8 s deadline. A block logs `{ reason, host, resolvedIp, actorId?, linkId?, requestId }`, never the full URL or body; Sentry gets a breadcrumb.
- **D28** — `retry: 0`, `redirect: "manual"`, `credentials: "omit"`.
- **D45** — HTTP status bounds, redirect bounds and the byte cap are named constants, not literals. The file is split into parse/select/budget/redirect/size helpers to keep the 60-line and complexity-15 budgets.
- **D73** — the resolver and transport seams are used with a local server; do not replace them with `vi.mock` on internal modules.

**Work remaining:**

- Add a named user agent constant in config or the package, whichever keeps it out of literals.
- Emit the D91 structured block log at every rejection reason. Never log a query string or body.
- Confirm HTTP status bounds, redirect bounds and the byte cap are named constants.
- Add acceptance tests for each ticket case if any is missing, plus a test that the log payload contains no URL or body.
- Keep the guard as the only path to a user-supplied URL; no exceptions and no second fetcher.

**Decisions needed:** SSRF allowlist exceptions — closed by D91 (none). None open.

### T02.06 — Rate limiting and bot protection

**Requirement:** PLT-03.

**Ticket asks for:** a sliding-window rate limiter on Upstash with a route+identity key and limits from `limits.ts`; a standard rate-limited response with a retry time; bot-protection helpers for public forms; integration points only, wired to no feature.

**Acceptance (ticket):** exceeding a limit returns the rate-limited error with a retry time; limits are configurable without a code change; the limiter logs when Redis is unavailable.

**Tests (ticket):** Redis test-instance tests for window boundaries and key isolation; an abuse script that floods a route.

**Current state:** no rate-limit code. `limits.ts` does not exist. `RATE_LIMIT_SALT` is in `apps/api/.env.example`. No Redis shim in `docker-compose.yml`.

**Settled decisions:**

- **D85, D131** — enforcement is API-only: a Fastify `preHandler` with `@upstash/ratelimit` sliding window. Key = route + HMAC(IP or email, `RATE_LIMIT_SALT`, truncated) + user/email/creator id + form id. `api.splashh.me` stays unproxied; `request.ip` with `trustProxy: 1`; never trust `CF-Connecting-IP`. **The `preHandler` mount belongs to Spec 4**; this ticket builds functions only and adds no Fastify dependency.
- **D86, D114** — Better Auth owns `/api/auth/*` (sign-up 5/IP + 3/email per hour; sign-in 10/IP + 5/email per 15 minutes; reset 10/IP + 3/email per hour). Our functions cover newsletter signup (3/email per creator per hour, 60/IP/hour burst), contact (5/IP per creator per hour, 30/IP/hour burst, 1/minute), booking (3/email per hour, 60/IP/hour), quiz (30/IP per quiz per hour, 120/IP/quiz/hour burst), checkout (5/user per hour, 20/user/hour) and `/l/:code` (120/min/IP, `store: "memory"`). All values in `limits.ts`.
- **D87** — 429 + `Retry-After` seconds + `RATE_LIMITED` + a generic message; no `X-RateLimit-*` headers; **fail open** with a Sentry error and a per-minute warn log.
- **D99, D101, D102** — layered bot protection: double opt-in; honeypot plus a signed timing token (2 s / 30 min); rate limits; Turnstile on dashboard sign-up/sign-in/reset with fail-open on siteverify network error or timeout (2–3 s) and fail-closed on a missing or explicitly invalid token. No Bot Fight Mode and no Cloudflare edge rate rule.
- **D106** — `docker-compose.yml` gains `redis:7-alpine` plus `serverless-redis-http` (fallback `uprest` if the Lua scripts fail), digest pinned, dev and CI only. No in-memory fake.
- **D91, D116** — no raw IP or email in Redis or Postgres; the 500K budget split lives in `limits.budget`.

**Work remaining:**

- Build the key builder (route + HMAC-salted identity + id components) in `@saas/security`, taking the salt from the validated environment. All four primitives — key builder, sliding-window wrapper, fail-open wrapper and 429 result — live in `@saas/security`; its `AGENTS.md` already owns rate-limit primitives.
- Build the sliding-window wrapper around `@upstash/ratelimit`, reading every ceiling and window from `limits.ts`. It returns the settled 429 result with `Retry-After`; it does not know about Fastify.
- Build the fail-open wrapper: on a Redis error, emit a Sentry error and a throttled warning, then allow the request.
- Build the timing-token, honeypot and Turnstile-verifier helpers using `safeFetch`, with D102's failure policy. The ticket's public-form consumers — sign-up, signup forms, booking, quiz and contact — are the call sites; dashboard sign-up also uses Turnstile (D102). No captcha widget and no UI. The Turnstile verifier imports `safeFetch` from `@saas/errors`, a new cross-package dependency: confirm the boundary rule and record it in the PR (D54).
- Add the Redis shim to `docker-compose.yml`; integration tests assert window boundaries, key isolation and that no raw IP appears in Redis. Add the flood script as a manual tool under `scripts/`.
- Leave the Fastify `preHandler` to Spec 4; leave `/api/auth/*` to Better Auth's `rateLimit.storage` (D81).

**Decisions needed:** S2-2 (limit values) is closed by D86/D114; the bot method and provider by D99/D101/D102. None open.

### T02.07 — Role checks

**Ticket asks for:** a role model with the settled roles, and `requireRole` / `requireOwner` helpers.

**Acceptance (ticket):** a creator cannot act on another creator's data; admin-only routes reject creators.

**Tests (ticket):** unit tests for each role and resource combination.

**Current state:** `@saas/auth` contains only the preview-host gate; no role model, no helpers.

**Settled decisions:**

- **D84** — roles are `creator` (default) and `admin`, with two admins. Use Better Auth's admin plugin for `role`, `banned`, `banReason`, `banExpires`; disable impersonation; admin operations are wrapped in oRPC in M8. `requireRole` lives in `packages/auth`, which is built in Spec 4. Admin bootstrap is an operator command taking an email, refusing in production without `--confirm`; no hardcoded address.
- **D118** — the capability matrix: a creator may CRUD their own pages, links, themes, quizzes, events, bookings, subscribers, forms and media, publish/unpublish, read their own analytics, export, manage billing and delete their account, with no access to another creator's data and no admin endpoints. An admin may search creators, view pages and subscribers, suspend a page, pause sending, review abuse reports, set audited per-creator overrides, ban/unban with reason and expiry, force sign-out, resend verification, purge cache, take down content and read the audit log — but may not impersonate, decrypt Google tokens, edit creator content outside moderation, or issue refunds in phase one.
- **D105** — a banned creator's public page returns 404 with no data and the cache is purged; the dashboard shows the ban reason.
- **D139** — `ownedBy(userId)` query helpers and an ast-grep rule in Spec 3 enforce scoping at the data layer.

**Work remaining:**

- Define the closed role union and the D118 capability matrix as pure data with a permission check over (role, resource, action), in `packages/auth/roles.ts` — a root entry exported as `@saas/auth/roles`, importing nothing, so `apps/web` can read it without pulling Better Auth or the database. `index.ts` keeps the Node-only configuration. This is a contract, not a Better Auth integration.
- Define the signatures of `requireRole` and `requireOwner` and unit-test every role × resource × action combination from the matrix, including the negative cases (creator → admin action, admin → another creator's data without an override).
- **Do not** open a database connection, import Better Auth, or mount an admin route. Those are Specs 3 and 4. Record in `packages/auth/AGENTS.md` that the real helpers land there when the package is built; this spec only fixes their contract.
- Record the banned-creator 404 as a rule in the matrix; enforcement arrives with the public page spec.

**Decisions needed:** "Which roles exist?" is closed by D84/D118. None open.

---

## 6. Implementation Decisions

### 6.1 Inherited pins this spec must not break

Already applied by Spec 1. Restated because an agent will be tempted to "simplify" one of them.

| ID      | Pin                                                                                                                    | Consequence for this spec                                                                                |
| ------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| D8      | No build step for internal packages; `exports` point at root files                                                     | Config's five entries are root files; implementation in `lib/` is never an export target.                |
| D22     | `@saas/errors` is a leaf; no internal imports, no runtime deps beyond ky                                               | The error table and mapping stay there, browser-safe.                                                    |
| D28     | `ky` is the only general outbound client; the SSRF unfurler has its own instance with `retry: 0`, `redirect: "manual"` | Turnstile's siteverify call goes through `safeFetch`, not a new client.                                  |
| D38     | Strictness lives in `tsconfig.base.json`                                                                               | New packages add nothing but `include`/`references`.                                                     |
| D39     | Packages are deep modules; root entry points, private subfolders                                                       | Config and security helpers are reached only through root files.                                         |
| D43     | `exports` targets must stay root files                                                                                 | `@saas/config/routes` is a root file, not `lib/routes.ts`.                                               |
| D45     | Static guardrails are budgets; `no-magic-numbers` and 60-line/15-complexity limits                                     | New helpers split early; named constant tables are the only file-level allowance.                        |
| D46/D48 | Property tests and `expect-type` signatures                                                                            | New public helpers get a property or a type assertion where the shape matters.                           |
| D60     | Node 26 everywhere                                                                                                     | Keep every pin at 26.                                                                                    |
| D66/D93 | The guardrail harness is a living directory                                                                            | Spec 2 extends `tests/guardrails/`; it does not build a second harness.                                  |
| D67     | `stub: true` until a package is real                                                                                   | Clear the flag only when the package's own acceptance list passes.                                       |
| D69     | READMEs carry `## Entry points`; `## Config keys` only when source reads env                                           | `src/env.ts` makes `## Config keys` mandatory for each app.                                              |
| D73     | MSW is the only network double; no `vi.mock`/`vi.spyOn` on internal modules                                            | Redis uses a real shim (D106); provider failure paths may use MSW handlers captured from real responses. |
| D104    | The approved ast-grep set is closed; URL check stays in `lint:urls`                                                    | Do not add a hardcoded-quota rule or a second URL rule.                                                  |
| D111    | `pnpm lint:urls` is the only hardcoded-URL check                                                                       | A `splashh.me` literal outside config must fail that scanner.                                            |
| D136    | No separate keep-warm cron Worker                                                                                      | The 3-minute external check keeps Render warm; no cron is built here.                                    |
| D150    | GitHub Free private: no required reviewers or protected branches                                                       | Governance stays by single-owner access; not a concern for this spec's code.                             |

### 6.2 The settled Spec 2 decisions, with action

| ID         | Decision                                                                            | Action in this spec                                                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D76        | Quotas: 5,000 / 20,000 / 20 / 10 / 50, CSS+embeds+fonts on, 1 seat, pages unlimited | Write into `plans.ts`; hard block, warn at 80%, UTC month reset.                                                                                           |
| D77        | Product defaults: double opt-in, one 12-hour reminder, 8-hour confirmation TTL      | Write into `defaults.ts`.                                                                                                                                  |
| D78        | Five config root entries, `lib/` implementation, no barrel                          | Shape the package accordingly.                                                                                                                             |
| D79        | Typed route builders by surface; route-on-disk test                                 | Only declare routes whose files exist.                                                                                                                     |
| D80        | `as const satisfies` + Vitest invariants; no runtime validator                      | Validate config without a dependency.                                                                                                                      |
| D81        | Per-app `env.ts`, prefixes, fail-fast, `.env.example` parity                        | Build the three schemas.                                                                                                                                   |
| D82        | Platform-native secrets + `docs/secrets.md`                                         | No hosted secret sync; no rotation ADR.                                                                                                                    |
| D84        | Roles creator + admin; `requireRole` in `packages/auth`                             | Fix the contract; implementation is Spec 4.                                                                                                                |
| D85        | Rate limits API-only, Fastify `preHandler`, salted key                              | Build functions only; the hook is Spec 4 (D131).                                                                                                           |
| D86        | Better Auth owns `/api/auth/*`; our functions own public forms                      | Both the strict and burst values go in config.                                                                                                             |
| D87        | 429 + `Retry-After`, fail-open, budget in config                                    | Clicks use the three-tier buffer; move to Upstash PAYG before beta if the budget is tight.                                                                 |
| D89 / D100 | Sensitive-field encryption design, approved                                         | Implement as written and add the ADR.                                                                                                                      |
| D91        | Salted rate-limit keys; structured SSRF log; no allowlist                           | No raw IP in Redis or logs.                                                                                                                                |
| D93        | The guardrail harness grows in Spec 2                                               | Extend `tests/guardrails/`.                                                                                                                                |
| D95        | Apex canonical, `/@{slug}`, `www` 301, no second registered domain                  | Product URLs come from `site.ts` and `routes.ts`.                                                                                                          |
| D96        | Slug 3–30, `a-z0-9-`, reserved brand/impersonation/system names                     | No product-route reservations.                                                                                                                             |
| D97        | $5/mo, $48/yr, inclusive FX, tax-inclusive, two product ids                         | Config labels, not code.                                                                                                                                   |
| D98        | No custom domains; lifetime retention; per-creator limits                           | Keep domain fields out; retention is lifetime.                                                                                                             |
| D99        | Timing token 2 s / 30 min                                                           | Honeypot stays.                                                                                                                                            |
| D101       | No Cloudflare edge rate rule                                                        | API stays unproxied.                                                                                                                                       |
| D102       | Turnstile fail-open on network error, closed on bad token                           | Apply to sign-up, sign-in, reset.                                                                                                                          |
| D103       | Error registry table, 413/415, details shapes, `x-request-id`                       | oRPC transport stays in `apps/api` (D132, D147).                                                                                                           |
| D104       | Final guardrail fixture list                                                        | Skip number and quota lint rules.                                                                                                                          |
| D105       | Banned creator 404, cache purged                                                    | Record in the role matrix.                                                                                                                                 |
| D106       | `serverless-redis-http` first, digest pinned                                        | Dev and CI only.                                                                                                                                           |
| D108       | `site.ts` values                                                                    | Only these fields; extras stay open.                                                                                                                       |
| D109       | `teamSeats: 1`, no team feature                                                     | No invitation code.                                                                                                                                        |
| D110       | gitleaks is the secret scanner                                                      | No new tool.                                                                                                                                               |
| D111       | `lint:urls` is the only URL check                                                   | No second rule.                                                                                                                                            |
| D112       | Clicks in memory → Upstash (60 s) → Postgres (6 h)                                  | Config holds the intervals; a restart loses at most one flush window, an Upstash loss at most 6 h, and commands are per flush batch rather than per click. |
| D113       | `limits.analytics.clickBuffer`                                                      | Two knobs, fixed tiers.                                                                                                                                    |
| D114       | Per-IP ceilings and store choice in config                                          | Burst protection, not the product limit.                                                                                                                   |
| D115       | Custom domains out of phase one                                                     | No field in `plans.ts`, no UI.                                                                                                                             |
| D116       | 250K/75K/75K/50K/50K, alerts 70/90                                                  | `limits.budget`.                                                                                                                                           |
| D117       | Badge on and removable                                                              | `defaults.showBranding`, `defaults.brandingRemovable`.                                                                                                     |
| D118       | Full creator/admin capability matrix                                                | Pure contract now; Better Auth wiring in Spec 4.                                                                                                           |
| D156       | Tagline `"Everything you are, in one place."`                                       | Config value in `site.ts`, changeable by config PR.                                                                                                        |
| D157       | Sender name `Splashh` for transactional and marketing                               | Config value in `site.ts`.                                                                                                                                 |
| D158       | Default `en`, supported `["en"]` at launch                                          | Config values in `site.ts`; Spec 5 extends the list by data change.                                                                                        |
| D159       | `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY`, optional                             | Absent → Turnstile off; fail-closed only when enabled.                                                                                                     |
| D160       | 5/10/2 MiB uploads, 100 blocks/page, text 60/80/160/40                              | Config values in `limits.ts`.                                                                                                                              |
| D161       | 50 emails/day first 7 days; pause at ≥10% bounce over ≥100 sends                    | Config values in `limits.ts`.                                                                                                                              |
| D162       | 14-day deletion grace; 1-hour export                                                | Config values in `limits.ts`.                                                                                                                              |

Three later decisions also place values in `@saas/config` and are recorded here because Spec 2 builds the file, not because they are Spec 2 product decisions: **D119** (`limits.budget.inngest` = 50,000 executions/month, 70%/90% alerts, 25,000/month revisit), **D123** (`limits.ops` retention and alert thresholds) and **D140** (`webhook_events` 30 days, `audit_log` 2 years, and the other retention values).

### 6.3 Decisions this spec makes (engineering shapes)

These are not new product decisions. They resolve implementation questions the tickets and the decision log leave open.

**N1 — Config has no runtime validator.** Config uses `as const satisfies` plus Vitest invariants (D80). It therefore has **zero runtime dependencies**: no Node API, no workspace import. "Validation fails fast with a readable message" is satisfied by the invariant suite failing with the offending key in the message, plus typecheck for shape errors.

**N2 — Decided values only; ticket fields stay.** D108 supplies the `site.ts` values that are settled. The ticket's tagline, sender names and languages have no conflicting decision, so their fields stay in the contract with an open item in §11.2 rather than a guessed value. Do not write `"decided later"` markers (D67).

**N3 — The route map grows with the filesystem.** D79 says only routes whose files exist are declared. At this moment that is the marketing root and the app shell; the API routes are declared when Spec 3 creates their files. A repo test enforces the correspondence at every step.

**N4 — The error package owns the contract, not the transport.** D103 defines the envelope and `x-request-id`; D132/D147 put oRPC and Fastify shaping in `apps/api`. `@saas/errors` exports the closed union, the one table, the `details` types and the mapping helpers — no reply object, no status setter called from here.

**N5 — Encryption is a pure helper module in `@saas/security`.** It takes key material and the owner/field/purpose from its caller; it never reads the environment itself. That keeps the package's `no-hand-written-crypto` boundary clean and lets the ADR own the key-management decision. The ADR comes from the decision log, not a new design.

**N6 — Spec 2 ships rate-limit primitives, not the Fastify hook.** D131 is explicit: the `preHandler` is a hard gate that must exist before any auth or public write route, which means Spec 4. This spec adds no Fastify dependency. The ticket's "integration points as functions" wording is the correct scope.

**N7 — Per-IP and per-identity limits coexist.** D86's strict per-email/per-creator limits and D114's per-IP ceilings describe two different protections. Write both. The per-IP value is burst protection; the per-identity value is the product limit.

**N8 — The role contract is pure data; the helpers land in `packages/auth`.** D84 assigns `requireRole` to `packages/auth`, which Spec 4 builds. Spec 2 fixes the closed union, the D118 matrix and the helper signatures with unit tests. `requireOwner` enforcement depends on Spec 3's `ownedBy` helper (D139), so only its contract is fixed here.

**N9 — Extend the guardrail harness, do not recreate it.** Spec 1 seeded `tests/guardrails/` with its own rules. Spec 2 adds fixtures for `no-hand-written-crypto`, `no-literal-route`, config invariants, environment parity, unscoped queries (a test-created fixture table, per D139) and a real-package import smoke for `@saas/config`, `@saas/errors` and `@saas/security` (D93). Each tool ignores the fixture directory; the meta-test passes the fixture path directly.

**N10 — SSRF logging lives at the rejection point.** D91 fixes the fields. The log is emitted where `SsrfError` is thrown, so every reason is covered once, and the caller never has to remember to log. Sentry receives a breadcrumb.

**N11 — No new secret tooling.** Secrets are platform-native and the only document is `docs/secrets.md` (D82); gitleaks is the scanner (D110). Do not add a second scanner, a hosted sync service or a rotation ADR.

**N12 — Dependency intake applies to every new runtime package.** `@t3-oss/env-core`, `@upstash/ratelimit` and the Redis shim each need the D54 justification in its pull request: why not the standard library or an existing package, bundle cost, maintenance signal. The shim is dev/CI only and its image digest is pinned (D106).

### 6.4 Config package shape

| Entry         | Owns                                                                                                                                                                       | Key decisions                                                                                                                                                                    |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `site.ts`     | Product identity, stable URLs, copy defaults                                                                                                                               | D95, D108, D156–D158 — `Splashh`, `https://splashh.me`, `app.`/`api.`, `www` redirect, `support@splashh.me`, tagline, sender names, default/supported languages, no social links |
| `plans.ts`    | One plan: key and display name (`pro`/`Pro`), intervals, Dodo product-id env names, quotas, `entitlementsFor`                                                              | D75, D76, D97, D98, D109, D115                                                                                                                                                   |
| `routes.ts`   | Typed builders by surface, slug rules, reserved list                                                                                                                       | D79, D95, D96                                                                                                                                                                    |
| `limits.ts`   | Rate limits, per-IP ceilings, Upstash + Inngest budget, click buffer, ops retention and alert thresholds, uploads, blocks, text, new-account sending, pause, grace, export | D86, D87, D113, D114, D116, D119, D123, D140, D160–D162                                                                                                                          |
| `defaults.ts` | Double opt-in, reminder, confirmation TTL, timing token, badge, analytics retention, static product flags                                                                  | D77, D98, D99, D117, D135                                                                                                                                                        |

Invariants enforced by Vitest: unique paths, leading slash, no trailing slash except `/`, reserved names disjoint from route segments, positive integers, unique plan ids, lowercase URL-safe slugs. There is no runtime schema. A change ships by pull request, `pnpm verify` and a deploy (D80).

**Numeric-limit families from T02.01.** `limits.ts` is the home for all of them: rate limits per route, per-IP ceilings, the Upstash budget (including `budget.inngest`), click-buffer intervals, ops retention and alert thresholds, upload sizes, block counts, text lengths, sending limits for new accounts, pause thresholds, grace period, export time and the `/l/:code` redirect max. Reminder timing lives in `defaults.ts` (D77, ARCHITECTURE §3), not here. Every family has a settled value — D160, D161 and D162 supply the ones the tickets left open, D123/D140 supply ops retention and D119 supplies the Inngest budget — and every value is a config entry the owner can change by a config pull request.

**Feature flags (D135).** Static, deploy-time product flags live in `@saas/config`; runtime operational switches such as pausing sending live in the `settings` table and are read once per request with no cross-request cache. This spec defines the config half only — no `settings` table is created here.

### 6.5 Error contract

| Code                     | Status | Retryable                  |
| ------------------------ | ------ | -------------------------- |
| `VALIDATION_FAILED`      | 400    | no                         |
| `UNAUTHENTICATED`        | 401    | no                         |
| `FORBIDDEN`              | 403    | no                         |
| `NOT_FOUND`              | 404    | no                         |
| `CONFLICT`               | 409    | no                         |
| `RATE_LIMITED`           | 429    | yes (`details.retryAfter`) |
| `QUOTA_EXCEEDED`         | 409    | no                         |
| `UPSTREAM_UNAVAILABLE`   | 503    | yes                        |
| `PAYLOAD_TOO_LARGE`      | 413    | no                         |
| `UNSUPPORTED_MEDIA_TYPE` | 415    | no                         |
| `INTERNAL`               | 500    | no                         |

SQLSTATE: `23505`→409, `23503`→409, `23502`/`23514`→400, `23P01`→409, `40001`/`40P01`→503 with retry, `57P01`→503 with one retry. `message` is developer-facing English; the client switches on `code`. `details` shapes are fixed by D103 and never carry driver text or raw values. A declined card has no code in this union (D83 dropped `PAYMENT_REQUIRED`); Spec 13 must map it to an existing code or record a new decision, not add a code here.

### 6.6 Rate-limit and bot-protection matrix

| Surface           | Owner                           | Real limit                                                                                          | Per-IP burst     | Store         |
| ----------------- | ------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------- | ------------- |
| `/api/auth/*`     | Better Auth `rateLimit.storage` | sign-up 5/IP + 3/email per hour; sign-in 10/IP + 5/email per 15 min; reset 10/IP + 3/email per hour | included         | Upstash (D81) |
| Newsletter signup | our functions                   | 3/email per creator per hour                                                                        | 60/IP/hour       | Upstash       |
| Contact form      | our functions                   | 5/IP per creator per hour, 1/minute                                                                 | 30/IP/hour       | Upstash       |
| Booking create    | our functions                   | 3/email per hour                                                                                    | 60/IP/hour       | Upstash       |
| Quiz submit       | our functions                   | 30/IP per quiz per hour                                                                             | 120/IP/quiz/hour | Upstash       |
| Checkout          | our functions                   | 5/user per hour                                                                                     | 20/user/hour     | Upstash       |
| `/l/:code`        | our functions                   | 120/min/IP                                                                                          | —                | memory        |

All values come from `limits.ts`. Upstash failure is fail-open with a Sentry error and a throttled warning. Bot layers: double opt-in, honeypot, signed timing token (2 s / 30 min), the table above, and Turnstile on dashboard sign-up/sign-in/reset only.

### 6.7 Role capability summary

- **Creator (default):** full CRUD on their own pages, links, themes, quizzes, events, bookings, subscribers, forms and media; publish/unpublish; read own analytics; export; manage billing; delete own account. No other creator's data, no admin endpoints.
- **Admin:** search creators; view pages and subscribers; suspend a page; pause sending; review abuse; audited per-creator overrides; ban/unban with reason and expiry; force sign-out; resend verification; purge cache; takedown/delete abusive content; read the audit log. No impersonation, no Google-token decryption, no content editing outside moderation, no phase-one refunds.
- **Banned creator:** public page 404 with no data, cache purged.

### 6.8 Environment and secrets contract

Per-app `src/env.ts`, `emptyStringAsUndefined: true`. API unprefixed; marketing `PUBLIC_`; web `VITE_`. Required keys are listed in D81; `SENTRY_DSN` is required in production. Any other provider key is optional and turns its feature off. Startup failure prints key names only. `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` are optional (D159); when absent Turnstile is off, and D102's fail-closed rule applies only when Turnstile is enabled. Rate-limit keys are HMAC-SHA256 of IP or email under `RATE_LIMIT_SALT`, truncated; Redis never sees a raw IP or email, and rotating the salt resets buckets, which is accepted. Secrets live in Render env, `wrangler secret`, GitHub Actions secrets and local `.env`; `docs/secrets.md` records inventory, owner, rotation cadence and leak response; gitleaks is the scanner.

### 6.9 Guardrail fixtures added by this spec

| Fixture                   | Rule              | Expected failure                                              |
| ------------------------- | ----------------- | ------------------------------------------------------------- |
| `no-hand-written-crypto`  | ast-grep          | `node:crypto` outside `packages/security/lib/**`              |
| `no-literal-route`        | ast-grep          | `/`-prefixed literal in `href`/`to`/`navigate()`/`redirect()` |
| config invariants         | Vitest            | duplicate route, bad path, non-positive limit, bad slug       |
| env parity                | Vitest            | schema key missing from `.env.example`                        |
| unscoped query            | Vitest + ast-grep | a query without the owner filter on a fixture table (D139)    |
| real-package import smoke | Vitest            | a changed public entry or signature in config/errors/security |

No number-limit fixture and no hardcoded-quota lint rule (D104).

---

## 7. Testing Decisions

### 7.1 What makes a good test here

A good test in this spec:

- **Tests external behaviour.** It imports through a root entry point and asserts the returned value, thrown error code or emitted log shape. It does not import `lib/` internals or assert how a helper is built.
- **Is pure where the subject is pure.** Config, the error table, the role matrix and the environment schemas take data in and give data out. Their tests inject an environment object; they never mutate the real `process.env` or open a socket.
- **Fails for one reason.** One fixture, one violation, one expected message fragment.
- **Is excluded from the tool it tests.** Every `tests/guardrails/fixtures/**` path is ignored by the tool whose failure it demonstrates; the meta-test passes the path directly.
- **Uses the real transport at the boundary.** Redis is a real shim (D106), Postgres is real (D138), and the SSRF resolver/transport seams are the existing injection points, not `vi.mock`.
- **Does not mock internal modules.** D73 forbids `vi.mock`/`vi.spyOn` on `@saas/*`, Drizzle and other internal modules. MSW is the only network double, and only for third parties with no usable test mode.
- **Pins public types.** An `expect-type` assertion accompanies any changed public signature, so a widening fails `tsc` even when runtime tests pass (D48).

### 7.2 The seams

Four seams. Existing seams are preferred; the first and fourth already exist.

**Seam 1 — pure-data invariants (highest seam, existing).** One Vitest project drives config invariants, error-table mapping, role-matrix permissions and environment schemas through their public entries with injected data. No I/O, no mocks. This is the seam for T02.01, T02.02, T02.03 and T02.07.

**Seam 2 — real-package import smoke (new, highest point available).** `tests/repo.test.ts` imports `@saas/config`, `@saas/errors` and `@saas/security` through their root entries and asserts the key public signatures (D93). This proves the `exports` maps and the contract at the boundary an app actually uses, with no linter involved.

**Seam 3 — the living guardrail harness (existing).** `tests/guardrails/` gains the fixtures in §6.9. One meta-test shape: point the real command at a broken fixture, assert non-zero and a message fragment; point it at a clean fixture, assert zero.

**Seam 4 — real transports at the boundary (existing, extended).** `fetchUserUrl`'s `Resolver`/`Transport` options drive the SSRF cases including rebinding; the Redis shim drives window boundaries and key isolation; MSW handles only provider failure paths a sandbox cannot produce (D73). No fifth seam. The abuse script is a manual proof, not a test that parses config.

### 7.3 Modules under test

- `@saas/config` — invariants, route-on-disk mapping, `entitlementsFor`, slug validator and reserved list.
- Each app's `src/env.ts` — missing, malformed, valid and empty-string cases; `.env.example` parity.
- `@saas/errors` — the code table, every SQLSTATE mapping, `details` shapes, `safeFetch`'s GET-only retries, `assertFound`, `safeTry`, `sanitizeDatabaseError` and the type assertions.
- `@saas/security` — encryption round-trips and tamper cases, timing-token expiry/purpose/tamper, token and short-code helpers, HMAC, SSRF acceptance cases, block-log contents, rate-limit key isolation, Turnstile failure policy.
- The role contract — all role × resource × action combinations, including negative cases.
- `tests/repo.test.ts` and `tests/guardrails/` — the import smoke and the new fixtures.

### 7.4 Prior art

- `packages/security/tests/ssrf.test.ts` — the resolver/transport injection pattern; extend it, do not replace it.
- `packages/security/tests/properties.test.ts` and `packages/errors/tests/properties.test.ts` — fast-check at 200 cases; add encryption round-trips here.
- `packages/{security,errors,auth}/tests/types.test.ts` — `expect-type` assertions; extend for the new public signatures.
- `tests/repo.test.ts` — the existing repository-shape test; add the import smoke here.
- `tests/guardrails/` — Spec 1's fixture-and-meta-test shape; add directories, not a new harness.
- `packages/db/tests/retry.test.ts` — the pattern for a test that proves a rule without a full database; useful for the D139 fixture-table proof.

### 7.5 Fixture layout and exclusions

Every new fixture lives under `tests/guardrails/fixtures/**`. The exclusions from Spec 1 §7.5 already cover the tools; verify each new rule adds its own ignore rather than widening a global one. The meta-test passes the fixture path as the command's only input, so an exclude cannot hide it from the test. The unscoped-query fixture uses a table created by the test itself (D139), never a production table.

### 7.6 What is deliberately not tested

- Fastify route mounting, the `preHandler` and Better Auth wiring — Specs 3/4.
- A real Dodo checkout or a real Turnstile siteverify — no account in CI; MSW handlers from captured responses only where a failure path cannot be produced otherwise (D73).
- A real Cloudflare purge or edge-cache behaviour — Specs 3/7.
- Config values against a live provider dashboard — a config pull request is the change mechanism (D80).
- The Redis shim's own implementation — it is a third-party dev tool; only our limiter's behaviour is tested.

---

## 8. Execution order

Do the work in this order. Each phase leaves `pnpm verify` green.

1. **Config foundation.** Create the five entries and `lib/`, move the D95/D108/D156–D158/D76/D97/D79/D96/D86/D114/D116/D160–D162/D77/D99/D117 values into them, state the D135 flag split (static product flags here, runtime switches in the Spec 3 `settings` table), add the invariants, the route-on-disk test and the product-name grep test that builds and checks the output. Clear `stub` when the invariants pass.
2. **Public-entry smoke.** Extend `tests/repo.test.ts` to import the config entries and pin their signatures.
3. **Environment.** Add `src/env.ts` per app, the fail-fast boot, the `.env.example` parity tests (including the two optional Turnstile keys) and `docs/secrets.md`. Keep `no-raw-process-env`.
4. **Errors.** Replace the union and status switch with the one table, correct SQLSTATE, add `details` types and 413/415, pin the types. Transport mapping stays out.
5. **Security primitives.** Add encryption and its ADR, the timing token, the structured SSRF block log, the user agent, named protocol constants and any missing random helper. Extend property and type tests; keep the mutation gate.
6. **SSRF verification.** Run every §5 T02.05 acceptance case against the existing guard; add only what is missing. Assert a block log contains no URL or response body and that `fetchUserUrl` remains the only path to a user-supplied URL. Update `packages/security/README.md` and `GLOSSARY.md`.
7. **Rate limiting and bot helpers.** Add the key builder, sliding-window wrapper, fail-open wrapper, 429 result, honeypot/timing-token and Turnstile helpers. No Fastify dependency.
8. **Redis test backend.** Add the shim to `docker-compose.yml`, point `UPSTASH_REDIS_REST_URL` at it locally and in CI, add window/key-isolation tests and the flood script.
9. **Role contract.** Add the closed union, capability matrix (including the D105 banned-creator 404) and helper signatures with negative-case tests; note the Spec 4 landing place in `packages/auth/AGENTS.md`.
10. **Guardrail fixtures.** Add the §6.9 fixtures and per-tool excludes; observe each failing on the broken fixture and passing on the clean one.
11. **Docs and flags.** Update every touched package's `README.md`, `AGENTS.md` and `GLOSSARY.md`; clear `stub` flags only where acceptance passes; add `## Config keys` where env is read.
12. **Final proof.** Run `pnpm verify`, `pnpm mutation`, and the CI dry run if the machine allows. Record any open item in `decisions.md` with the ticket it blocks.

---

## 9. Definition of Done

- `@saas/config` exposes the five root entries in D78 with the D95/D108/D156–D158/D76/D97/D79/D96/D86/D114/D116/D119/D123/D140/D160–D162/D77/D99/D117 values; no runtime dependency, no Node API, no workspace import, no invented values.
- Changing the product name in `site.ts` changes the interface, emails and metadata with no other code change, proven by a test that greps built output; the config-invariant and route-file-on-disk tests pass.
- Every numeric-limit family named in T02.01 has a typed home in `limits.ts` with the D160/D161/D162 values plus D119 `budget.inngest` and D123/D140 `ops` retention/thresholds, all changeable by config pull request.
- Every app fails boot on a missing required env key, printing only the name; `.env.example` and the schema agree exactly per app, with a description and no committed secret value; Google, R2, Dodo API and product ids, Cloudflare and the two Turnstile keys are declared optional; `docs/secrets.md` exists.
- `@saas/errors` has one closed code table with 413/415, the corrected SQLSTATE map, the four `details` shapes and pinned types; no driver text reaches a client; the package is still a leaf.
- `@saas/security` encrypts and decrypts with the D89 envelope, rejects tamper/wrong AAD/wrong key/wrong purpose/truncation, issues signed tokens that carry a unique `jti` and fail on expiry/wrong purpose/tamper (single-use enforcement is the consuming spec's), issues timing tokens with the 2 s/30 min bounds, logs SSRF blocks with exactly the D91 fields, sets a user agent and uses named protocol constants. No code outside the package imports `node:crypto`.
- Every T02.05 SSRF acceptance case passes, including DNS rebinding and a public→private redirect; block logs contain no URL or body and `fetchUserUrl` is the only path to a user-supplied URL.
- Static product flags live in `@saas/config`; runtime switches stay in the Spec 3 `settings` table and no such table is created here. The flood script and the six guardrail fixtures exist as manual/permanent proofs.
- Rate-limit functions build salted keys, read every limit from config, return 429 + `Retry-After`, fail open with a Sentry error and a throttled warning. No Fastify hook is mounted and `/api/auth/*` is untouched.
- The Redis shim is dev/CI only, digest-pinned; window-boundary and key-isolation tests pass and no raw IP or email is visible in Redis.
- The bot helpers implement D99/D101/D102; no edge rule, no Bot Fight Mode, no captcha on creator pages.
- The role contract is a closed `creator | admin` union with the D118 matrix; every role × resource × action combination, including negatives, is unit-tested.
- `tests/guardrails/` proves the six new fixtures fail on the broken case and pass on the clean one, with the fixtures excluded from the tools they test.
- The real-package import smoke passes for config, errors and security through their root entries.
- Every touched package's three docs are current; `stub` flags are cleared only where acceptance passes.
- No product code, database schema, mounted route or UI has been added. `pnpm verify` passes.

---

## 10. Out of Scope

- Application code, database schema, migrations, mounted HTTP routes, oRPC procedures and UI. Specs 3–16.
- The Fastify rate-limit `preHandler`, Better Auth wiring, admin routes and the admin bootstrap command. Specs 3–4 (D131, D84).
- A hosted secret-sync service and a rotation ADR. `docs/secrets.md` is the only new secrets document (D82).
- Custom domains: no field in `plans.ts`, no UI, no routing design. D115.
- A separate keep-warm cron Worker. D136.
- Real Dodo products, a Turnstile account, Cloudflare purge rules and email templates. Later specs/provisioning.
- Localized copy and message files. Specs 5/9; this spec only localizes by error code (D103).
- A second hardcoded-URL ast-grep rule or a hardcoded-quota lint rule. D104/D111.
- PRD-driven page fields, link fields, themes and blocks. The tickets' "decided later" placeholders are not filled here (rule 14, D67).

---

## 11. Further Notes

### 11.1 Traps

- **Config invariants that pass on an empty file.** A test over `[]` proves nothing. Assert concrete expected values from the decision log, not just "all paths are unique".
- **A "decided later" placeholder.** D67 bans it. If a value is missing, record an open item and stop.
- **Zod creeping back into config.** A runtime validator is a dependency and a bundle cost in the Worker; D80 removed it deliberately.
- **Reserving product routes again.** Under `/@{slug}`, `pricing` and `blog` are safe. The D96 list is the whole list.
- **Writing the Fastify hook early.** It turns Spec 2 into a half-built Spec 3 and adds a Node-only dependency to a spec that must stay transport-free (D131).
- **Counting `/api/auth/*` twice.** Better Auth owns those routes (D86); adding our limiter on top double-counts.
- **A raw IP or email in Redis.** D91's HMAC salt exists for this. A "temporary" plain IP key becomes a permanent privacy bug.
- **An in-memory rate-limit fake.** D73/D106: use the real shim. A fake cannot prove Lua-script behaviour or key isolation.
- **Encryption that reads `process.env`.** Keys come from the caller and the validated env; the package stays pure (N5).
- **An SSRF log that includes the URL.** A query string can carry a token. D91's field list is closed.
- **A role guard that queries before checking.** `requireRole`/`requireOwner` must refuse before any data access (D84/D139).
- **Clearing a `stub` flag early.** The flag turns on stricter placeholder rules (D67); clearing it on a half-built package makes the gate red for a legitimate reason.
- **Turnstile on public pages.** No client JavaScript and no captcha on creator-facing pages (D101).

### 11.2 Open items

**The Spec 2 frontier is empty.** Every open item raised by the tickets or the grilling is closed: the eight earlier open items were put to the owner and recorded as D156–D162. The one remaining item, which Redis shim won the D106 spike, is an implementation fact rather than a decision — D106 already fixes the method and the digest is pinned when the shim is chosen. Three later decisions place config values that Spec 2 builds: D119 (`limits.budget.inngest`), D123 (`limits.ops` retention and alert thresholds) and D140 (the retention values). They are cited in §6.2/§6.4 and are not new product questions. The plan display name is the title-cased key `Pro` (D75), a config value a pull request can change (D80/D97).

Carry-forward from Spec 1, still open there and not touched by this spec: O-S1-01 (second machine's Node version), O-S1-02 (`RENOVATE_TOKEN` or the Mend app), O-S1-03 (`DEVELOPERS` variable).

---

## 12. Handoff

The next agent should be able to start at §8 phase 1 and finish at §9 without asking a question; the Spec 2 frontier is empty. If a question does arise, it goes into `.scratch/stack-reconciliation/decisions.md` as an open item naming the ticket it blocks, never into a hard-coded guess.

If any two sources disagree, apply §0: `decisions.md` first, `docs/ARCHITECTURE.md` second, `docs/saas/` third, this spec last. In `decisions.md`, the newest entry for a question is the one in force; this spec already records only that answer.

The definition of done is §9. `pnpm verify` is the last command, exactly as in Spec 1.
