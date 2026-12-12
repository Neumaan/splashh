import { defineConfig } from "vitest/config";

/**
 * The offline project. It is the only project `pnpm test`, `pnpm verify` and
 * the mutation runner use, so no test here needs Docker, a network or a
 * provider account (D138). Database and integration projects live in
 * `vitest.config.ts` and are selected explicitly.
 */
export default defineConfig({
  test: {
    name: "unit",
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
      "**/*.db.test.ts",
      "**/*.integration.test.ts",
    ],
    environment: "node",
    // The guardrail harness uses synchronous child processes (spawnSync), which
    // block other test workers on Windows. Files run sequentially so a
    // Fastify inject test never hangs behind a spawned tsc/oxlint process.
    fileParallelism: false,
    testTimeout: 60_000,
    restoreMocks: true,
    setupFiles: ["./tests/setup/fast-check.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      reportsDirectory: "coverage",
    },
  },
});
