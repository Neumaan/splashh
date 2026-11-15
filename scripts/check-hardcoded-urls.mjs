#!/usr/bin/env node
/**
 * A URL in application source is a policy decision hiding in a string. The
 * domain lives in `@saas/config`; localhost and API origins live in validated
 * env. Build config (`astro.config.mjs`) and tests are out of scope: the first
 * is deployment wiring, the second is fixtures.
 */
import { readdir, readFile } from "node:fs/promises";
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
const URL_PATTERN = /\bhttps?:\/\/[^\s"'`<>]+/u;
const CONFIG_PREFIX = "packages/config/";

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

async function* walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) {
        yield* walk(join(directory, entry.name));
      }
      continue;
    }

    if (entry.isFile()) {
      yield join(directory, entry.name);
    }
  }
}

const findings = [];

for await (const file of walk(".")) {
  const path = toPosix(relative(".", file));
  if (!isApplicationSource(path)) {
    continue;
  }

  const contents = await readFile(file, "utf8");
  for (const [index, line] of contents.split(/\r?\n/u).entries()) {
    const trimmed = line.trimStart();
    if (COMMENT_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
      continue;
    }

    const match = URL_PATTERN.exec(line);
    if (match !== null) {
      findings.push({ path, line: index + 1, url: match[0] });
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
