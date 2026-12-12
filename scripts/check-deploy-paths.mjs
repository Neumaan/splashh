#!/usr/bin/env node
/**
 * The changed-path gate (D151). Emits `api`, `marketing`, `web`, `migrate` and
 * `db` as step outputs. An unknown range (first push or dispatch) treats all
 * paths as changed: a missed migration is worse than a redundant no-op.
 */
import { execFileSync } from "node:child_process";

const FIRST_ARGUMENT = 2;
const [before, sha, event] = process.argv.slice(FIRST_ARGUMENT);
const APP_PATHS = [
  "apps/",
  "packages/",
  "pnpm-lock.yaml",
  "package.json",
  "turbo.json",
  "render.yaml",
  ".github/workflows/deploy.yml",
];
const DB_PATHS = ["packages/db/"];
const MIGRATION_PATHS = ["packages/db/drizzle/"];

function changed() {
  if (event !== "push" || !before || /^0+$/u.test(before)) {
    return null;
  }
  return execFileSync("git", ["diff", "--name-only", `${before}..${sha}`], {
    encoding: "utf8",
  }).split("\n");
}

const files = changed();
const matches = (prefixes) =>
  files === null ||
  files.some((file) => prefixes.some((prefix) => file.startsWith(prefix)));

const api = matches(APP_PATHS);
const marketing = matches(APP_PATHS);
const web = matches(APP_PATHS);
const db = matches(DB_PATHS);
const migrate = matches(MIGRATION_PATHS);

process.stdout.write(
  `api=${api}\nmarketing=${marketing}\nweb=${web}\ndb=${db}\nmigrate=${migrate}\n`,
);
