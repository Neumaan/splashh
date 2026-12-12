# Deploy runbook

A push to `main` runs `.github/workflows/deploy.yml`: diff, drift check,
migrate with `DIRECT_URL`, Render hook, marketing Worker, web Worker, smoke.
`workflow_dispatch` deploys the same commit without a code change. There is no
reviewer and no `environment:` gate (D150) and Render `autoDeploy` stays false.

Order: migrate → API → marketing → web → smoke. A migration failure stops
before Render; a failed API health poll stops before the frontends.

Rollback is a revert commit (D151); the reverted tree redeploys through the same
workflow. Migrations are forward-only, so a destructive change must go through
expand-then-contract over at least one deploy. Data loss uses `restore.md`.

## First deploy smoke

_Record the date, the operator and the result of `pnpm exec tsx scripts/smoke.mjs` here._
