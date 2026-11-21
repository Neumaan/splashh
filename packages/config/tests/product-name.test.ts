import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { posix, run, runNode } from "../../../tests/support/process";

/**
 * The rename promise: change the product name in site.ts and the interface,
 * email sender and page metadata built from it all change, with no other edit.
 *
 * This builds a tiny consumer with the real esbuild against a copied site.ts,
 * then repeats with only PRODUCT_NAME changed. It greps the BUILT output, never
 * the source text, so a value that reached a component by hardcoding fails.
 */
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const PACKAGE = join(ROOT, "packages", "config");
const ORIGINAL_NAME = "Splashh";
const RENAMED = "Zedbrand";

const CONSUMER = `import { site } from "./site";

// These three lines stand in for the interface, email and metadata consumers.
export const interfaceLabel = site.name;
export const emailSender = site.emailSenders.transactional;
export const pageMetadata = site.tagline + " — " + site.name;

console.log(interfaceLabel, emailSender, pageMetadata);
`;

function bundle(entryDir: string, outFile: string): void {
  const result = run(
    "pnpm",
    [
      "--filter",
      "@saas/api",
      "exec",
      "esbuild",
      posix(join(entryDir, "consumer.ts")),
      "--bundle",
      "--format=esm",
      "--platform=node",
      `--outfile=${posix(join(entryDir, outFile))}`,
    ],
    ROOT,
  );
  expect(result.status, result.output).toBe(0);
}

function fixtureWithName(name: string): { built: string; printed: string } {
  const dir = mkdtempSync(join(tmpdir(), "saas-product-name-"));
  mkdirSync(join(dir, "lib"));
  copyFileSync(join(PACKAGE, "lib", "types.ts"), join(dir, "lib", "types.ts"));
  const source = readFileSync(join(PACKAGE, "site.ts"), "utf8").replace(
    `const PRODUCT_NAME = "${ORIGINAL_NAME}";`,
    `const PRODUCT_NAME = "${name}";`,
  );
  writeFileSync(join(dir, "site.ts"), source);
  writeFileSync(join(dir, "consumer.ts"), CONSUMER);
  bundle(dir, "out.mjs");
  const built = readFileSync(join(dir, "out.mjs"), "utf8");
  const executed = runNode(join(dir, "out.mjs"), []);
  expect(executed.status, executed.output).toBe(0);
  return { built, printed: executed.output };
}

describe("product name is a single config value", () => {
  it("bakes the original name into interface, email and metadata output", () => {
    const { built, printed } = fixtureWithName(ORIGINAL_NAME);
    expect(built).toContain(ORIGINAL_NAME);
    expect(built).toContain("Everything you are, in one place.");
    // Interface label, email sender and metadata title all print the name.
    expect(printed.split(ORIGINAL_NAME).length - 1).toBe(3);
  });

  it("renames every consumer when only site.ts changes", () => {
    const { built, printed } = fixtureWithName(RENAMED);
    expect(built).toContain(RENAMED);
    expect(built).not.toContain(ORIGINAL_NAME);
    expect(built).toContain("Everything you are, in one place.");
    expect(printed.split(RENAMED).length - 1).toBe(3);
    expect(printed).not.toContain(ORIGINAL_NAME);
  });
});
