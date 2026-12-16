#!/usr/bin/env node
/**
 * A URL in application source is a policy decision hiding in a string. The
 * domain lives in `@saas/config`; localhost and API origins live in validated
 * env. Build config (`astro.config.mjs`) and tests are out of scope: the first
 * is deployment wiring, the second is fixtures.
 *
 * With no arguments the scanner walks the repository. With arguments it scans
 * exactly those files, which is how the guardrail meta-test proves the rule
 * fails without weakening the repo-wide run.
 */
import { readdir, readFile, stat } from "node:fs/promises";
import { extname, join, relative, sep } from "node:path";

const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  ".astro",
  ".turbo",
  ".wrangler",
  ".vite",
  "coverage",
  "reports",
  "playwright-report",
  "test-results",
  "tests",
]);
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".astro"]);
const COMMENT_PREFIXES = ["//", "/*", "*", "<!--"];
const URL_PATTERN = /\bhttps?:\/\/[^\s"'`<>]+/gu;
const CONFIG_PREFIX = "packages/config/";
const GUARDRAIL_FIXTURES = "tests/guardrails/fixtures/";
// Standards bodies publish fixed vocabulary identifiers, not deployment
// locations: the JSON-LD `@context` is part of the schema.org spec, so it
// cannot come from `@saas/config`. Anything else still fails.
const VOCABULARY_URLS = new Set(["https://schema.org"]);

function toPosix(path) {
  return path.split(sep).join("/");
}

function isApplicationSource(path) {
  if (!SOURCE_EXTENSIONS.has(extname(path))) {
    return false;
  }

  const parts = path.split("/");
  if (parts[0] === "apps") {
    return parts.includes("src");
  }

  if (parts[0] !== "packages" || path.startsWith(CONFIG_PREFIX)) {
    return false;
  }

  return parts.at(-1) === "index.ts" || parts.includes("lib");
}

/** The guardrail's own evidence must not fail the repo-wide scan. */
function isGuardrailFixture(path) {
  return toPosix(path).replace(/^\.\//u, "").startsWith(GUARDRAIL_FIXTURES);
}

async function* walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (
        !SKIP_DIRS.has(entry.name) &&
        !isGuardrailFixture(join(directory, entry.name))
      ) {
        yield* walk(join(directory, entry.name));
      }
      continue;
    }

    if (entry.isFile()) {
      yield join(directory, entry.name);
    }
  }
}

async function* filesFor(input) {
  const info = await stat(input);
  if (info.isFile()) {
    yield input;
    return;
  }
  yield* walk(input);
}

const ARGUMENTS_BEFORE_PATHS = 2;
const inputs = process.argv.slice(ARGUMENTS_BEFORE_PATHS);
const findings = [];

function matchesInLine(line, path, index) {
  const trimmed = line.trimStart();
  if (COMMENT_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
    return [];
  }
  return [...line.matchAll(URL_PATTERN)]
    .filter((match) => !VOCABULARY_URLS.has(match[0]))
    .map((match) => ({ path, line: index + 1, url: match[0] }));
}

async function* findingsIn(file) {
  const path = toPosix(relative(".", file));
  if (inputs.length === 0 && !isApplicationSource(path)) {
    return;
  }
  const contents = await readFile(file, "utf8");
  for (const [index, line] of contents.split(/\r?\n/u).entries()) {
    yield* matchesInLine(line, path, index);
  }
}

for (const input of inputs.length === 0 ? ["."] : inputs) {
  for await (const file of filesFor(input)) {
    for await (const finding of findingsIn(file)) {
      findings.push(finding);
    }
  }
}

if (findings.length === 0) {
  console.log("No hardcoded URLs in application source.");
} else {
  for (const { path, line, url } of findings) {
    console.error(`${path}:${String(line)}: hardcoded URL ${url}`);
  }
  console.error(
    `\n${String(findings.length)} hardcoded URL(s). Put the value in @saas/config or a validated env schema.`,
  );
  process.exitCode = 1;
}
