# Sibling subdomains on one registered domain

**Status:** accepted (from D2, 2026-11-14)

`www.` serves the marketing site and creator pages, `app.` serves the dashboard, and `api.` serves Fastify, all under one registered domain.

Better Auth's `advanced.crossSubDomainCookies` needs a shared parent domain. `*.workers.dev`, `*.pages.dev` and `*.onrender.com` are separate sites on the Public Suffix List, so third-party cookies cannot span them and Safari and Chrome block them anyway. The cost is that DNS must live on Cloudflare nameservers, which is free, and that every environment needs the parent domain or a different auth mechanism, which is why previews use bearer tokens instead of cookies.

**Consequences:** the domain string is a single config value, and previews cannot share production's auth model.
