import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
/** Mutation runs without the root setup file, which Stryker cannot copy. */
const UNIT_CONFIG = fileURLToPath(
  new URL("../../vitest.stryker.config.ts", import.meta.url),
);

/**
 * One place for the Stryker wiring every gated package shares. A package config
 * supplies only its mutation scope and its thresholds, so the five small config
 * files stay distinct (and below jscpd's duplication threshold).
 */
export function strykerConfig({ mutate, high, low, break: breakScore }) {
  return {
    testRunner: "vitest",
    vitest: { configFile: UNIT_CONFIG },
    // pnpm's isolated layout hides sibling @stryker-mutator packages from
    // core's default glob; resolve the runner explicitly.
    plugins: [require.resolve("@stryker-mutator/vitest-runner")],
    mutate,
    coverageAnalysis: "perTest",
    // The blocked CIDR table is built at module load; static mutants there are
    // security-critical, so keep them in scope.
    ignoreStatic: false,
    reporters: ["clear-text", "html", "json"],
    thresholds: { high, low, break: breakScore },
    concurrency: 2,
    timeoutMS: 20_000,
  };
}
