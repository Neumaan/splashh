import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

/**
 * The only place the API reads its environment. Callers inject the source so a
 * test can supply a complete/partial/empty environment without touching the
 * real `process.env` (D81). Validation failure names keys only — never values.
 */
export type EnvSource = Record<string, string | undefined>;

const DEFAULT_PORT = 3000;
const PRODUCTION = "production";

const present = z.string().min(1);
const absent = z.string().optional();

const server = {
  NODE_ENV: z.enum(["development", "test", PRODUCTION]).default("development"),
  PORT: z.coerce.number().int().positive().default(DEFAULT_PORT),
  LOG_LEVEL: z
    .enum(["debug", "info", "warn", "error", "silent"])
    .default("info"),
  DATABASE_URL: present,
  DIRECT_URL: absent,
  TEST_DATABASE_URL: absent,
  CLERK_SECRET_KEY: present,
  CLERK_PUBLISHABLE_KEY: present,
  UPSTASH_REDIS_REST_URL: present,
  UPSTASH_REDIS_REST_TOKEN: present,
  RATE_LIMIT_SALT: present,
  SENSITIVE_DATA_KEY_ID: present,
  SENSITIVE_DATA_KEYS: present,
  DODO_PAYMENTS_API_KEY: absent,
  DODO_PAYMENTS_WEBHOOK_KEY: present,
  DODO_PRODUCT_ID_PRO_MONTHLY: absent,
  DODO_PRODUCT_ID_PRO_YEARLY: absent,
  RESEND_API_KEY: present,
  RESEND_WEBHOOK_SECRET: present,
  INNGEST_EVENT_KEY: present,
  INNGEST_SIGNING_KEY: present,
  INNGEST_DEV: absent,
  R2_ACCOUNT_ID: absent,
  R2_ACCESS_KEY_ID: absent,
  R2_SECRET_ACCESS_KEY: absent,
  R2_BUCKET: absent,
  R2_DRAFTS_BUCKET: absent,
  R2_MEDIA_BUCKET: absent,
  R2_ENDPOINT: absent,
  CLOUDFLARE_API_TOKEN: absent,
  CLOUDFLARE_ZONE_ID: absent,
  TURNSTILE_SITE_KEY: absent,
  TURNSTILE_SECRET_KEY: absent,
  SENTRY_DSN: absent,
  POSTHOG_API_KEY: absent,
  POSTHOG_HOST: absent,
  GIT_COMMIT_SHA: absent,
  RENDER_GIT_COMMIT: absent,
  RESEND_API_BASE_URL: absent,
  NEON_API_KEY: absent,
  NEON_PROJECT_ID: absent,
  NEON_API_BASE_URL: absent,
  CLOUDFLARE_API_BASE_URL: absent,
  CORS_DEV_ORIGINS: absent,
  OPS_ALERT_EMAIL: absent,
  WEB_RISK_API_KEY: absent,
  WEB_RISK_API_BASE_URL: absent,
  SAFETY_PRIMARY_QUALIFIED: z.enum(["true", "false"]).optional(),
  SAFETY_SUPPLEMENTAL_FEED_URL: absent,
  SAFETY_SUPPLEMENTAL_FEED_TOKEN: absent,
} satisfies Record<string, z.ZodType>;

/** A development origin in production would widen CORS to an arbitrary host. */
const CORS_DEV_ORIGINS = "CORS_DEV_ORIGINS";

/** Every variable the schema knows, for the .env.example parity test. */
export const apiEnvKeys = Object.keys(server).toSorted();

function issueKey(issue: {
  readonly path?: readonly unknown[] | undefined;
}): string {
  const segment = issue.path?.[0];
  return typeof segment === "string" || typeof segment === "number"
    ? String(segment)
    : "unknown";
}

function missingKeyNames(
  issues: readonly { readonly path?: readonly unknown[] | undefined }[],
): string {
  return issues.map(issueKey).toSorted().join(", ");
}

export function createApiEnv(source: EnvSource) {
  const production = source["NODE_ENV"] === PRODUCTION;
  if (production && (source[CORS_DEV_ORIGINS] ?? "").length > 0) {
    throw new Error(`Invalid environment variables: ${CORS_DEV_ORIGINS}`);
  }
  return createEnv({
    server: { ...server, SENTRY_DSN: production ? present : absent },
    runtimeEnv: source,
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        `Invalid environment variables: ${missingKeyNames(issues)}`,
      );
    },
  });
}

/** Called once at boot. A missing required key exits non-zero with its name. */
export function loadApiEnv(): ReturnType<typeof createApiEnv> {
  return createApiEnv(process.env);
}
