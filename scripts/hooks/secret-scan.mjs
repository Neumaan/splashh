#!/usr/bin/env node
/**
 * The pre-commit secret gate. gitleaks is a third-party binary and is the only
 * thing that decides whether a value is a secret; this script only wires it to
 * the staged files in the current repository and propagates its exit code.
 *
 * CI runs the gitleaks action on every pull request, so a machine without the
 * local binary is not unprotected — it just has no local pre-flight check.
 */
import { spawnSync } from "node:child_process";

function stagedFiles() {
  const result = spawnSync(
    "git",
    ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"],
    {
      encoding: "utf8",
    },
  );
  if (result.status !== 0) {
    throw new Error(`git diff failed: ${result.stderr}`);
  }
  return result.stdout.split("\0").filter((path) => path.length > 0);
}

const files = stagedFiles();
if (files.length === 0) {
  process.exit(0);
}

// On Windows gitleaks is a `.cmd` shim, which Node can only spawn via a shell.
const shell = process.platform === "win32";
const probe = spawnSync("gitleaks", ["version"], { stdio: "ignore", shell });
if (probe.error !== undefined || probe.status !== 0) {
  console.error(
    "gitleaks not installed: skipping local secret scan (CI still runs it)",
  );
  process.exit(0);
}

const scan = spawnSync("gitleaks", ["git", "--staged", "--redact"], {
  stdio: "inherit",
  shell,
});
process.exit(scan.status ?? 1);
