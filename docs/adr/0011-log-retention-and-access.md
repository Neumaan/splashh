# ADR 0011 — Log retention, access, and what is never logged

Status: accepted (Spec 3, D135, D140, D153)

## Context

The API is a long-lived Node process on Render Free with no paid log sink. A
request line is the only always-on diagnostic, and Sentry is the only exception
destination. Both can leak personal data if the field list is left to a
serializer's defaults.

## Decision

**Logged:** level, time, generated `requestId`, method, route, status and
`durationMs`; event names with provider/event/job/run ids and counts; sanitized
error classes. The redaction list in `apps/api/src/logger.ts` and the scrubber in
`@saas/security` cover authorization, cookies, forwarded and connecting IPs,
`set-cookie`, password/token/email/secret fields, bearer tokens and provider
secret prefixes. A free-text field that can contain an email is never logged;
ids and counts are used instead (D135, §6.7).

**Never logged:** raw IPs, request bodies, query strings, cookies, authorization
headers, email addresses, passwords, tokens, SQLSTATE/driver text in a client
response, or a provider payload.

**Retention:** Render Free keeps logs for 7 days; Sentry's plan offers a 30-day
lookback (D140). There is no third log sink and no paid tier at M0.

**Access:** the single repository owner reads production logs and Sentry
(D135, ADR 0009). Render and Sentry are the processors.

**Source of truth:** a log line is diagnostic, never authoritative. The database
is the source of truth for event, job and settings state.

## Consequences

A change to the redaction list must be made once in the logger and mirrored in
the scrubber; the redaction sample test covers both paths. Retention is bounded
by the providers, so an incident older than 30 days cannot be reconstructed
from logs.
