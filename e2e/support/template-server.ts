import { devices } from "@playwright/test";

const BUILD_TIMEOUT_MS = 480_000;

const TEMPLATE_ENGINES = ["chromium", "firefox", "webkit"] as const;

type TemplateEngine = (typeof TEMPLATE_ENGINES)[number];

const TEMPLATE_DEVICES: Record<
  TemplateEngine,
  (typeof devices)[keyof typeof devices]
> = {
  chromium: devices["Desktop Chrome"],
  firefox: devices["Desktop Firefox"],
  webkit: devices["Desktop Safari"],
};

/** Chromium/Firefox/WebKit projects for one focused template fixture suite. */
export function createTemplateProjects(prefix: string, testMatch: string) {
  return TEMPLATE_ENGINES.map((engine) => ({
    name: `${prefix}-${engine}`,
    testMatch,
    use: { ...TEMPLATE_DEVICES[engine] },
  }));
}

/** Test-only fixture server: rebuilds this checkout and never enters `src/pages`. */
export function createTemplateWebServer(options: {
  fixture: string;
  port: number;
  readyPath: string;
}) {
  const { fixture, port, readyPath } = options;
  return {
    command: `pnpm --filter @saas/marketing exec astro build --root tests/fixtures/${fixture} && node scripts/serve-static.mjs apps/marketing/tests/fixtures/${fixture}/dist ${String(port)}`,
    url: `http://localhost:${String(port)}${readyPath}`,
    reuseExistingServer: false,
    timeout: BUILD_TIMEOUT_MS,
  };
}
