import { defineConfig } from "vitest/config";

/**
 * Stryker copies only the package under test into its sandbox, so the root
 * `tests/setup/fast-check.ts` file is not available there. Mutation runs use
 * this dependency-free config; the offline gate keeps its normal setup file.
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
      "**/.stryker-tmp/**",
      "tests/guardrails/fixtures/**",
      "**/*.db.test.ts",
      "**/*.integration.test.ts",
    ],
    environment: "node",
    restoreMocks: true,
    testTimeout: 60_000,
  },
});
