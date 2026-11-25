# Monitoring runbook

Better Stack Free (D136): two monitors, `https://splashh.me/` and
`https://api.splashh.me/health`, both every three minutes with a two-failure
confirmation. The three-minute ping is the only keep-warm; there is no cron
Worker. Nothing in Better Stack queries Neon.

Status page: `status.splashh.me` via a Cloudflare CNAME to
`statuspage.betteruptime.com` in DNS-only mode. If Free refuses the custom host,
use the provider-hosted URL and record O-S3-04.

Budget register — each row has the free cap, the 70/90 thresholds and a named
check method:

| Watch               | Cap                          | Thresholds | Check method                  |
| ------------------- | ---------------------------- | ---------- | ----------------------------- |
| Neon compute        | 100 CU-hours/month           | 70% / 90%  | daily job through `safeFetch` |
| Cloudflare requests | 100k/day                     | 70% / 90%  | owner dashboard review        |
| Upstash commands    | 500k/month (`limits.budget`) | 70% / 90%  | owner dashboard review        |
| Inngest executions  | 50k/month                    | 70% / 90%  | owner dashboard review        |
| Resend emails       | 100/day, 20k/month           | 70% / 90%  | owner dashboard review        |
| Dodo fees           | per transaction              | none       | monthly manual review         |

`pnpm exec tsx scripts/ops-alert-selftest.mjs` exercises the synthetic crossing. The
99.9% target (D121) is a beta gate, not a promise of the Free plan.
