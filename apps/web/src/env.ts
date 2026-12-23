import { site } from "@saas/config/site";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

/** Browser bundle: only VITE_ variables are visible, and all are validated. */
export type EnvSource = Record<string, string | undefined>;

const client = {
  // The scaffold has no deployed SPA yet; the canonical API URL is a safe
  // development default, and a malformed value still fails validation at boot.
  VITE_API_URL: z.string().url().default(site.urls.api),
  VITE_SENTRY_DSN: z.string().optional(),
  VITE_SENTRY_RELEASE: z.string().optional(),
  VITE_TURNSTILE_SITE_KEY: z.string().optional(),
  VITE_CLERK_PUBLISHABLE_KEY: z.string().optional(),
} satisfies Record<string, z.ZodType>;

export const webEnvKeys = Object.keys(client).toSorted();

function issueKey(issue: {
  readonly path?: readonly unknown[] | undefined;
}): string {
  const segment = issue.path?.[0];
  return typeof segment === "string" || typeof segment === "number"
    ? String(segment)
    : "unknown";
}

export function createWebEnv(source: EnvSource) {
  return createEnv({
    client,
    clientPrefix: "VITE_",
    isServer: false,
    runtimeEnv: source,
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      const names = issues.map(issueKey).toSorted().join(", ");
      throw new Error(`Invalid environment variables: ${names}`);
    },
  });
}

export function loadWebEnv(): ReturnType<typeof createWebEnv> {
  return createWebEnv(import.meta.env);
}

/** Reads the Clerk publishable key without hiding unrelated env validation errors. */
export function resolveClerkPublishableKey(): string | undefined {
  const raw = (import.meta.env as EnvSource)["VITE_CLERK_PUBLISHABLE_KEY"];
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  return trimmed.length > 0 ? trimmed : undefined;
}
