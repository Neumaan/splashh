# Incident runbook

Owner: the single repository owner (ADR 0009). On an alert:

1. Acknowledge and open the status page at `site.urls.status`; update it first.
2. Check the failing monitor, the `job_runs` ledger and the Render/Sentry logs.
3. Roll back with a revert commit (D151), not a stale re-dispatch.
4. For data loss, follow `restore.md`; never hand-edit a migration.
5. Contact the provider status page for Neon, Render, Cloudflare, Resend, Dodo
   or Inngest as indicated by the failing component.
6. Notify creators through the configured notice path; message copy arrives with
   Spec 9's templates, not in this repository at M0.
