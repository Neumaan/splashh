#!/usr/bin/env node
/**
 * Guardrail for the scoped-query rule (D139). A query against a fixture table
 * must carry an owner filter; an unscoped query fails with the rule name.
 */
import { readFile } from "node:fs/promises";

const USAGE_EXIT = 2;
const ARGV_OFFSET = 2;
const EXPECTED_ARGUMENTS = 1;
const args = process.argv.slice(ARGV_OFFSET);
if (args.length < EXPECTED_ARGUMENTS) {
  console.error("usage: node scripts/check-query-scope.mjs <file.ts>");
  process.exit(USAGE_EXIT);
}

const source = await readFile(args[0], "utf8");
const hasQuery = /\b(?:select|deleteFrom|update)\s*\(/iu.test(source);
const hasOwnerFilter = /\b(?:ownedBy|whereOwner|ownerId)\b/u.test(source);
if (hasQuery && !hasOwnerFilter) {
  console.error("unscoped-query: query without an owner filter");
  process.exitCode = 1;
} else {
  console.log("query is scoped.");
}
