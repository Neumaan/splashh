# Glossary — `@saas/email`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                    | Meaning here                                                                                                                                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Template**            | A React Email component compiled to HTML at send time. Props in, HTML out. Avoid: page, view                                                                                                                                                 |
| **Message**             | One send of one template to one recipient, with a kind, a creator, a status and an idempotency key. Avoid: email, campaign                                                                                                                   |
| **Transactional email** | Verification, reset, booking or billing notice triggered by an event. Never carries marketing footer or unsubscribe.                                                                                                                         |
| **Marketing email**     | A newsletter or broadcast to a consenting subscriber. Always carries unsubscribe and postal details. Avoid: newsletter                                                                                                                       |
| **Sender**              | The verified `no-reply@splashh.me` identity from `@saas/config`. Never a creator-owned domain in phase one (D165).                                                                                                                           |
| **Reply-To**            | Creator contact email for marketing; `support@splashh.me` for platform transactional mail. Not the sender (D165).                                                                                                                            |
| **Email event**         | A Resend lifecycle event about a Message, Svix-signed and keyed by `svix-id`. Avoid: message, click                                                                                                                                          |
| **Suppression**         | A hash + scope + reason rule that stops sends to an address. Not a subscriber status (D170). Avoid: unsubscribe                                                                                                                              |
| **Quiet hours**         | The config window in which automated marketing is deferred, measured in the creator's time zone (D169, D176).                                                                                                                                |
| **Provider cap**        | Resend's daily send ceiling. Neither a quota nor a rate limit; it is an external constraint (D166).                                                                                                                                          |
| **Localization seam**   | Package-root `@saas/i18n` (`createTranslator`, `createFormatters`) plus an email-owned catalog shared with the web and marketing surfaces; `tests/i18n.test.tsx` proves it with test-only fixture copy while `@saas/email` stays a scaffold. |

## Boundaries

- Imported by `apps/api` only; it performs network calls.
- No direct database access: a template receives plain data.
- Localization uses the root `@saas/i18n` API and an email-owned catalog; the package stays `stub: true` until real templates and the client land.
- One provider in phase one: Resend. The interface is a test seam, not a plan for a fallback (D166, D174).
