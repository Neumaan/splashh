import { Redis } from "@upstash/redis";
import { sql } from "drizzle-orm";
import { serve } from "inngest/fastify";
import { routes } from "@saas/config/routes";

import pkg from "../package.json" with { type: "json" };
import {
  closeDb,
  findWebhookEventStatus,
  getDb,
  insertWebhookEvent,
} from "@saas/db";
import { loadApiEnv } from "./env";
import { createInngest } from "./jobs/client";
import { createFunctions, WEBHOOK_EVENT_NAME } from "./jobs/functions";
import { createJobPorts } from "./jobs/ports";
import { loggerOptions } from "./logger";
import { initSentry } from "./observability/sentry";
import { buildApp } from "./server";
import { installShutdown } from "./shutdown";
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

const app = buildApp({
  db: { execute: (query: string) => database.execute(sql.raw(query)) },
  redis: { ping: () => redis.ping() },
  clock: {
    uptimeSeconds: () => Math.floor(process.uptime()),
    nowMs,
  },
  logger: loggerOptions(env.LOG_LEVEL),
  version: pkg.version,
  commit: env.GIT_COMMIT_SHA ?? env.RENDER_GIT_COMMIT ?? "unknown",
  corsDevOrigins:
    env.CORS_DEV_ORIGINS === undefined ? [] : env.CORS_DEV_ORIGINS.split(","),
  production: env.NODE_ENV === "production",
  webhookStore: store,
  webhookQueue: queue,
  webhookSecrets: {
    dodo: env.DODO_PAYMENTS_WEBHOOK_KEY,
    resend: env.RESEND_WEBHOOK_SECRET,
  },
});

const functions = createFunctions(
  inngest,
  createJobPorts(database, env, nowMs, env.NODE_ENV === "production", app.log),
);

app.route({
  method: ["GET", "POST", "PUT"],
  url: routes.api.inngest(),
  handler: serve({ client: inngest, functions }),
});

installShutdown(app, closeDb);

await app.listen({ port: env.PORT, host: "0.0.0.0" });

// One-shot Redis ping; a failure leaves readiness false but keeps /health up.
try {
  await redis.ping();
} catch {
  app.log.warn({ event: "redis.unavailable" });
}
