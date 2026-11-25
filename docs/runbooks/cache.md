# Cache runbook

Rule owner: Spec 7 (D134). This spec ships only the key and the purge helper.

Key: `https://splashh.me/@{slug}?v=<deployId>` where the host comes from
`site.urls.marketing`, the `@` prefix from `routes.public.creator`, and the
deploy id from the short commit SHA (D18a, D95).

Purge: `POST ${CLOUDFLARE_API_BASE_URL}/zones/{zone}/purge_cache` with
`{ files: [url] }` through `safeFetch`, using `CLOUDFLARE_API_TOKEN`. Missing
base URL, token or zone returns a typed disabled result; a Worker
`caches.default.delete()` is never used because it only clears one datacentre.

The Cloudflare Free purge method is a deployment prerequisite. If it is
unavailable, record O-S3-02 and use the documented short-TTL fallback rather
than inventing a paid feature. The HIT → MISS → HIT proof belongs to Spec 7.
