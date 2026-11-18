import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * Repository-shape invariants that no package can own: the docs every workspace
 * carries, and the promise that a package's `exports` map points at real files.
 *
 * These run with the package tests, so a new app or package that forgets its
 * `AGENTS.md`, or a renamed entry point that leaves a dangling export, fails
 * `pnpm verify` rather than rotting quietly.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const WORKSPACE_KINDS = ["apps", "packages"];
const REQUIRED_DOCS = ["README.md", "AGENTS.md", "GLOSSARY.md"];

function workspaceDirs(): string[] {
  return WORKSPACE_KINDS.flatMap((kind) =>
    readdirSync(join(ROOT, kind), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(ROOT, kind, entry.name)),
  );
}

function exportTargets(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (value === null || typeof value !== "object") {
    return [];
  }
  return Object.values(value).flatMap(exportTargets);
}

function declaredExports(dir: string): unknown {
  const manifest: unknown = JSON.parse(
    readFileSync(join(dir, "package.json"), "utf8"),
  );

  if (
    manifest === null ||
    typeof manifest !== "object" ||
    !("exports" in manifest)
  ) {
    return undefined;
  }

  return manifest.exports;
}

describe("workspace shape", () => {
  it("gives every app and package a README, an AGENTS.md and a GLOSSARY.md", () => {
    const missing = workspaceDirs().flatMap((dir) =>
      REQUIRED_DOCS.filter((name) => !existsSync(join(dir, name))).map((name) =>
        relative(ROOT, join(dir, name)),
      ),
    );

    expect(missing).toEqual([]);
  });

  it("points every export target at a file that exists", () => {
    const dangling = workspaceDirs().flatMap((dir) =>
      exportTargets(declaredExports(dir))
        .filter((target) => !existsSync(join(dir, target)))
        .map((target) => `${relative(ROOT, dir)} -> ${target}`),
    );

    expect(dangling).toEqual([]);
  });
});
