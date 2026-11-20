# Long edge TTL with purge on publish

**Status:** accepted (from D18 and D18a, 2026-11-14)

Creator profiles are cached for hours, not 60 seconds, and are purged by URL when the creator publishes. The cache key is deploy-versioned, `/{slug}?v=<deployId>`.

A short TTL scales database wake-ups with the number of pages rather than with traffic: 500 live pages on a 60-second TTL means roughly 500 refreshes a minute and Neon never sleeps. Purging on write means a page is fetched once and then only when its creator edits it. Purging goes through Cloudflare's purge-by-URL API from Fastify, because `caches.default.delete()` inside the Worker only clears one datacentre.

**Consequences:** publish is the single invalidation point, so every write path that changes a public page must purge. A Worker response is not cached merely by sending `Cache-Control`; a Cache Rule or an explicit cache call is required, and that must be verified on a real deploy.
