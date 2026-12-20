# Glossary — `@saas/config`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                      | Meaning here                                                                                                                                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Site**                  | Product identity: name, registered domain, subdomain URLs, support address and social links.                                                                                                                         |
| **Plan**                  | The subscription a creator buys. Phase one has one plan, `pro`, with two billing intervals.                                                                                                                          |
| **Price**                 | An amount, currency and interval attached to a plan. The interval is monthly or annual, not a plan.                                                                                                                  |
| **Quota**                 | A plan entitlement: subscribers, marketing emails per month, quizzes, event types, versions.                                                                                                                         |
| **Entitlement**           | The resolved set of quotas and feature switches for a plan.                                                                                                                                                          |
| **Rate limit**            | An abuse throttle per route and identity. Never a plan entitlement, never a product feature.                                                                                                                         |
| **Route**                 | A path or URL builder shared by marketing, web and the API.                                                                                                                                                          |
| **Reserved slug**         | A brand, impersonation or system name a creator may not claim under `/@`. Product routes cannot collide because of the `@` prefix.                                                                                   |
| **Default**               | A product default that every creator starts with, such as double opt-in or the reminder time.                                                                                                                        |
| **Badge**                 | The "Made with Splashh" mark on a creator page. On by default; the creator can remove it.                                                                                                                            |
| **Ops limit**             | An operational threshold, not a plan entitlement: maintenance retention, Neon consumption alert percentages, job budgets (D123).                                                                                     |
| **Inngest budget**        | The background-execution ceiling and its alert points (D119).                                                                                                                                                        |
| **App name**              | `site.appName`, sent to Postgres as `application_name` by the API pool (D128).                                                                                                                                       |
| **Pool limits**           | `limits.db`: connection count and connect, idle and query timeouts (D128).                                                                                                                                           |
| **Stuck window**          | `limits.webhooks.stuckAfterHours`: when an open webhook row is alerted (D149).                                                                                                                                       |
| **Slug cooldown**         | `limits.auth.slugCooldownDays`: 30-day period before a released slug becomes claimable again (`D191`).                                                                                                               |
| **Recent auth**           | `limits.auth.recentAuthMinutes`: 10-minute window for sensitive account actions (`D202c`).                                                                                                                           |
| **Legal consent**         | `defaults.legal`: minimum sign-up age (`18`) and current Terms/Privacy version (`D184`).                                                                                                                             |
| **Theme policy**          | `site.theme`: allowed color modes (`system`, `light`, `dark`), default mode, and parent-domain preference cookie (`D206`).                                                                                           |
| **Brand asset**           | `site.assets`: reviewed wordmark, symbol, social card, favicon, touch icon and `pwaIcons` references. Null/empty until O-S5-02 approves the artwork.                                                                 |
| **Legal identity**        | `site.legalIdentity`: operator-verified legal name and postal address. Empty and `verified: false` until O-S5-03 signs it off.                                                                                       |
| **Performance budget**    | `limits.budgets`: initial cold-route transfer ceilings for dashboard JS, marketing JS, CSS, and fonts (`D223`).                                                                                                      |
| **PWA policy**            | `site.pwa`: manifest, service-worker and offline-fallback paths, scope, start URL, display mode, cache/update/lock names and manifest color token mappings (`D214`, `D215`, `D226`).                                 |
| **Content limit**         | `limits.content` / `limits.blocksPerPage` / `limits.text`: the page document contract bounds — document KiB, node counts, destination and text lengths, display name, header, alt and caption caps (`D160`, `D233`). |
| **Pages bounds**          | `limits.pages`: the Pages list batch size (20 rows) and the owner-scoped search input cap (100 characters, D234).                                                                                                    |
| **Editor bounds**         | `limits.editor`: undo history size (`100`), typing coalescing window (`1000` ms), pending-input entry cap (`200`) and the changed validated draft backup cadence (`600000` ms, D231–D232).                           |
| **Schedule bounds**       | `limits.schedule`: the page-builder schedule input cap (64 characters) and creator-zone identifier cap (100 characters, D237).                                                                                       |
| **UI defaults**           | `defaults.ui`: default color mode (`system`) and off-screen confirmation toast timeout (`8000` ms, `D212`).                                                                                                          |
| **Link icon key**         | One of the curated `linkIconKeys` in `link-visuals.ts`: the optional decorative Phosphor icon a Link block may show instead of a ready thumbnail (`D235`, `T06.05`).                                                 |
| **Social network policy** | `socialNetworkPolicy`: each offered social/contact network's address kind (`web`, `email` or `phone`) and, for named networks, the hosts its full profile URLs may use (`D235`).                                     |

| **Provider embed policy** | `provider-embed*` values in `provider-embeds.ts`: the approved D236 video/music providers, their exact HTTPS share hosts, canonical and official embed origins, and the exact frame origins a scoped `frame-src` may allow (`T06.07`). |
| **Provider share URL** | An exact D236 HTTPS provider link accepted by `parseProviderShareUrl` (YouTube/Vimeo for Video; Spotify/Apple Music/SoundCloud for Music); tracking parameters and playlist context are stripped while Vimeo privacy hashes and Apple Music track selectors stay, and raw iframe HTML, credentials, ports, fragments and unsupported paths are rejected without any provider request (T06.07). |
| **Provider embed** | The parser output `{ kind, provider, canonicalUrl, embedUrl }`: the canonical persistent provider link plus the official iframe URL derived only from parsed identifiers on the configured embed origin (D236, T06.07). |
| **Embed handoff** | `embedBlockHandoff` output for a publish-complete Video or Music block: `kind`, `blockId`, `provider`, `canonicalUrl`, `embedUrl`, `frameOrigin`, `activation: "visitor-action-and-consent"` and `networkBeforeActivation: "none"`; `embedBlockHandoffSchema` re-parses the canonical URL and cross-checks the provider, embed URL and frame origin (T06.07). |

## Status

Live. The settled Spec 2 decisions D74–D118 and D156–D162, plus the config values placed by D119/D123/D140, the Spec 6 page-document content bounds of D233, the Pages management batch/search bounds of D234, the editor undo/pending-input/backup bounds of D231–D232, the curated Link icon keys of D235, the social network destination policy of D235, the schedule input/zone bounds of D237 and the D236 provider-embed allow-list of T06.07, are encoded in the eight root entries and pinned by the invariant, route-on-disk, social policy, provider-embed and product-name tests.

## Boundaries

- A leaf package: it imports nothing else from the workspace.
- No Node-only APIs. The Workers build reads it too.
- No build step (D8); consumers import the source.
- Quotas and rate limits are distinct types. A quota is a plan entitlement; a rate limit is an abuse throttle. They do not share a table, a helper or a name.
