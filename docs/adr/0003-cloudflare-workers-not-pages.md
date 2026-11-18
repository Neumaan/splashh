# Cloudflare Workers for both frontends, not Pages

**Status:** accepted (from D9, 2026-11-14)

`apps/marketing` and `apps/web` both deploy to Cloudflare Workers.

`@astrojs/cloudflare` dropped Pages support in the Astro 6 era, so the Astro adapter decides this. On the free plan the two products have identical limits for this traffic profile: static asset requests are free and unlimited, and only the dynamic profile route draws on the 100,000 daily script requests. Workers also has a six-times larger build budget.

**Consequences:** the zone must be on Cloudflare nameservers, because Workers custom domains require it. If the domain's DNS cannot move, `apps/marketing` cannot run on Workers.
