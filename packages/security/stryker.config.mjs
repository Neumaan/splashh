import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

/**
 * Mutation testing audits the tests, so it runs as its own target rather than
 * inside `pnpm verify`. The gate is 90%, below the triaged baseline: a
 * surviving mutant is a test gap or dead code, and the six that remain are
 * equivalent defensive branches.
 *
 * `plugins` is explicit because pnpm's isolated layout keeps sibling
 * `@stryker-mutator/*` packages out of `core`'s node_modules, where Stryker's
 * default `@stryker-mutator/*` glob looks.
 *
 * `ignoreStatic` stays false: the blocked CIDR table is built at module load,
 * and those static mutants are exactly the security-critical ones.
 */
export default {
  testRunner: "vitest",
  plugins: [require.resolve("@stryker-mutator/vitest-runner")],
  mutate: ["lib/**/*.ts"],
  coverageAnalysis: "perTest",
  ignoreStatic: false,
  reporters: ["clear-text", "html", "json"],
  thresholds: { high: 95, low: 90, break: 90 },
  concurrency: 2,
  timeoutMS: 20_000,
};
