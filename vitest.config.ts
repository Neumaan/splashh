import { defineConfig } from "vitest/config";

/**
 * One config at the root, not one per package: the workspace is the unit that
 * gets tested, and a per-package config is a place for behaviour to drift. A
 * second project arrives with the first real-Postgres suite (D138), and only
 * then. Coverage is reported, never thresholded in this spec.
 */
export default defineConfig({
  test: {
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
      "**/.stryker-tmp/**",
      "tests/guardrails/fixtures/**",
    ],
    environment: "node",
    restoreMocks: true,
    setupFiles: ["./tests/setup/fast-check.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      reportsDirectory: "coverage",
    },
  },
});
