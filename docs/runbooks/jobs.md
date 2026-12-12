# Jobs runbook

`maintenance` runs daily at `0 5 * * *` UTC (`limits.ops.jobs.maintenanceCron`).
It purges `webhook_events` older than `limits.ops.retention.webhookEventsDays`,
checks Neon consumption at 70/90, alerts on rows stuck for 24 hours, and writes
one `job_runs` row per run. `processWebhookEvent` re-reads the stored row by id.

Inspect a run:

```sql
select job_name, run_id, status, started_at, finished_at, error
from job_runs order by started_at desc limit 20;
```

Manual retry: open the Inngest dashboard, find the failed run and press _Rerun_.
For a webhook row, fix the handler, then set the row back to `received` and
resend its event:

```sql
update webhook_events
set status = 'received', last_error = null
where provider = 'dodo' and provider_event_id = '<id>';
```

Local replay signs the exact fixture bytes with the test secret:
`pnpm exec tsx scripts/replay-webhook.mjs fixture.json http://localhost:3000/api/webhooks/resend <svix-id> <timestamp> <secret>`.
Never replay against a production URL from this script.
