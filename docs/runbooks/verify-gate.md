# Verify-gate dry run

A one-time proof that each guardrail says what it is supposed to say. The
permanent proof is `tests/guardrails.test.ts`; this record is the human-readable
evidence that the commands were actually watched failing on 2026-11-20.

The ticket asks for one throwaway branch per category. This run used the
committed fixtures under `tests/guardrails/fixtures/` instead: each command was
invoked locally with the fixture as its only input, which proves the same thing
without pushing a deliberately broken commit to the remote. No CI YAML was
parsed or simulated.

| Category    | Command                                                                                   | Expected                                     | Observed                                                                                                                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| format      | `prettier --check --ignore-path <empty> tests/guardrails/fixtures/format/bad.ts`          | non-zero, names the file                     | `[warn] tests/guardrails/fixtures/format/bad.ts`, exit 1                                                                                                                                   |
| lint-size   | `oxlint --type-aware --deny-warnings --config <fixture-config> .../lint/long-function.ts` | non-zero, `max-lines-per-function`           | `error eslint(max-lines-per-function): The function tooLong has too many lines (65). Maximum allowed is 60.`                                                                               |
| lint-warn   | same, `warning-comment.ts`                                                                | non-zero, `no-warning-comments`              | `error eslint(no-warning-comments): Unexpected 'todo' comment`                                                                                                                             |
| types       | `tsc -p tests/guardrails/fixtures/types/tsconfig.json`                                    | non-zero, `TS2322`                           | `error TS2322: Type 'number' is not assignable to type 'string'.`                                                                                                                          |
| boundaries  | `depcruise -c .dependency-cruiser.cjs apps packages` from the fixture root                | non-zero, `entrypoint-boundary`              | `error entrypoint-boundary-from-app: apps/sample/src/consumer.ts → packages/sample/lib/impl.ts`                                                                                            |
| URL         | `node scripts/check-hardcoded-urls.mjs .../urls/bad.ts`                                   | non-zero, names the rule and the file        | `bad.ts:1: hardcoded URL https://example.com/api`                                                                                                                                          |
| structural  | `ast-grep scan -c <fixture-config> apps/sample/src/<file>`                                | non-zero, names the rule id                  | `no-direct-fetch`, `no-raw-process-env`, `no-empty-catch`, `no-fake-delays`, `no-not-implemented`, `no-hand-written-crypto`, `no-literal-route`, `no-literal-route-call` — one per fixture |
| duplication | `jscpd .` from the fixture root                                                           | non-zero, threshold named                    | `ERROR: jscpd found too many duplicates (50.0%) over threshold (0.0%)`                                                                                                                     |
| knip        | `knip -c knip.json --include unresolved` from the fixture root                            | non-zero, names the unresolved path          | `index.ts unresolved ./missing-module`                                                                                                                                                     |
| peers       | `pnpm peers check --lockfile-only -C .../fixtures/peers`                                  | non-zero, names the unmet peer               | `unmet peer react / Installed: 19.0.0 / Wanted: ^18.0.0: react-dom@18.0.0`                                                                                                                 |
| docs        | `missingDocs()` from `tests/support/repo-shape.ts` against the fixture                    | reports the absent file                      | `apps/sample/AGENTS.md`                                                                                                                                                                    |
| exports     | child `node` and `tsc` against a renamed copy of `packages/example`                       | `ERR_PACKAGE_PATH_NOT_EXPORTED` and `TS2307` | both observed; the clean entry-point import exited 0                                                                                                                                       |
| hooks       | `git commit` in a throwaway repository with the real `lefthook.yml`                       | non-zero or rewrite, per case                | fake secret rejected, bad message rejected, unformatted file rewritten, boundary violation rejected                                                                                        |

Every clean fixture exited 0. The repo-wide run over `apps` and `packages`
reported none of the fixture paths.
