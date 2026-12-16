import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { Check, UiIcon } from "../icons";
import { Button } from "../index";

/**
 * Behaviors under test (UI static guardrails):
 * 1. Zero hardcoded hex color literals (`#RGB..#RRGGBBAA`) appear in any
 *    `packages/ui/lib/*.tsx` component file.
 * 2. `@phosphor-icons/react` is imported exclusively inside `packages/ui/icons.ts`
 *    and never directly inside `packages/ui/lib/*`.
 * 3. `@saas/ui` and `@saas/ui/icons` root entry points expose real runtime symbols.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Runtime interaction, network, and database checks are covered in the
 *   jsdom component test files or do not apply to static source invariants.
 */

const UI_ROOT = fileURLToPath(new URL("..", import.meta.url));

describe("@saas/ui static guardrails", () => {
  it("contains zero hardcoded hex color literals in packages/ui/lib/*.tsx", () => {
    const libDir = join(UI_ROOT, "lib");
    const tsxFiles = readdirSync(libDir).filter((name) =>
      name.endsWith(".tsx"),
    );
    expect(tsxFiles.length).toBeGreaterThan(0);

    const hexPattern = /#[0-9a-fA-F]{3,8}\b/u;
    for (const file of tsxFiles) {
      const content = readFileSync(join(libDir, file), "utf8");
      expect(
        hexPattern.test(content),
        `Found hex literal in packages/ui/lib/${file}`,
      ).toBe(false);
    }
  });

  it("imports @phosphor-icons/react only inside packages/ui/icons.ts", () => {
    const libDir = join(UI_ROOT, "lib");
    const tsFiles = readdirSync(libDir).filter(
      (name) => name.endsWith(".ts") || name.endsWith(".tsx"),
    );
    for (const file of tsFiles) {
      const content = readFileSync(join(libDir, file), "utf8");
      expect(
        content.includes("@phosphor-icons/react"),
        `Direct @phosphor-icons/react import in packages/ui/lib/${file}`,
      ).toBe(false);
    }
    expect(typeof Button).toBe("function");
    expect(typeof UiIcon).toBe("function");
    expect(Check).toBeDefined();
  });
});
