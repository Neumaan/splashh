#!/usr/bin/env node
/**
 * Guardrail for environment parity (D81). Compares a JSON list of schema keys
 * with a `.env.example` and fails with the missing or undocumented key.
 */
import { readFile } from "node:fs/promises";

const USAGE_EXIT = 2;
const ARGV_OFFSET = 2;
const EXPECTED_ARGUMENTS = 2;
const args = process.argv.slice(ARGV_OFFSET);
if (args.length < EXPECTED_ARGUMENTS) {
  console.error(
    "usage: node scripts/check-env-parity.mjs <keys.json> <.env.example>",
  );
  process.exit(USAGE_EXIT);
}

const keys = JSON.parse(await readFile(args[0], "utf8"));
const lines = (await readFile(args[1], "utf8")).split("\n");
const exampleKeys = lines
  .map((line) => /^([A-Z][A-Z0-9_]*)=/u.exec(line)?.[1])
  .filter((key) => key !== undefined);
const problems = [];

for (const key of keys) {
  if (!exampleKeys.includes(key)) {
    problems.push(`schema key ${key} missing from .env.example`);
  }
}
for (const key of exampleKeys) {
  if (!keys.includes(key)) {
    problems.push(`.env.example key ${key} missing from schema`);
  }
}
for (const [index, line] of lines.entries()) {
  if (
    /^[A-Z][A-Z0-9_]*=/u.test(line) &&
    !(lines[index - 1] ?? "").startsWith("#")
  ) {
    problems.push(`variable on line ${String(index + 1)} has no description`);
  }
}

if (problems.length === 0) {
  console.log("environment parity holds.");
} else {
  for (const problem of problems) console.error(problem);
  process.exitCode = 1;
}
