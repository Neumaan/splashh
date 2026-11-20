# Glossary — `@saas/email`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                    | Meaning here                                                                    |
| ----------------------- | ------------------------------------------------------------------------------- |
| **Template**            | A React Email component compiled to HTML at send time.                          |
| **Transactional email** | Verification, receipt or notice triggered by an event. Not newsletters.         |
| **Sender**              | The verified Resend sender identity. Read from `@saas/config`, never hardcoded. |
| **Delivery event**      | A Resend webhook call, signed with Svix headers and keyed by `svix-id`.         |

## Boundaries

- Imported by `apps/api` only; it performs network calls.
- No direct database access: a template receives plain data.
