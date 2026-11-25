#!/usr/bin/env node
/**
 * Drift gate (D127): apply committed migrations to a fresh test database,
 * then generate into a throwaway directory. Any written file means the Drizzle
 * schema and the committed SQL disagree.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.env["TEST_DATABASE_URL"];
if (url === undefined || !url.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must name a _test database");
}

const root = process.cwd();
execFileSync("pnpm", ["--filter", "@saas/db", "db:migrate"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
});

// §6.3.7: a second migrate against the same database must be a no-op. A
// non-zero exit means the journal and the applied schema disagree.
execFileSync("pnpm", ["--filter", "@saas/db", "db:migrate"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
});

const out = mkdtempSync(join(tmpdir(), "saas-drift-"));
execFileSync(
  "pnpm",
  ["--filter", "@saas/db", "exec", "drizzle-kit", "generate", "--out", out],
  { cwd: root, stdio: "inherit", env: { ...process.env, DATABASE_URL: url } },
);

const written = readdirSync(out).filter((name) => name.endsWith(".sql"));
if (written.length > 0) {
  console.error(`schema drift: ${written.join(", ")}`);
  process.exit(1);
}
console.log("schema matches committed migrations");
