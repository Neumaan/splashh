const BUILD_TIMEOUT_MS = 120_000;

/** Test-only build: fixtures never enter the production source route tree. */
export const utilityWebServer = {
  command:
    "pnpm --filter @saas/marketing exec astro build --root tests/fixtures/utility && node scripts/serve-static.mjs apps/marketing/tests/fixtures/utility/dist 4323",
  url: "http://localhost:4323/bare/",
  reuseExistingServer: process.env["CI"] === undefined,
  timeout: BUILD_TIMEOUT_MS,
};
