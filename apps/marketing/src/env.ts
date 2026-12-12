import { site } from "@saas/config/site";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

/** Worker bundle: only PUBLIC_ variables are visible, and all are validated. */
export type EnvSource = Record<string, string | undefined>;

const client = {
  // The static scaffold has no deployment env yet; canonical config URLs are
  // safe defaults and a malformed value still fails validation at boot.
  PUBLIC_SITE_URL: z.string().url().default(site.urls.marketing),
  PUBLIC_API_URL: z.string().url().default(site.urls.api),
  PUBLIC_SENTRY_DSN: z.string().optional(),
  PUBLIC_SENTRY_RELEASE: z.string().optional(),
} satisfies Record<string, z.ZodType>;

export const marketingEnvKeys = Object.keys(client).toSorted();

function issueKey(issue: {
  readonly path?: readonly unknown[] | undefined;
}): string {
  const segment = issue.path?.[0];
  return typeof segment === "string" || typeof segment === "number"
    ? String(segment)
    : "unknown";
}

export function createMarketingEnv(source: EnvSource) {
  return createEnv({
    client,
    clientPrefix: "PUBLIC_",
    isServer: false,
    runtimeEnv: source,
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      const names = issues.map(issueKey).toSorted().join(", ");
      throw new Error(`Invalid environment variables: ${names}`);
    },
  });
}

export function loadMarketingEnv(): ReturnType<typeof createMarketingEnv> {
  return createMarketingEnv(import.meta.env);
}
