# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`GLOSSARY-MAP.md`** at the repo root. It lists every context in this monorepo. Read the map first, then open the one or two `GLOSSARY.md` files relevant to the topic — not all of them.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in. These hold system-wide decisions.
- **`apps/<app>/docs/adr/`** and **`packages/<pkg>/docs/adr/`**: context-scoped decisions, if present.

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## File structure

This is a multi-context repo. The root `GLOSSARY-MAP.md` is the entry point:

```
/
├── GLOSSARY-MAP.md                    ← context index + relationships
├── docs/adr/                          ← system-wide decisions
├── apps/
│   ├── marketing/GLOSSARY.md
│   ├── web/GLOSSARY.md
│   └── api/GLOSSARY.md
└── packages/
    ├── config/GLOSSARY.md
    ├── api-contract/GLOSSARY.md
    ├── db/GLOSSARY.md
    ├── auth/GLOSSARY.md
    ├── ui/GLOSSARY.md
    ├── email/GLOSSARY.md
    └── security/GLOSSARY.md
```

Context boundaries follow packages rather than one flat namespace because a `<Link>` in `packages/db` and a link card in `apps/web` are different concepts that must not be merged. The map's **Relationships** section records how the contexts talk to each other.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in the relevant `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in a glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider), or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_
