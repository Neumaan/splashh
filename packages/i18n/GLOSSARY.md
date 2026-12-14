# Glossary — `@saas/i18n`

Terms as they are used inside this package. See [GLOSSARY-MAP.md](../../GLOSSARY-MAP.md).

## Terms

| Term                 | Meaning here                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| **Catalog**          | A surface-owned nested or flat JSON dictionary of ICU MessageFormat strings for one locale.      |
| **Message key**      | A dot-separated semantic identifier referencing a message entry in a catalog.                    |
| **Rich-text slot**   | A named ICU tag (`<terms>...</terms>`) rendered via a caller-supplied React/template element.    |
| **Fallback chain**   | Requested locale → configured fallback → English default (`en`), never returning a raw key.      |
| **Pseudo-locale**    | A test/dev-only expanded string transform used to verify UI overflow and untagged literal copy.   |

## Boundaries

- Core entry (`@saas/i18n`) is framework-agnostic; React bindings live in `@saas/i18n/react`.
- Language policy (`en` only, `en-US` formatting, `ltr`) comes from `@saas/config/site`.
- Account timezone comes from the caller/session, never mutated globally.
