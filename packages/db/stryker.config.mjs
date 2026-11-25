import { strykerConfig } from "../../tools/stryker/base.mjs";

/**
 * The offline gate mutates logic, not declarative DDL. Table/enum/check
 * definitions under `lib/schema/` are exercised by the real-Postgres Vitest
 * project (`pnpm test:db`), which Stryker's offline runner cannot start (D138).
 */
export default strykerConfig({
  mutate: [
    "lib/retry.ts",
    "lib/pool.ts",
    "lib/owned-by.ts",
    "lib/seed-guard.ts",
  ],
  high: 100,
  low: 100,
  break: 100,
});
