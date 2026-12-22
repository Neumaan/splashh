import { createAuth, createSecondaryStorage } from "@saas/auth";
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
import { sendSecurityNotice } from "./auth/hooks";
import { createDraftCache } from "./cache/drafts";
import {
  cacheKey,
  mediaCacheKey,
  purgeProfile,
  purgeUrls,
} from "./cache/purge";
import { sendPlainEmail } from "./email/resend-rest";
import { loadApiEnv } from "./env";
import { createInngest } from "./jobs/client";
import {
  createFunctions,
  EXPORT_EVENT_NAME,
  WEBHOOK_EVENT_NAME,
} from "./jobs/functions";
import { createJobPorts } from "./jobs/ports";
import { loggerOptions } from "./logger";
import { createMediaAssetReadinessResolver } from "./media/asset-readiness";
import { createMediaCleanup } from "./media/cleanup";
import { createPosthogTracker } from "./observability/posthog";
import { initSentry } from "./observability/sentry";
import { buildApp } from "./server";
import { installShutdown } from "./shutdown";
import { createR2ExportStorage } from "./storage/r2-exports";
import { draftBackupStorageFromEnv } from "./storage/r2-drafts";
import { mediaStorageFromEnv } from "./storage/r2-media";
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
const mediaStorage = mediaStorageFromEnv(env);
const mediaCleanup = createMediaCleanup(database, mediaStorage);
const secondaryStorage = createSecondaryStorage({
  get: (key) => redis.get<string>(key),
  getAndDelete: (key) => redis.getdel<string>(key),
  incr: async (key, ttl) => {
    const next = await redis.incr(key);
    if (next === 1) {
      await redis.expire(key, ttl);
    }
    return next;
  },
  set: (key, value, ttl) =>
    ttl === undefined
      ? redis.set(key, value).then(() => undefined)
      : redis.set(key, value, { ex: ttl }).then(() => undefined),
  del: (key) => redis.del(key).then(() => undefined),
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

const google =
  env.GOOGLE_CLIENT_ID !== undefined && env.GOOGLE_CLIENT_SECRET !== undefined
    ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
    : undefined;

const auth = createAuth({
  db: database,
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins,
  production,
  secondaryStorage,
  google,
  sendResetPassword: async ({ email, url }) => {
    await sendPlainEmail(
      {
        to: email,
        subject: `Reset your ${site.name} password`,
        text: `Use this single-use link to reset your password (valid for ${String(limits.auth.resetTokenTtlMinutes)} minutes): ${url}`,
      },
      env,
    );
  },
  onPasswordReset: (email) =>
    sendSecurityNotice(env, email, "password-changed"),
  onAccountCreated: (userId, method) => {
    analytics.trackAccountCreated(userId, method);
  },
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
  async purgeMediaAssets(
    assetIds: readonly string[],
    pageSlugs: readonly string[],
  ): Promise<void> {
    const files = [
      ...assetIds.map((assetId) => mediaCacheKey(assetId, commit)),
      ...pageSlugs.map((slug) => cacheKey(slug, commit)),
    ];
    await purgeUrls(files, env);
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
  mediaStorage,
  assetReadiness: createMediaAssetReadinessResolver(database),
  analytics,
  exportQueue,
  cachePurger,
});

const functions = createFunctions(
  inngest,
  createJobPorts(database, env, nowMs, production, app.log, {
    exportStorage,
    cleanup: mediaCleanup,
    mediaMaintenance: mediaCleanup,
  }),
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
