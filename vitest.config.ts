import { defineConfig } from "vitest/config";

/**
 * One config at the root, not one per package: the workspace is the unit that
 * gets tested, and a per-package config is a place for behaviour to drift.
 *
 * `passWithNoTests` keeps the gate green while the scaffold has no tests yet;
 * remove it once the first real test lands.
 */
export default defineConfig({
  test: {
    passWithNoTests: true,
    include: [
      "apps/**/*.test.{ts,tsx}",
      "packages/**/*.test.{ts,tsx}",
      "tests/**/*.test.ts",
    ],
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.astro/**",
      "**/.turbo/**",
    ],
    environment: "node",
    restoreMocks: true,
  },
});
