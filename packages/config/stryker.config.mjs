import { strykerConfig } from "../../tools/stryker/base.mjs";

/**
 * Run from the repo root: these tests read apps/ from disk and import
 * tests/support, so the sandbox needs the whole workspace.
 */
export default strykerConfig({
  mutate: [
    "packages/config/*.ts",
    "packages/config/lib/**/*.ts",
    "!packages/config/index.ts",
    "!**/*.test.ts",
  ],
  high: 95,
  low: 90,
  break: 90,
});
