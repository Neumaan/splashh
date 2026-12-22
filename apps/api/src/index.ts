import { createAuth } from "@saas/auth";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import {
  closeDb,
  findWebhookEventStatus,
  getDb,
  insertWebhookEvent,
  pingDb,
} from "@saas/db";
import { createUpstashCheck } from "@saas/security";
import { Redis } from "@upstash/redis";
import { serve } from "inngest/fastify";

import pkg from "../package.json" with { type: "json" };
import { createDraftCache } from "./cache/drafts";
import { purgeProfile } from "./cache/purge";
import { loadApiEnv } from "./env";
import { createInngest } from "./jobs/client";
import {
  createFunctions,
  EXPORT_EVENT_NAME,
  WEBHOOK_EVENT_NAME,
} from "./jobs/functions";
import { createJobPorts } from "./jobs/ports";
import { loggerOptions } from "./logger";
import { createPosthogTracker } from "./observability/posthog";
import { initSentry } from "./observability/sentry";
import { buildApp } from "./server";
import { installShutdown } from "./shutdown";
import { createR2ExportStorage } from "./storage/r2-exports";
import { draftBackupStorageFromEnv } from "./storage/r2-drafts";
import type { WebhookQueue, WebhookStore } from "./webhooks/pipeline";
import type { WebhookProvider } from "./webhooks/registry";

/** Boot fails before a server or connection exists, naming keys only. */
const env = loadApiEnv();
initSentry(
  env.SENTRY_DSN,
  env.GIT_COMMIT_SHA ?? env.RENDER_GIT_COMMIT ?? "unknown",
  env.NODE_ENV,
);
const database = getDb({ connectionString: env.DATABASE_URL });
const redis = new Redis({
  url: env.UPSTASH_REDIS_REST_URL,
  token: env.UPSTASH_REDIS_REST_TOKEN,
});
const inngest = createInngest(env);
const nowMs = (): number => Date.now();

const store: WebhookStore = {
  async insert(input) {
    return insertWebhookEvent(database, input);
  },
  async find(provider, providerEventId) {
    return findWebhookEventStatus(database, provider, providerEventId);
  },
};

const queue: WebhookQueue = {
  async send(provider: WebhookProvider, providerEventId: string) {
    await inngest.send({
      id: `${provider}:${providerEventId}`,
      name: WEBHOOK_EVENT_NAME,
      data: { provider, providerEventId },
    });
  },
};

const production = env.NODE_ENV === "production";
const commit = env.GIT_COMMIT_SHA ?? env.RENDER_GIT_COMMIT ?? "unknown";
const corsDevOrigins =
  env.CORS_DEV_ORIGINS === undefined ? [] : env.CORS_DEV_ORIGINS.split(",");
const trustedOrigins = [
  site.urls.app,
  site.urls.marketing,
  ...(production ? [] : corsDevOrigins),
];

const analytics = createPosthogTracker(env);
const exportStorage = createR2ExportStorage(env);
const draftBackupStorage = draftBackupStorageFromEnv(env);
const draftCache = createDraftCache({
  set: (key, value, options) =>
    redis.set(key, value, { ex: options.ex }).then(() => undefined),
});
function buildEmailLimiter(
  limit: number,
  window: `${number} ${"s" | "m" | "h" | "d"}`,
  prefix: string,
) {
  return createUpstashCheck({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
    limit,
    window,
    prefix,
  });
}

const MINUTES_PER_HOUR = 1;
const ONE_MINUTE_WINDOW = `${MINUTES_PER_HOUR} m` as const;

function toUpstashWindow(
  window: "hour" | "15-minutes",
): `${number} ${"s" | "m" | "h" | "d"}` {
  return window === "hour"
    ? `${MINUTES_PER_HOUR} h`
    : `${limits.auth.signInWindowMinutes} m`;
}

const emailLimiters = {
  signUp: buildEmailLimiter(
    limits.rate.auth.signUp.email,
    toUpstashWindow(limits.rate.auth.signUp.window),
    "rl:auth:signup",
  ),
  signIn: buildEmailLimiter(
    limits.rate.auth.signIn.email,
    toUpstashWindow(limits.rate.auth.signIn.window),
    "rl:auth:signin",
  ),
  reset: buildEmailLimiter(
    limits.rate.auth.reset.email,
    toUpstashWindow(limits.rate.auth.reset.window),
    "rl:auth:reset",
  ),
};
const slugLimiter = buildEmailLimiter(
  limits.rate.slugCheck.perMinutePerUser,
  ONE_MINUTE_WINDOW,
  "rl:slug:check",
);

const auth = createAuth({
  secretKey: env.CLERK_SECRET_KEY,
  publishableKey: env.CLERK_PUBLISHABLE_KEY,
  authorizedParties: trustedOrigins,
});

const exportQueue = {
  async enqueue(exportId: string, userId: string): Promise<void> {
    await inngest.send({
      id: `export:${exportId}`,
      name: EXPORT_EVENT_NAME,
      data: { exportId, userId },
    });
  },
};

const cachePurger = {
  async purgeSlug(slug: string): Promise<void> {
    await purgeProfile(slug, commit, env);
  },
};

const app = buildApp({
  db: { ping: () => pingDb(database) },
  redis: { ping: () => redis.ping() },
  clock: {
    uptimeSeconds: () => Math.floor(process.uptime()),
    nowMs,
  },
  logger: loggerOptions(env.LOG_LEVEL),
  version: pkg.version,
  commit,
  corsDevOrigins,
  production,
  webhookStore: store,
  webhookQueue: queue,
  webhookSecrets: {
    dodo: env.DODO_PAYMENTS_WEBHOOK_KEY,
    resend: env.RESEND_WEBHOOK_SECRET,
  },
  dbClient: database,
  auth,
  authEnv: env,
  emailLimiters,
  slugLimiter,
  exportStorage,
  draftBackupStorage,
  draftCache,
  analytics,
  exportQueue,
  cachePurger,
});

const functions = createFunctions(
  inngest,
  createJobPorts(database, env, nowMs, production, app.log, { exportStorage }),
);

app.route({
  method: ["GET", "POST", "PUT"],
  url: routes.api.inngest(),
  handler: serve({ client: inngest, functions }),
});

installShutdown(app, async () => {
  await analytics.shutdown();
  await closeDb();
});

await app.listen({ port: env.PORT, host: "0.0.0.0" });

// One-shot Redis ping; a failure leaves readiness false but keeps /health up.
try {
  await redis.ping();
} catch {
  app.log.warn({ event: "redis.unavailable" });
}
