# Development setup

From a machine that has never seen this repository to a green `pnpm verify`, in under ten minutes.

This is a private repository, so step 0 is access: an owner has to add you as a collaborator. There is nothing to fork and no public clone.

## Prerequisites

| Tool           | Version                                         | Why                                                                     |
| -------------- | ----------------------------------------------- | ----------------------------------------------------------------------- |
| Node.js        | 26 (latest LTS, 26.13.1 at the time of writing) | `engines` and `.node-version` both say 26. Anything older fails the pin |
| pnpm           | 12.8.1                                          | Pinned by `packageManager`; `corepack` activates it from the repo       |
| Docker Desktop | any current release                             | `pnpm db:up` runs Postgres 18 locally; nothing else uses your machine   |
| Git            | any current release                             | Lefthook hooks are installed by `prepare` on install                    |

```bash
node --version    # v26.x
corepack enable   # makes `pnpm` resolve to the version in package.json
```

## Steps

```bash
git clone https://github.com/Neumaan/splashh.git
cd splashh

pnpm install          # also installs the Git hooks via `prepare`
pnpm db:up            # Postgres 18 in Docker
cp apps/api/.env.example apps/api/.env          # then fill in what you need
cp apps/web/.env.example apps/web/.env
cp apps/marketing/.env.example apps/marketing/.env

pnpm dev              # turbo runs all three apps
pnpm verify           # the full gate, the same one CI runs weekly
```

## What "done" looks like

- `node --version` prints v26.x and `pnpm --version` prints 12.8.1. `.npmrc` sets `engine-strict`, so an older Node is refused at install time.
- `pnpm install` installs Lefthook hooks through `prepare`; `.husky/` and `lint-staged` are gone.
- `pnpm db:up` leaves a healthy container (`docker compose ps`).
- `pnpm verify` exits 0.
- `git commit` triggers the pre-commit hook, and `git push` triggers the pre-push hook. If neither runs, the hooks are not installed: run `pnpm install` again.

## When something fails

- **`Unsupported engine`** — you are on Node 24. Install 26 (`nvm install 26`, `fnm use 26`, or the installer). Nothing else fixes this.
- **`pnpm db:up` cannot connect** — Docker Desktop is not running, or port 5432 is already taken by a local Postgres. Stop the other one; do not change the port, because the `.env.example` files assume 5432.
- **`gitleaks not installed: skipping`** — expected on a machine without gitleaks. CI still scans; install it if you want the local check.
- **Pre-push fails on types or tests** — that is the point of the hook. Fix it before pushing; CI does not re-run those two checks per pull request (see D58).
- **Prettier rewrote files you did not touch** — the pre-commit hook formats staged files. Those are yours; re-stage them.
- **A hook did not run** — run `pnpm exec lefthook install` and check that `core.hooksPath` is not still set from the old Husky setup.
- **`ERR_PNPM_UNSUPPORTED_ENGINE`** — `engine-strict` is on and the machine is below Node 26. Upgrade the machine; do not lower `engines`.
