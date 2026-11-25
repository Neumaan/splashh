import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { copyTree, runNode } from "./support/process";

/**
 * The committed template must keep working after a rename, and its boundary
 * must hold without a linter. A real Node resolver and the real compiler run
 * against a copy of `packages/example` linked into a temporary workspace.
 */

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const NAME = "@saas/example-clone";

describe("package template", () => {
  it("imports through the entry point and refuses a deep import in Node and TypeScript", () => {
    const temp = mkdtempSync(join(tmpdir(), "saas-template-"));
    const packageDir = join(temp, "package");
    copyTree(join(ROOT, "packages", "example"), packageDir);

    const manifestPath = join(packageDir, "package.json");
    const manifest: unknown = JSON.parse(readFileSync(manifestPath, "utf8"));
    if (
      manifest === null ||
      typeof manifest !== "object" ||
      !("name" in manifest)
    ) {
      throw new Error("template manifest has no name");
    }
    writeFileSync(
      manifestPath,
      JSON.stringify({ ...manifest, name: NAME }, null, 2),
    );

    const links = join(temp, "node_modules", "@saas");
    mkdirSync(links, { recursive: true });
    symlinkSync(packageDir, join(links, "example-clone"), "junction");

    const happy = join(temp, "happy.mjs");
    writeFileSync(
      happy,
      `import { greet } from "${NAME}";\nif (greet("world") !== "Hello, world.") { process.exit(1); }\n`,
    );
    const happyResult = runNode(happy, [], temp);
    expect(happyResult.status, happyResult.output).toBe(0);

    const deep = join(temp, "deep.mjs");
    writeFileSync(deep, `import "${NAME}/lib/impl";\n`);
    const deepResult = runNode(deep, [], temp);
    expect(deepResult.status).not.toBe(0);
    expect(deepResult.output).toContain("ERR_PACKAGE_PATH_NOT_EXPORTED");

    const deepTs = join(temp, "deep.ts");
    writeFileSync(
      deepTs,
      `import { formatGreeting } from "${NAME}/lib/impl";\nexport const value = formatGreeting("x");\n`,
    );
    writeFileSync(
      join(temp, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          module: "ESNext",
          moduleResolution: "Bundler",
          noEmit: true,
          strict: true,
          types: [],
        },
        files: ["deep.ts"],
      }),
    );
    const compiler = join(ROOT, "node_modules", "typescript", "bin", "tsc");
    const tscResult = runNode(compiler, ["-p", "tsconfig.json"], temp);
    expect(tscResult.status).not.toBe(0);
    expect(tscResult.output).toContain("TS2307");
  }, 120_000);
});
