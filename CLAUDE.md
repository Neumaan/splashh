## Agent skills

Packages are deep modules: see [packages/README.md](./packages/README.md) before adding or importing one. Entry points are package-root files; everything in a subfolder is private.

### Issue tracker

Issues live as markdown files under `.scratch/<feature-slug>/` in this repo. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical roles with label strings equal to their names: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`, plus the categories `bug` and `enhancement`. See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context: the root `GLOSSARY-MAP.md` indexes one `GLOSSARY.md` per app and package; system-wide decisions live in `docs/adr/`. See `docs/agents/domain.md`.
