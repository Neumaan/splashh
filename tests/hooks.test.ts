import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { copyTree, posix, run } from "./support/process";

/**
 * Hook behaviour, not hook text. Each case builds a throwaway git repository,
 * copies the real `lefthook.yml` and the config it invokes, installs the hooks
 * and lets `git commit` run them. The only double is a fake `gitleaks`
 * executable for the secret case: gitleaks is a third-party binary that is not
 * installed on this machine, and the seam under test is the hook's wiring and
 * exit code, not gitleaks' detection rules.
 */

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

function makeRepo(): { path: string; source: string; bin: string } {
  const path = mkdtempSync(join(tmpdir(), "saas-hooks-"));
  copyTree(ROOT, path);
  symlinkSync(
    join(ROOT, "node_modules"),
    join(path, "node_modules"),
    "junction",
  );

  run("git", ["init", "-q"], path);
  run("git", ["config", "user.email", "fixture@example.com"], path);
  run("git", ["config", "user.name", "Fixture"], path);

  const bin = join(path, "bin");
  mkdirSync(bin, { recursive: true });
  const source = join(path, "apps", "sample", "src", "index.ts");
  mkdirSync(join(path, "apps", "sample", "src"), { recursive: true });
  mkdirSync(join(path, "packages", "sample", "lib"), { recursive: true });
  writeFileSync(
    join(path, "packages", "sample", "index.ts"),
    'export const helper = "ok";\n',
  );
  writeFileSync(
    join(path, "packages", "sample", "lib", "impl.ts"),
    'export const secret = "secret";\n',
  );
  writeFileSync(source, 'export const value = "clean";\n');

  const installed = run(
    "pnpm",
    ["exec", "lefthook", "install", "--force"],
    path,
  );
  expect(installed.status, installed.output).toBe(0);

  return { path, source, bin };
}

function stageAll(path: string): void {
  // Only the probe files are staged. Staging the whole copied repository would
  // make the lint command report unrelated fixtures and hide the rule under
  // test.
  const added = run("git", ["add", "apps/sample", "packages/sample"], path);
  expect(added.status, added.output).toBe(0);
}

function fakeGitleaks(bin: string): NodeJS.ProcessEnv {
  const script = join(bin, "gitleaks-fixture.mjs");
  writeFileSync(
    script,
    [
      'import { execFileSync } from "node:child_process";',
      'if (process.argv[2] === "version") { console.log("fake 1.0"); process.exit(0); }',
      'const files = execFileSync("git", ["diff", "--cached", "--name-only", "-z"], { encoding: "utf8" })',
      '  .split("\\u0000").filter(Boolean);',
      'const fs = await import("node:fs");',
      "for (const file of files) {",
      '  if (/TEST_SECRET_[A-Z0-9]{6}/u.test(fs.readFileSync(file, "utf8"))) {',
      '    console.error("Finding: fake secret in " + file);',
      "    process.exit(1);",
      "  }",
      "}",
    ].join("\n"),
  );
  if (process.platform === "win32") {
    writeFileSync(
      join(bin, "gitleaks.cmd"),
      `@echo off\r\nnode "${posix(script)}" %*\r\n`,
    );
  } else {
    writeFileSync(
      join(bin, "gitleaks"),
      `#!/bin/sh\nexec node "${posix(script)}" "$@"\n`,
      {
        mode: 0o755,
      },
    );
  }
  return {
    PATH: `${bin}${delimiter}${process.env["PATH"] ?? ""}`,
    Path: `${bin}${delimiter}${process.env["Path"] ?? process.env["PATH"] ?? ""}`,
  };
}

describe("git hooks", () => {
  it("rejects a staged fake secret", () => {
    const { path, source, bin } = makeRepo();
    writeFileSync(source, 'export const value = "TEST_SECRET_ABC123";\n');
    stageAll(path);

    const result = run(
      "git",
      ["commit", "-m", "chore: secret probe"],
      path,
      fakeGitleaks(bin),
    );
    expect(result.status, result.output).not.toBe(0);
    expect(result.output).toContain("fake secret");
  }, 120_000);

  it("rejects a non-Conventional commit message", () => {
    const { path } = makeRepo();
    stageAll(path);
    const result = run(
      "git",
      ["commit", "-m", "not a conventional message"],
      path,
    );
    expect(result.status).not.toBe(0);
    expect(result.output.toLowerCase()).toContain("commitlint");
  }, 120_000);

  it("rewrites an unformatted staged file", () => {
    const { path, source } = makeRepo();
    writeFileSync(source, "export const value={a:1}\n");
    stageAll(path);
    const result = run("git", ["commit", "-m", "chore: format probe"], path);
    expect(result.status, result.output).toBe(0);
    expect(readFileSync(source, "utf8")).toBe(
      "export const value = { a: 1 };\n",
    );
  }, 120_000);

  it("rejects a boundary violation", () => {
    const { path, source } = makeRepo();
    writeFileSync(
      source,
      'import { secret } from "../../../packages/sample/lib/impl";\nexport const value = secret;\n',
    );
    stageAll(path);
    const result = run("git", ["commit", "-m", "chore: boundary probe"], path);
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("entrypoint-boundary");
  }, 120_000);
});
