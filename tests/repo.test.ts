import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  configKeyProblems,
  entryPointProblems,
  missingAgentHeadings,
  missingDocs,
  missingStubFlags,
} from "./support/repo-shape";

/**
 * Repository-shape invariants no single package can own: the docs every
 * workspace carries, the two headings in each AGENTS.md, the README sections
 * that keep `exports` and the code's environment reads honest, and the `stub`
 * flag that says whether a package is real yet.
 *
 * These run with the package tests, so a new app or package that forgets one
 * of them fails `pnpm verify` rather than rotting quietly.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));

describe("workspace shape", () => {
  it("gives every app and package a README, an AGENTS.md and a GLOSSARY.md", () => {
    expect(missingDocs(ROOT)).toEqual([]);
  });

  it("gives every AGENTS.md the two required headings", () => {
    expect(missingAgentHeadings(ROOT)).toEqual([]);
  });

  it("lists every export in its README and points it at a file", () => {
    expect(entryPointProblems(ROOT)).toEqual([]);
  });

  it("documents exactly the config keys the source reads", () => {
    expect(configKeyProblems(ROOT)).toEqual([]);
  });

  it("declares a stub flag in every app and package", () => {
    expect(missingStubFlags(ROOT)).toEqual([]);
  });
});
