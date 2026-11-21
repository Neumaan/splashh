# Working in `@saas/config`

## What this package owns

Every product decision that can change: site metadata, plans, routes, limits and defaults.

## What it must never do

- **Nothing hardcoded elsewhere.** If a URL, quota, plan name or domain can change, it belongs here.
- **Stay a leaf.** No imports from other workspace packages; `.dependency-cruiser.cjs` fails the build if one appears.
- **No Node APIs.** This package is bundled into a Workers build.
- **No secrets.** Values here are public or non-sensitive by definition; secrets come from the environment.
- **Wait for the PRD.** Do not invent plans, limits, page fields or link fields.
- **Name things once.** When a term is settled, add it to `GLOSSARY.md`.
