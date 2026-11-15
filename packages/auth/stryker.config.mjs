import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

/**
 * Auth has one pure security rule so far: whether a host is a preview and may
 * use bearer tokens (D30). The score is expected to be 100; a survivor here is
 * a token-issuance hole, not a style issue.
 */
export default {
  testRunner: "vitest",
  plugins: [require.resolve("@stryker-mutator/vitest-runner")],
  mutate: ["lib/**/*.ts"],
  coverageAnalysis: "perTest",
  reporters: ["clear-text", "html", "json"],
  thresholds: { high: 100, low: 100, break: 100 },
  concurrency: 2,
  timeoutMS: 20_000,
};
