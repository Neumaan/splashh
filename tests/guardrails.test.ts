import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { posix, run, runNode } from "./support/process";
import type { CommandResult } from "./support/process";
import { missingAgentHeadings, missingDocs } from "./support/repo-shape";

/**
 * The guardrail harness. Every Spec 1 rule is pointed at a deliberately broken
 * fixture with the real command, and must report that rule by name; the same
 * command must pass on a clean fixture. The fixtures are excluded from the
 * repo-wide run, so a second assertion confirms the repo run never reports
 * them. No YAML is parsed and no tool is mocked.
 */

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const FIXTURES = join(ROOT, "tests", "guardrails", "fixtures");
function invoke(
  args: string[],
  cwd = ROOT,
  env: NodeJS.ProcessEnv = {},
): CommandResult {
  return run("pnpm", args, cwd, env);
}

function expectRule(result: CommandResult, fragment: string): void {
  expect(result.status).not.toBe(0);
  expect(result.output).toContain(fragment);
}

function expectClean(result: CommandResult): void {
  expect(result.status, result.output).toBe(0);
}

/**
 * The real lint config minus only the fixture exclusion, so the meta-test can
 * lint a fixture without changing what the repo-wide run enforces.
 */
function lintConfigForFixtures(): string {
  const dir = mkdtempSync(join(tmpdir(), "saas-oxlint-"));
  const path = join(dir, "oxlintrc.json");
  const source = readFileSync(join(ROOT, ".oxlintrc.json"), "utf8").replace(
    /^\s*\/\/.*$/gmu,
    "",
  );
  const value: unknown = JSON.parse(source);
  if (value === null || typeof value !== "object") {
    throw new Error(".oxlintrc.json did not parse to an object");
  }
  const parsed: Record<string, unknown> = {};
  for (const [key, setting] of Object.entries(value)) {
    parsed[key] = setting;
  }
  delete parsed["$schema"];
  delete parsed["ignorePatterns"];
  writeFileSync(path, JSON.stringify(parsed, null, 2));
  return path;
}

function emptyIgnoreFile(): string {
  const dir = mkdtempSync(join(tmpdir(), "saas-ignore-"));
  const path = join(dir, "empty-ignore");
  writeFileSync(path, "");
  return path;
}

describe("guardrail fixtures", () => {
  it("fails lint on each budget and passes on a clean fixture", () => {
    const cases: Array<[string, string]> = [
      ["long-function.ts", "max-lines-per-function"],
      ["complexity.ts", "complexity"],
      ["warning-comment.ts", "no-warning-comments"],
      ["any.ts", "no-explicit-any"],
      ["non-null.ts", "no-non-null-assertion"],
      ["floating-promise.ts", "no-floating-promises"],
    ];
    const config = lintConfigForFixtures();
    for (const [file, message] of cases) {
      expectRule(
        invoke([
          "exec",
          "oxlint",
          "--type-aware",
          "--deny-warnings",
          "--config",
          config,
          posix(join(FIXTURES, "lint", file)),
        ]),
        message,
      );
    }
    expectClean(
      invoke([
        "exec",
        "oxlint",
        "--type-aware",
        "--deny-warnings",
        "--config",
        config,
        posix(join(FIXTURES, "lint", "clean.ts")),
      ]),
    );
  }, 120_000);

  it("fails formatting on a badly formatted fixture and passes on a clean one", () => {
    const ignorePath = emptyIgnoreFile();
    expectRule(
      invoke([
        "exec",
        "prettier",
        "--check",
        "--ignore-path",
        ignorePath,
        posix(join(FIXTURES, "format", "bad.ts")),
      ]),
      "bad.ts",
    );
    expectClean(
      invoke([
        "exec",
        "prettier",
        "--check",
        "--ignore-path",
        ignorePath,
        posix(join(FIXTURES, "format", "clean.ts")),
      ]),
    );
  }, 120_000);

  it("fails typecheck on a type error and passes on a clean fixture", () => {
    expectRule(
      invoke([
        "exec",
        "tsc",
        "-p",
        posix(join(FIXTURES, "types", "tsconfig.json")),
      ]),
      "TS2322",
    );
    expectClean(
      invoke([
        "exec",
        "tsc",
        "-p",
        posix(join(FIXTURES, "types", "tsconfig.clean.json")),
      ]),
    );
  }, 120_000);

  it("fails the boundary rule on a relative import into lib/", () => {
    const cwd = join(FIXTURES, "boundaries");
    const config = posix(relative(cwd, join(ROOT, ".dependency-cruiser.cjs")));
    const tsConfig = posix(relative(cwd, join(ROOT, "tsconfig.base.json")));
    const env = { DEPCRUISE_TSCONFIG: tsConfig };

    expectRule(
      invoke(["exec", "depcruise", "-c", config, "apps", "packages"], cwd, env),
      "entrypoint-boundary",
    );
    const cleanDir = join(cwd, "clean");
    expectClean(
      invoke(
        [
          "exec",
          "depcruise",
          "-c",
          posix(relative(cleanDir, join(ROOT, ".dependency-cruiser.cjs"))),
          "apps",
          "packages",
        ],
        cleanDir,
        {
          DEPCRUISE_TSCONFIG: posix(
            relative(cleanDir, join(ROOT, "tsconfig.base.json")),
          ),
        },
      ),
    );
  }, 120_000);

  it("fails the URL scanner on a literal and passes on a clean fixture", () => {
    const scanner = join(ROOT, "scripts", "check-hardcoded-urls.mjs");
    expectRule(
      runNode(scanner, [posix(join(FIXTURES, "urls", "bad.ts"))]),
      "hardcoded URL https://example.com/api",
    );
    const clean = join(mkdtempSync(join(tmpdir(), "saas-url-")), "clean.ts");
    writeFileSync(clean, "export const value = 1;\n");
    expectClean(runNode(scanner, [posix(clean)]));

    // The JSON-LD vocabulary identifier is a spec constant, not a deployment
    // URL, so the scanner allows it explicitly.
    const vocabulary = join(
      mkdtempSync(join(tmpdir(), "saas-url-vocabulary-")),
      "vocabulary.ts",
    );
    writeFileSync(vocabulary, 'export const context = "https://schema.org";\n');
    expectClean(runNode(scanner, [posix(vocabulary)]));
  }, 120_000);

  it("fails each structural rule on its fixture and passes on a clean fixture", () => {
    const cwd = join(FIXTURES, "structural");
    const configDir = mkdtempSync(join(tmpdir(), "saas-sg-"));
    const config = join(configDir, "sgconfig.yml");
    writeFileSync(
      config,
      `ruleDirs:\n  - ${posix(join(ROOT, "tools", "ast-grep", "rules"))}\n`,
    );
    const source = "apps/sample/src";
    const cases: Array<[string, string]> = [
      ["direct-fetch.ts", "no-direct-fetch"],
      ["raw-env.ts", "no-raw-process-env"],
      ["empty-catch.ts", "no-empty-catch"],
      ["fake-delay.ts", "no-fake-delays"],
      ["not-implemented.ts", "no-not-implemented"],
      ["raw-drizzle.ts", "no-raw-drizzle"],
      ["raw-drizzle-multiline.ts", "no-raw-drizzle"],
      ["raw-sql.ts", "no-raw-drizzle"],
      ["hand-crypto.ts", "no-hand-written-crypto"],
      ["literal-route.tsx", "no-literal-route"],
      ["literal-route-call.ts", "no-literal-route-call"],
      ["stryker-disable.ts", "no-stryker-disable"],
    ];
    for (const [file, rule] of cases) {
      expectRule(
        invoke(
          [
            "exec",
            "ast-grep",
            "scan",
            "-c",
            posix(config),
            `${source}/${file}`,
          ],
          cwd,
        ),
        rule,
      );
    }
    expectClean(
      invoke(
        ["exec", "ast-grep", "scan", "-c", posix(config), `${source}/clean.ts`],
        cwd,
      ),
    );
  }, 120_000);

  it("fails duplication on a copied block and passes on a clean fixture", () => {
    const cwd = join(FIXTURES, "duplication");
    expectRule(invoke(["exec", "jscpd", "."], cwd), "too many duplicates");
    expectClean(invoke(["exec", "jscpd", "."], join(cwd, "clean")));
  }, 120_000);

  it("fails knip on an unresolved import and passes on a clean fixture", () => {
    const cli = join(ROOT, "node_modules", "knip", "bin", "knip.js");
    const cwd = join(FIXTURES, "knip");
    expectRule(
      runNode(
        cli,
        ["-c", "knip.json", "--include", "unresolved", "--no-gitignore"],
        cwd,
      ),
      "missing-module",
    );
    expectClean(
      runNode(
        cli,
        ["-c", "knip.json", "--include", "unresolved", "--no-gitignore"],
        join(cwd, "clean"),
      ),
    );
  }, 120_000);

  it("fails peers on a conflicting lockfile and passes on the repo lockfile", () => {
    expectRule(
      invoke([
        "peers",
        "check",
        "--lockfile-only",
        "-C",
        posix(join(FIXTURES, "peers")),
      ]),
      "unmet peer react",
    );
    expectClean(
      invoke(["peers", "check", "--lockfile-only", "-C", posix(ROOT)]),
    );
  }, 120_000);

  it("fails the doc check on a missing file and passes when it is present", () => {
    const broken = join(FIXTURES, "docs");
    expect(missingDocs(broken).map(posix)).toContain("apps/sample/AGENTS.md");
    expect(missingAgentHeadings(broken)).toEqual([]);

    const cleanRoot = mkdtempSync(join(tmpdir(), "saas-docs-"));
    const clean = join(cleanRoot, "apps", "sample");
    mkdirSync(clean, { recursive: true });
    for (const file of [
      "package.json",
      "index.ts",
      "README.md",
      "GLOSSARY.md",
    ]) {
      copyFileSync(join(broken, "apps", "sample", file), join(clean, file));
    }
    writeFileSync(
      join(clean, "AGENTS.md"),
      "# Fixture\n\n## What this package owns\n\nNothing.\n\n## What it must never do\n\nNothing.\n",
    );
    expect(missingDocs(cleanRoot)).toEqual([]);
  }, 120_000);

  it("fails config invariants on a broken fixture and passes on a clean one", () => {
    const script = join(ROOT, "scripts", "check-config-invariants.mjs");
    expectRule(
      runNode(script, [posix(join(FIXTURES, "config-invariants", "bad.json"))]),
      "duplicate route path",
    );
    expectClean(
      runNode(script, [
        posix(join(FIXTURES, "config-invariants", "clean.json")),
      ]),
    );
  }, 120_000);

  it("fails environment parity on a missing key and passes on a clean example", () => {
    const script = join(ROOT, "scripts", "check-env-parity.mjs");
    const dir = join(FIXTURES, "env-parity");
    expectRule(
      runNode(script, [
        posix(join(dir, "keys.json")),
        posix(join(dir, "bad.env")),
      ]),
      "schema key RATE_LIMIT_SALT missing",
    );
    expectClean(
      runNode(script, [
        posix(join(dir, "keys.json")),
        posix(join(dir, "clean.env")),
      ]),
    );
  }, 120_000);

  it("fails the scoped-query rule on an unscoped fixture and passes on a scoped one", () => {
    const script = join(ROOT, "scripts", "check-query-scope.mjs");
    const dir = join(FIXTURES, "unscoped-query");
    expectRule(runNode(script, [posix(join(dir, "bad.ts"))]), "unscoped-query");
    expectClean(runNode(script, [posix(join(dir, "clean.ts"))]));
  }, 120_000);

  it("fails the import smoke on a missing subpath and passes on real entries", () => {
    const dir = join(FIXTURES, "import-smoke");
    expectRule(
      invoke(["exec", "tsc", "-p", posix(join(dir, "tsconfig.json"))]),
      "TS2307",
    );
    expectClean(
      invoke(["exec", "tsc", "-p", posix(join(dir, "tsconfig.clean.json"))]),
    );
  }, 120_000);

  it("keeps every fixture out of the repo-wide runs", () => {
    const repoLint = invoke([
      "exec",
      "oxlint",
      "--type-aware",
      "--deny-warnings",
      ".",
    ]);
    expect(repoLint.output).not.toContain("guardrails/fixtures");
    const repoUrls = runNode(
      join(ROOT, "scripts", "check-hardcoded-urls.mjs"),
      [],
    );
    expect(repoUrls.output).not.toContain("guardrails/fixtures");
    const repoStructural = invoke(["exec", "ast-grep", "scan"]);
    expect(repoStructural.output).not.toContain("guardrails/fixtures");
    const repoBoundaries = invoke([
      "exec",
      "depcruise",
      "--validate",
      ".dependency-cruiser.cjs",
      "apps",
      "packages",
    ]);
    expect(repoBoundaries.output).not.toContain("guardrails/fixtures");
    const repoFormat = invoke(["exec", "prettier", "--check", "."]);
    expect(repoFormat.output).not.toContain("guardrails/fixtures");
    const repoTypes = invoke(["exec", "tsc", "-p", "tsconfig.json"]);
    expect(repoTypes.output).not.toContain("guardrails/fixtures");
    const repoDuplication = invoke([
      "exec",
      "jscpd",
      "apps",
      "packages",
      "--mode",
      "strict",
      "--fail-on-empty",
    ]);
    expect(repoDuplication.output).not.toContain("guardrails/fixtures");
    const repoKnip = invoke(["knip"]);
    // A configuration hint about the ignore entry is not a fixture finding.
    const hintStart = repoKnip.output.indexOf("Configuration hints");
    const knipFindings =
      hintStart === -1 ? repoKnip.output : repoKnip.output.slice(0, hintStart);
    expect(knipFindings).not.toContain("guardrails/fixtures");
  }, 120_000);
});
