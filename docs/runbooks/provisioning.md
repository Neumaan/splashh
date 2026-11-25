# Provisioning runbook

The owner performs the dashboard steps; `pnpm exec tsx scripts/provision-check.mjs`
checks the result and names missing keys without printing values.

1. Neon: create a Postgres 18 project in `aws-us-east-1`; save the pooled and
   direct URLs as `DATABASE_URL` / `DIRECT_URL`.
2. Render: create the free Virginia service from `render.yaml`; `autoDeploy`
   stays false and migrations run in CI only.
3. Cloudflare: put the zone on Cloudflare nameservers, add the apex and `app`
   Workers routes, and a 301 redirect rule from `www` to the apex.
4. Resend: verify `splashh.me`, paste the SPF/DKIM/DMARC values it issues, and
   configure `support@` inbound forwarding.
5. Inngest, Upstash, Better Stack and Sentry: create the free accounts and set
   the env names listed in `apps/api/src/env.ts` and `render.yaml`.
6. Run `node scripts/sentry-selftest.mjs` and `node scripts/smoke.mjs`; record
   the result in `deploy.md`.

Secrets stay native to each platform (D82); there is no Infisical.
