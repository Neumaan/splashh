import { createAuth } from "@saas/auth";
import { limits } from "@saas/config/limits";
import { normalizeDeployId } from "@saas/config/public-cache";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import {
  closeDb,
  findAbuseReportBySubmissionTokenHash,
  findPublishedPageBySlug,
  findPublishedRevisionForReport,
  findReportablePageBySlug,
  findShortLinkForRedirectByCode,
  findShortLinkForRedirectById,
  findWebhookEventStatus,
  getDb,
  insertWebhookEvent,
  pingDb,
  submitAbuseReport,
} from "@saas/db";
import { createUpstashCheck, throttledWarning } from "@saas/security";
import { Redis } from "@upstash/redis";
import { serve } from "inngest/fastify";
import pino from "pino";

import pkg from "../package.json" with { type: "json" };
import { createDraftCache } from "./cache/drafts";
import {
  cacheKey,
  mediaCacheKey,
  purgeProfile,
  purgeUrls,
  type PurgeResult,
} from "./cache/purge";
import { loadApiEnv } from "./env";
import { createInngest } from "./jobs/client";
import { createRedisLinkPreviewStore } from "./links/store";
import {
  createFunctions,
  EXPORT_EVENT_NAME,
  PUBLICATION_ADVANCE_EVENT_NAME,
  PUBLICATION_ASYNC_EVENT_NAME,
  WEBHOOK_EVENT_NAME,
} from "./jobs/functions";
import { sendOpsAlert } from "./jobs/ops-alert";
import { createJobPorts } from "./jobs/ports";
import { loggerOptions } from "./logger";
import { createMediaAssetReadinessResolver } from "./media/asset-readiness";
import { createMediaCleanup } from "./media/cleanup";
import { createPosthogTracker } from "./observability/posthog";
import { captureUnexpected, initSentry } from "./observability/sentry";
import {
  advanceOwnedPublication,
  type PublicationServiceDeps,
} from "./publish/service";
import {
  SupplementalBlocklistProvider,
  WebRiskUpdateProvider,
} from "./safety/providers";
import { LinkSafetyService } from "./safety/service";
import { createReportLimiter } from "./public/report-rate-limit";
import { createQrService } from "./qr/service";
import { buildApp } from "./server";
import { installShutdown } from "./shutdown";
import { createClickBuffer } from "./short-links/click-buffer";
import { createShortLinkLookupCache } from "./short-links/lookup-cache";
import { createRedirectLimiter } from "./short-links/rate-limit";
import { createShortLinkProvisioner } from "./short-links/provisioner";
import { createUpstashClickStore } from "./short-links/upstash-click-store";
import { createR2ExportStorage } from "./storage/r2-exports";
import { draftBackupStorageFromEnv } from "./storage/r2-drafts";
import { mediaStorageFromEnv } from "./storage/r2-media";
import type { WebhookQueue, WebhookStore } from "./webhooks/pipeline";
import type { WebhookProvider } from "./webhooks/registry";

/** Boot fails before a server or connection exists, naming keys only. */
const env = loadApiEnv();
const releaseCommit = env.GIT_COMMIT_SHA ?? env.RENDER_GIT_COMMIT ?? "unknown";
const commit = normalizeDeployId(releaseCommit);
initSentry(env.SENTRY_DSN, releaseCommit, env.NODE_ENV);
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

const MILLISECONDS_PER_SECOND = 1000;
const RATE_LIMIT_WARN_WINDOW_MS =
  limits.rate.warnWindowSeconds * MILLISECONDS_PER_SECOND;
const production = env.NODE_ENV === "production";
const corsDevOrigins =
  env.CORS_DEV_ORIGINS === undefined
    ? []
    : env.CORS_DEV_ORIGINS.split(",")
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0);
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
const linkPreviewStore = createRedisLinkPreviewStore(redis, {
  manualPerMinutePerDestination:
    limits.linkPreview.manualPerMinutePerDestination,
  manualPerHourPerCreator: limits.linkPreview.manualPerHourPerCreator,
  automaticPerHourPerCreator: limits.linkPreview.automaticPerHourPerCreator,
});
const mediaCleanup = createMediaCleanup(database, mediaStorage);
const qr = createQrService({ nowMs });

const upstashClickStore = createUpstashClickStore({
  multi: () => {
    const tx = redis.multi();
    return {
      hincrby: (key, field, increment) => tx.hincrby(key, field, increment),
      hgetall: (key) => tx.hgetall(key),
      del: (key) => tx.del(key),
      exec: () => tx.exec(),
    };
  },
});

const log = pino(loggerOptions(env.LOG_LEVEL));
const clickBuffer = createClickBuffer({
  store: upstashClickStore,
  nowMs,
  logger: { warn: (value) => log.warn(value) },
});
const shortLinkLookupCache = createShortLinkLookupCache({
  get: (key) => redis.get(key),
  set: (key, value, options) => redis.set(key, value, { ex: options.ex }),
});
// D85/D114: `/l/:code` uses an in-memory limiter and spends no Upstash command
// per click. Keys are HMACed under the shared RATE_LIMIT_SALT and never leave
// this instance's memory.
const shortLinkRedirectLimit = createRedirectLimiter({
  limitPerMinute: limits.rate.redirect.perMinutePerIp,
  nowMs,
  salt: env.RATE_LIMIT_SALT,
  telemetry: {
    captureException: (error) =>
      captureUnexpected(error, "rate-limit", routes.public.shortLink(":code")),
    warnThrottled: throttledWarning(RATE_LIMIT_WARN_WINDOW_MS, nowMs),
  },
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
const ONE_HOUR_WINDOW = "1 h" as const;

const slugLimiter = buildEmailLimiter(
  limits.rate.slugCheck.perMinutePerUser,
  ONE_MINUTE_WINDOW,
  "rl:slug:check",
);
const freshnessRequestLimiter = buildEmailLimiter(
  limits.rate.auth.reset.email,
  ONE_HOUR_WINDOW,
  "rl:auth:freshness:req",
);
const freshnessVerifyLimiter = buildEmailLimiter(
  limits.rate.auth.reset.ip,
  ONE_HOUR_WINDOW,
  "rl:auth:freshness:ver",
);
const reportLimiter = createReportLimiter({
  check: buildEmailLimiter(
    limits.abuseReports.rate.perIp,
    ONE_HOUR_WINDOW,
    "rl:reports",
  ),
  salt: env.RATE_LIMIT_SALT,
  telemetry: {
    captureException: (error) =>
      captureUnexpected(error, "rate-limit", routes.api.publicReports()),
    warnThrottled: throttledWarning(RATE_LIMIT_WARN_WINDOW_MS, nowMs),
  },
});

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

const publicationQueue = {
  async enqueue(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
    readonly kind: "share_image" | "sitemap";
  }): Promise<void> {
    await inngest.send({
      id: `publication:${input.publicationId}:${input.kind}`,
      name: PUBLICATION_ASYNC_EVENT_NAME,
      data: { ...input },
    });
  },
};

/** Delayed Inngest events: ids only in data, due time in `ts` (D13/D119). */
const publicationScheduler = {
  async schedule(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly dueAt: Date;
  }): Promise<void> {
    await inngest.send({
      id: `publication:advance:${input.pageId}:${String(input.dueAt.getTime())}`,
      name: PUBLICATION_ADVANCE_EVENT_NAME,
      data: { userId: input.userId, pageId: input.pageId },
      ts: input.dueAt.getTime(),
    });
  },
};

const publicationAlert = {
  alert: (input: {
    readonly subject: string;
    readonly text: string;
    readonly runId: string;
  }) => sendOpsAlert(input, env),
};

const cachePurger = {
  async purgeSlug(slug: string): Promise<PurgeResult> {
    return purgeProfile(slug, commit, env);
  },
  async purgeMediaAssets(
    assetIds: readonly string[],
    pageSlugs: readonly string[],
  ): Promise<PurgeResult> {
    const files = [
      ...assetIds.map((assetId) => mediaCacheKey(assetId, commit)),
      ...pageSlugs.map((slug) => cacheKey(slug, commit)),
    ];
    return purgeUrls(files, env);
  },
};

const assetReadiness = createMediaAssetReadinessResolver(database);
const shortLinks = createShortLinkProvisioner(database);
const safetyLogger = {
  info: (value: unknown) => {
    log.info(value);
  },
  warn: (value: unknown) => {
    log.warn(value);
  },
};
const primarySafetyProvider = new WebRiskUpdateProvider({
  db: database,
  apiKey: env.WEB_RISK_API_KEY,
  qualified: env.SAFETY_PRIMARY_QUALIFIED === "true",
  baseUrl: env.WEB_RISK_API_BASE_URL,
});
const supplementalSafetyProvider = new SupplementalBlocklistProvider({
  db: database,
  feedUrl: env.SAFETY_SUPPLEMENTAL_FEED_URL,
  feedToken: env.SAFETY_SUPPLEMENTAL_FEED_TOKEN,
  sendAlert: (input) => sendOpsAlert(input, env, safetyLogger),
});
const linkSafety = new LinkSafetyService({
  db: database,
  primary: primarySafetyProvider,
  supplemental: supplementalSafetyProvider,
  analytics,
  emailEnv: env,
  logger: safetyLogger,
});
const publicationService: PublicationServiceDeps = {
  db: database,
  analytics,
  cachePurger,
  assetReadiness,
  destinationSafety: linkSafety,
  shortLinks,
  publicationQueue,
  publicationScheduler,
  alert: publicationAlert,
  logger: safetyLogger,
};

const app = buildApp({
  db: { ping: () => pingDb(database) },
  redis: { ping: () => redis.ping() },
  clock: {
    uptimeSeconds: () => Math.floor(process.uptime()),
    nowMs,
  },
  loggerInstance: log,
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
  slugLimiter,
  freshnessRequestLimiter,
  freshnessVerifyLimiter,
  exportStorage,
  draftBackupStorage,
  draftCache,
  mediaStorage,
  linkPreviewStore,
  assetReadiness,
  destinationSafety: linkSafety,
  linkSafety,
  analytics,
  exportQueue,
  cachePurger,
  publicationQueue,
  publicationScheduler,
  publicationAlert,
  shortLinks,
  qr,
  shortLinkRoutes: {
    resolver: {
      findById: (id, code) => findShortLinkForRedirectById(database, id, code),
      findByCode: (code) => findShortLinkForRedirectByCode(database, code),
      cache: shortLinkLookupCache,
      clicks: {
        record: (input) =>
          clickBuffer.record(input.linkId, input.source, input.atMs),
      },
      logger: { warn: (value) => log.warn(value) },
    },
    limit: shortLinkRedirectLimit,
    nowMs,
  },
  publicPages: {
    findPublishedPageBySlug: (slug) => findPublishedPageBySlug(database, slug),
  },
  publicReports: {
    port: {
      findAckByTokenHash: (tokenHash) =>
        findAbuseReportBySubmissionTokenHash(database, tokenHash),
      findReportablePage: (slug) => findReportablePageBySlug(database, slug),
      findPublishedRevisionForPage: (pageId, revisionId) =>
        findPublishedRevisionForReport(database, pageId, revisionId),
      submit: (input) => submitAbuseReport(database, input),
    },
    limit: reportLimiter,
    nowMs,
    timingSecret: env.RATE_LIMIT_SALT,
    ...(env.TURNSTILE_SECRET_KEY === undefined
      ? {}
      : { turnstileSecret: env.TURNSTILE_SECRET_KEY }),
  },
});
clickBuffer.start();

const functions = createFunctions(
  inngest,
  createJobPorts(database, env, nowMs, production, log, {
    exportStorage,
    cleanup: {
      purgeCreatorMedia: (userId) => mediaCleanup.purgeCreatorMedia(userId),
      deleteAuthUser: (clerkUserId) => auth.deleteUser(clerkUserId),
    },
    mediaMaintenance: mediaCleanup,
    advancePublication: (input) =>
      advanceOwnedPublication(publicationService, input),
    clickStore: upstashClickStore,
    linkSafety,
  }),
);

app.route({
  method: ["GET", "POST", "PUT"],
  url: routes.api.inngest(),
  handler: serve({ client: inngest, functions }),
});

installShutdown(app, async () => {
  clickBuffer.stop();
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
