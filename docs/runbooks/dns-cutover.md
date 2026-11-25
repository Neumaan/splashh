# DNS cutover runbook

Lower TTLs 24 hours before cutover. Add the Cloudflare records: apex Worker
route, `app` and `api` custom domains, `www` as a 301 redirect rule to the
apex, and `status` as a DNS-only CNAME to `statuspage.betteruptime.com` (D136).
Paste the SPF, DKIM and DMARC values Resend issues for the verified domain —
never commit invented record values.

Verify with `dig`, deploy the Workers, then run the smoke. Restore the previous
record set and revert the commit if the smoke fails. Custom creator domains are
out of phase one (D115).
