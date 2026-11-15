import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * Zod strips unknown keys by default, which turns a malicious extra field
 * (`role: "admin"`, `isVerified: true`) into a silent no-op instead of a 400.
 * Every object schema must therefore be built with `z.strictObject`; this
 * tripwire fails the moment a `z.object(` appears in the contract.
 *
 * It scans source text, so it also catches a nested object that would
 * otherwise strip its own fields while the outer schema rejects.
 */
const PACKAGE_ROOT = fileURLToPath(new URL("..", import.meta.url));
const LOOSE_OBJECT = /\bz\.object\s*\(/;

function typescriptFiles(directory: string): string[] {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    // `lib/` is empty in the scaffold; nothing to scan yet.
    return [];
  }

  return entries.flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return typescriptFiles(path);
    }
    return entry.name.endsWith(".ts") ? [path] : [];
  });
}

describe("contract schemas", () => {
  it("uses z.strictObject everywhere, never z.object", () => {
    const files = [
      ...typescriptFiles(join(PACKAGE_ROOT, "lib")),
      join(PACKAGE_ROOT, "index.ts"),
    ];

    const offenders = files.filter((file) =>
      LOOSE_OBJECT.test(readFileSync(file, "utf8")),
    );

    expect(offenders).toEqual([]);
  });
});
