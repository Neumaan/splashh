# Secrets

The only secrets document (D82). Secrets live in platform-native stores; there is no hosted sync service and no rotation ADR. `gitleaks` is the only scanner (D110).

## Where secrets live

| Context                        | Store                                                                                    |
| ------------------------------ | ---------------------------------------------------------------------------------------- |
| API production                 | Render environment variables (`render.yaml` names them; values are set in the dashboard) |
| Workers, if one needs a secret | `wrangler secret put`                                                                    |
| CI                             | GitHub Actions secrets                                                                   |
| Local                          | `.env` copied from the app's `.env.example`, never committed                             |

Every value is read once through that app's `src/env.ts`, which validates at boot. No source file reads a secret through a bare `process.env` access, and `/health` reports booleans only.

## Inventory

| Variable                                                                 | Owner                    | Rotation                          | Leak response                                                              |
| ------------------------------------------------------------------------ | ------------------------ | --------------------------------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`, `DIRECT_URL`                                             | operator                 | on credential change, immediately | rotate the Neon role, revoke the old one, redeploy                         |
| `TEST_DATABASE_URL`                                                      | operator                 | quarterly                         | rotate the local/CI role                                                   |
| `CLERK_SECRET_KEY`                                                       | operator                 | 90 days                           | revoke in Clerk dashboard, issue new, redeploy API                         |
| `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`                    | maintainer               | on Clerk app change               | public client key; correct value and redeploy                              |
| `PUBLIC_SITE_URL`, `PUBLIC_API_URL`, `VITE_API_URL`                      | maintainer               | on URL change                     | correct the value, redeploy; not a secret                                  |
| `PUBLIC_DEPLOY_ID`                                                       | CI workflow (maintainer) | every deploy                      | correct the value, redeploy; not a secret (short commit SHA matching API)  |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                     | operator                 | 90 days                           | rotate the REST token, redeploy                                            |
| `RATE_LIMIT_SALT`                                                        | operator                 | on suspected key leak             | rotate; buckets reset, which is accepted (D91)                             |
| `SENSITIVE_DATA_KEY_ID`, `SENSITIVE_DATA_KEYS`                           | operator                 | on compromise or annually         | add a new key to the ring, advance the id, re-encrypt lazily on read (D89) |
| `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`                                | operator                 | 90 days                           | revoke in Resend, issue new, redeploy                                      |
| `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`                     | operator                 | 90 days                           | revoke in Dodo, issue new, redeploy                                        |
| `DODO_PRODUCT_ID_PRO_MONTHLY`, `DODO_PRODUCT_ID_PRO_YEARLY`              | maintainer               | on product change                 | correct the env id; not a secret                                           |
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`                               | operator                 | 90 days                           | rotate in Inngest, redeploy                                                |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | operator                 | 90 days                           | revoke the access key in Cloudflare, issue new                             |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`                             | operator                 | 90 days                           | revoke the token, issue a scoped replacement                               |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`                             | operator                 | 90 days                           | rotate in Cloudflare; absent means Turnstile is off (D159)                 |
| `NEON_API_KEY`, `NEON_PROJECT_ID`, `NEON_API_BASE_URL`                   | operator                 | 90 days                           | rotate the Neon API key; the base URL and project id are not secrets       |
| `RESEND_API_BASE_URL`, `CLOUDFLARE_API_BASE_URL`, `OPS_ALERT_EMAIL`      | maintainer               | on provider change                | not secrets; correct the values                                            |
| `SENTRY_DSN`                                                             | maintainer               | on project change                 | not a secret; correct the value                                            |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`                      | operator                 | 90 days                           | build secret only; never read by runtime code                              |
| `CORS_DEV_ORIGINS`                                                       | maintainer               | on local setup change             | local only; rejected when `NODE_ENV=production`                            |
| `NODE_ENV`, `PORT`, `LOG_LEVEL`, `DIRECT_URL`, `TEST_DATABASE_URL`       | maintainer               | n/a                               | operational settings, not secrets                                          |

## Leak response

1. Revoke the credential at the provider first, before editing any config.
2. Replace it in the platform store and redeploy the affected app.
3. Rotate anything derived from it (API keys/sessions in Clerk for `CLERK_SECRET_KEY`, buckets for `RATE_LIMIT_SALT`, key ring entries for `SENSITIVE_DATA_KEYS`).
4. Record the incident and the rotation time here. If a value was ever committed, purge it from history and treat the repo as compromised until the provider confirms revocation.

`.env.example` files carry descriptions but no secret values; the per-app parity tests enforce that.
