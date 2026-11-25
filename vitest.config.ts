import { defineConfig } from "vitest/config";

import unitConfig from "./vitest.unit.config.ts";

/**
 * One root config with three projects (D138, spec §6.9):
 * - `unit` runs offline in `pnpm test` and `pnpm verify`;
 * - `database` requires the guarded `TEST_DATABASE_URL` and real Postgres 18;
 * - `integration` adds the real Inngest dev server and Redis shim.
 *
 * The projects are separate so a machine without Docker still has a green
 * offline gate, while the database suites fail loudly when selected without a
 * test database instead of silently skipping.
 */
const database = {
  include: [
    "packages/db/tests/**/*.db.test.ts",
    "apps/api/tests/**/*.db.test.ts",
  ],
  globalSetup: ["./tests/setup/db-global.ts"],
  fileParallelism: false,
  environment: "node",
  restoreMocks: true,
};

const integration = {
  include: [
    "apps/api/tests/jobs/**/*.integration.test.ts",
    "apps/api/tests/webhooks/**/*.integration.test.ts",
  ],
  globalSetup: ["./tests/setup/db-global.ts"],
  fileParallelism: false,
  environment: "node",
  restoreMocks: true,
};

export default defineConfig({
  test: {
    projects: [
      { ...unitConfig, test: { ...unitConfig.test, name: "unit" } },
      { test: { name: "database", ...database } },
      { test: { name: "integration", ...integration } },
    ],
  },
});
