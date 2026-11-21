#!/usr/bin/env node
/**
 * Guardrail for the config invariants (D80, D104). Reads a JSON description of
 * route paths, slugs and positive limits and fails with the offending value.
 */
import { readFile } from "node:fs/promises";

const USAGE_EXIT = 2;
const ARGV_OFFSET = 2;
const EXPECTED_ARGUMENTS = 1;
const args = process.argv.slice(ARGV_OFFSET);
if (args.length < EXPECTED_ARGUMENTS) {
  console.error("usage: node scripts/check-config-invariants.mjs <file.json>");
  process.exit(USAGE_EXIT);
}

const value = JSON.parse(await readFile(args[0], "utf8"));
const problems = [];
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

for (const path of value.paths ?? []) {
  if (!path.startsWith("/")) problems.push(`path ${path} must start with /`);
  if (path !== "/" && path.endsWith("/")) {
    problems.push(`path ${path} must not end with /`);
  }
}
const paths = value.paths ?? [];
if (new Set(paths).size !== paths.length) problems.push("duplicate route path");

const ids = value.planIds ?? [];
if (new Set(ids).size !== ids.length) problems.push("duplicate plan id");

for (const slug of value.slugs ?? []) {
  if (!SLUG.test(slug)) problems.push(`slug ${slug} is not lowercase URL-safe`);
}

for (const limit of value.limits ?? []) {
  if (!Number.isInteger(limit) || limit <= 0) {
    problems.push(`limit ${String(limit)} must be a positive integer`);
  }
}

if (problems.length === 0) {
  console.log("config invariants hold.");
} else {
  for (const problem of problems) console.error(problem);
  process.exitCode = 1;
}
