# Path-based page addresses

**Status:** accepted (from D11, 2026-11-14)

A creator page lives at `domain.com/{slug}`, never at `{slug}.domain.com`.

One origin consolidates SEO authority, needs one certificate, and needs no wildcard DNS or per-creator setup. Astro gives static routes precedence over `src/pages/[slug].astro`, so a real page cannot be shadowed by a creator slug.

**Considered options:** per-creator subdomains were rejected for the wildcard DNS, the per-creator certificate and the split search authority.

**Consequences:** a reserved-slug list must exist (`login`, `pricing`, `blog`, `l`, `api`, …) and slugs need validation. Custom domains for creators (PGE-11) now need their own design, because they cut against the single origin this decision buys.
