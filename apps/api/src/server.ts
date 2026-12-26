import { isIP } from "node:net";

import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import type { AuthInstance } from "@saas/auth";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import type { PlatformDb } from "@saas/db";
import { AppError, type ErrorCode } from "@saas/errors";
import {
  isPublicAddress,
  newRequestId,
  verifyDodoSignature,
  verifyResendSignature,
  type LimiterCheck,
  type TurnstileFetcher,
} from "@saas/security";
import { ORPCError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fastify";
import Fastify, {
  type FastifyBaseLogger,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from "fastify";
import fp from "fastify-plugin";
import rawBody from "fastify-raw-body";
import type { LoggerOptions } from "pino";
import { z } from "zod";

import type { AuthHookEnv } from "./auth/hooks";
import { toErrorEnvelope } from "./errors";
import { loggerOptions } from "./logger";
import type { AnalyticsTracker } from "./observability/posthog";
import { captureUnexpected } from "./observability/sentry";
import {
  checkReadiness,
  type ReadinessDbPort,
  type ReadinessRedisPort,
  type ReadinessResult,
} from "./readiness";
import { configurePublicRoutes, type PublicPagesPort } from "./public/routes";
import type { PublicReportsRouteDeps } from "./public/reports";
import { type RpcDeps } from "./rpc/context";
import { createRpcRouter } from "./rpc/router";
import {
  registerShortLinkRoute,
  type ShortLinkRouteDeps,
} from "./short-links/route";
import type { DraftBackupStorage } from "./storage/r2-drafts";
import type { ExportStorage } from "./storage/r2-exports";
import type { MediaStorage } from "./storage/r2-media";
import {
  receiveWebhook,
  type WebhookQueue,
  type WebhookStore,
} from "./webhooks/pipeline";
import type { WebhookProvider } from "./webhooks/registry";
import { WEBHOOK_PROVIDERS } from "./webhooks/registry";

/** fastify-raw-body types the field as string | Buffer; the verifier takes bytes. */
function bytesOf(raw: string | Buffer | undefined): Buffer | undefined {
  if (raw === undefined) {
    return undefined;
  }
  return typeof raw === "string" ? Buffer.from(raw, "utf8") : raw;
}

const BAD_REQUEST = 400;
const UNAUTHORIZED = 401;
const INTERNAL = 500;
const RPC_PREFIX = routes.api.rpc();
const AUTH_PREFIX = routes.api.auth();
const WEBHOOK_BODY_LIMIT_BYTES = limits.webhooks.bodyLimitBytes;

declare module "fastify" {
  interface FastifyInstance {
    /** Readiness on the same injected ports the real process uses (D154). */
    readiness(): Promise<ReadinessResult>;
  }
}

const webhookEvent = z
  .object({ type: z.string(), id: z.string().optional() })
  .passthrough();

const TRUSTED_PROXY_HOP_INDEX = 0;

/**
 * D85: Render's load balancer is the single trusted proxy hop. Fastify 5.12
 * fails closed for numeric trust, so the same one-hop rule is expressed as a
 * typed callback that only trusts a non-public peer address and never trusts a
 * forwarded hop beyond the first. A direct public socket cannot spoof
 * `X-Forwarded-For`; malformed peer addresses fail closed.
 */
function isTrustedProxyHop(address: string, hop: number): boolean {
  return (
    hop === TRUSTED_PROXY_HOP_INDEX &&
    isIP(address) !== 0 &&
    !isPublicAddress(address)
  );
}

interface Clock {
  uptimeSeconds(): number;
  nowMs(): number;
}

export interface AppDeps {
  db: ReadinessDbPort;
  redis: ReadinessRedisPort;
  clock: Clock;
  logger?: LoggerOptions;
  loggerInstance?: FastifyBaseLogger | undefined;
  version: string;
  commit: string;
  corsDevOrigins?: readonly string[];
  production?: boolean;
  webhookStore?: WebhookStore;
  webhookQueue?: WebhookQueue;
  webhookSecrets?: { dodo: string; resend: string };
  dbClient?: PlatformDb | undefined;
  auth?: AuthInstance | undefined;
  authEnv?: AuthHookEnv | undefined;
  turnstileFetcher?: TurnstileFetcher | undefined;
  slugLimiter?: LimiterCheck | undefined;
  freshnessRequestLimiter?: LimiterCheck | undefined;
  freshnessVerifyLimiter?: LimiterCheck | undefined;
  exportStorage?: ExportStorage | undefined;
  draftBackupStorage?: DraftBackupStorage | undefined;
  draftCache?: RpcDeps["draftCache"] | undefined;
  assetReadiness?: RpcDeps["assetReadiness"] | undefined;
  mediaStorage?: MediaStorage | undefined;
  linkPreviewStore?: RpcDeps["linkPreviewStore"] | undefined;
  linkPreviewGuard?: RpcDeps["linkPreviewGuard"] | undefined;
  analytics?: AnalyticsTracker | undefined;
  exportQueue?: RpcDeps["exportQueue"] | undefined;
  cachePurger?: RpcDeps["cachePurger"] | undefined;
  cancelBilling?: RpcDeps["cancelBilling"] | undefined;
  publicationEntitlement?: RpcDeps["publicationEntitlement"] | undefined;
  destinationSafety?: RpcDeps["destinationSafety"] | undefined;
  linkSafety?: RpcDeps["linkSafety"] | undefined;
  shortLinks?: RpcDeps["shortLinks"] | undefined;
  qr?: RpcDeps["qr"] | undefined;
  publicationQueue?: RpcDeps["publicationQueue"] | undefined;
  publicationScheduler?: RpcDeps["publicationScheduler"] | undefined;
  publicationAlert?: RpcDeps["publicationAlert"] | undefined;
  /** T07.03 public redirect ports; absent in health-only test apps. */
  shortLinkRoutes?: ShortLinkRouteDeps | undefined;
  /** T07.01 public profile read port; absent in health-only test apps. */
  publicPages?: PublicPagesPort | undefined;
  /** T07.06 public report intake ports; absent when intake is deferred. */
  publicReports?: PublicReportsRouteDeps | undefined;
}

function errorCodeOf(error: unknown): string | undefined {
  if (error !== null && typeof error === "object" && "code" in error) {
    const code = error.code;
    if (typeof code === "string") {
      return code;
    }
  }
  return undefined;
}

function statusCodeOf(error: unknown): number | undefined {
  if (error !== null && typeof error === "object" && "statusCode" in error) {
    const status = error.statusCode;
    if (typeof status === "number") {
      return status;
    }
  }
  return undefined;
}

function signatureHeaders(request: FastifyRequest): Record<string, string> {
  return Object.fromEntries(
    Object.entries(request.headers).map(([name, value]) => [
      name,
      Array.isArray(value) ? value.join(",") : (value ?? ""),
    ]),
  );
}

/** One envelope for every plain-route failure, including the webhook paths. */
function sendError(
  reply: FastifyReply,
  request: FastifyRequest,
  code: ErrorCode,
  message?: string,
): FastifyReply {
  const { status, body } = toErrorEnvelope(
    new AppError(code, message),
    request.id,
  );
  return reply.code(status).send(body);
}

function validSignature(
  provider: WebhookProvider,
  bytes: Buffer,
  request: FastifyRequest,
  secret: string,
  nowMs: number,
): boolean {
  if (provider === "resend") {
    const {
      "svix-id": id,
      "svix-timestamp": timestamp,
      "svix-signature": signature,
    } = request.headers;
    if (
      typeof id !== "string" ||
      typeof timestamp !== "string" ||
      typeof signature !== "string"
    ) {
      return false;
    }
    return verifyResendSignature({
      id,
      timestamp,
      signature,
      rawBody: bytes,
      secret,
      nowMs,
      windowSeconds: limits.webhooks.replayWindowSeconds,
    });
  }
  return verifyDodoSignature({
    rawBody: bytes,
    headers: signatureHeaders(request),
    secret,
  });
}

function configureLogging(app: FastifyInstance, deps: AppDeps): void {
  const started = new WeakMap<FastifyRequest, number>();
  app.addHook("onRequest", (request, _reply, done) => {
    started.set(request, deps.clock.nowMs());
    done();
  });
  // Four arguments make this a callback hook; a three-argument sync function
  // would be read as async-style and Fastify would wait forever for `done`.
  app.addHook("onSend", (request, reply, payload, done) => {
    reply.header("x-request-id", request.id);
    done(null, payload);
  });
  app.addHook("onResponse", (request, reply, done) => {
    const begin = started.get(request);
    const durationMs = begin === undefined ? 0 : deps.clock.nowMs() - begin;
    request.log.info({
      event: "request",
      requestId: request.id,
      method: request.method,
      route: request.routeOptions.url,
      status: reply.statusCode,
      durationMs,
    });
    done();
  });
}

function matchesPrefix(url: string, prefix: string): boolean {
  return (
    url === prefix ||
    url.startsWith(`${prefix}/`) ||
    url.startsWith(`${prefix}?`)
  );
}

function configureSecurity(app: FastifyInstance, deps: AppDeps): void {
  const origins = [
    site.urls.app,
    site.urls.marketing,
    ...(deps.production === true ? [] : (deps.corsDevOrigins ?? [])),
  ];
  app.register(helmet, {
    hsts:
      deps.production === true
        ? { maxAge: limits.security.hstsMaxAgeSeconds, includeSubDomains: true }
        : false,
    contentSecurityPolicy: false,
  });
  app.register(cors, {
    origin: origins,
    credentials: true,
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: [
      "authorization",
      "content-type",
      "x-request-id",
      "cf-turnstile-response",
    ],
    maxAge: limits.security.preflightMaxAgeSeconds,
  });

  // Unsafe cookie-bearing routes need an allowlisted Origin (D133, D185).
  // Webhooks and Inngest are exempt: they authenticate by signature.
  app.addHook("onRequest", async (request, reply) => {
    const protectedPath =
      matchesPrefix(request.url, RPC_PREFIX) ||
      matchesPrefix(request.url, AUTH_PREFIX);
    if (
      request.method === "GET" ||
      request.method === "HEAD" ||
      request.method === "OPTIONS" ||
      !protectedPath
    ) {
      return;
    }
    const origin = request.headers.origin;
    if (typeof origin !== "string" || !origins.includes(origin)) {
      const { status, body } = toErrorEnvelope(
        new AppError("FORBIDDEN", "Origin required"),
        request.id,
      );
      await reply.code(status).send(body);
    }
  });
}

async function rpcErrorInterceptor<T>(
  next: () => Promise<T>,
  requestId: string | undefined,
): Promise<T> {
  try {
    return await next();
  } catch (error) {
    if (error instanceof ORPCError) {
      throw error;
    }
    const { status, body } = toErrorEnvelope(error, requestId ?? "");
    throw new ORPCError(body.error.code, {
      status,
      message: body.error.message,
      data: body,
    });
  }
}

function rpcRouterDeps(app: FastifyInstance, deps: AppDeps): RpcDeps {
  return {
    version: deps.version,
    commit: deps.commit,
    db: deps.dbClient,
    auth: deps.auth,
    env: deps.authEnv,
    nowMs: () => deps.clock.nowMs(),
    exportStorage: deps.exportStorage,
    draftBackupStorage: deps.draftBackupStorage,
    draftCache: deps.draftCache,
    assetReadiness: deps.assetReadiness,
    mediaStorage: deps.mediaStorage,
    linkPreviewStore: deps.linkPreviewStore,
    linkPreviewGuard: deps.linkPreviewGuard,
    analytics: deps.analytics,
    exportQueue: deps.exportQueue,
    cachePurger: deps.cachePurger,
    cancelBilling: deps.cancelBilling,
    publicationEntitlement: deps.publicationEntitlement,
    destinationSafety: deps.destinationSafety,
    linkSafety: deps.linkSafety,
    shortLinks: deps.shortLinks,
    qr: deps.qr,
    publicationQueue: deps.publicationQueue,
    publicationScheduler: deps.publicationScheduler,
    publicationAlert: deps.publicationAlert,
    slugLimiter: deps.slugLimiter,
    freshnessRequestLimiter: deps.freshnessRequestLimiter,
    freshnessVerifyLimiter: deps.freshnessVerifyLimiter,
    logger: {
      info: (v) => app.log.info(v),
      warn: (v) => app.log.warn(v),
    },
  };
}

function configureRpc(app: FastifyInstance, deps: AppDeps): void {
  app.get(routes.api.health(), (_request, reply) => {
    reply.header("cache-control", "no-store");
    return { status: "ok", uptime: deps.clock.uptimeSeconds() };
  });

  const router = createRpcRouter(rpcRouterDeps(app, deps));
  const handler = new RPCHandler(router, {
    interceptors: [
      (options) =>
        rpcErrorInterceptor(() => options.next(), options.context.requestId),
    ],
  });
  app.post(`${RPC_PREFIX}/*`, async (request, reply) => {
    reply.header("cache-control", "no-store");
    const host = request.headers.host ?? new URL(site.urls.api).host;
    const result = await handler.handle(request, reply, {
      prefix: RPC_PREFIX,
      context: {
        headers: request.headers,
        url: `${request.protocol}://${host}${request.url}`,
        method: request.method,
        requestId: request.id,
        onResponseHeaders: (headers) => {
          const cookies = headers.getSetCookie();
          if (cookies.length > 0) {
            reply.header("set-cookie", cookies);
          }
        },
      },
    });
    if (!result.matched) {
      sendError(reply, request, "NOT_FOUND");
    }
  });
}

function configureWebhooks(app: FastifyInstance, deps: AppDeps): void {
  const store = deps.webhookStore;
  const queue = deps.webhookQueue;
  const secrets = deps.webhookSecrets;
  if (store === undefined || queue === undefined || secrets === undefined) {
    return;
  }

  app.register(fp(rawBody), {
    field: "rawBody",
    encoding: false,
    global: false,
  });
  app.after(() => {
    for (const provider of WEBHOOK_PROVIDERS) {
      app.post(
        provider === "dodo"
          ? routes.api.dodoWebhook()
          : routes.api.resendWebhook(),
        { config: { rawBody: true }, bodyLimit: WEBHOOK_BODY_LIMIT_BYTES },
        async (request, reply) => {
          const bytes = bytesOf(request.rawBody);
          if (bytes === undefined) {
            sendError(reply, request, "VALIDATION_FAILED", "missing raw body");
            return;
          }
          const secret = secrets[provider];
          if (
            !validSignature(
              provider,
              bytes,
              request,
              secret,
              deps.clock.nowMs(),
            )
          ) {
            request.log.warn({
              event: "webhook.rejected",
              provider,
              requestId: request.id,
            });
            sendError(reply, request, "UNAUTHENTICATED", "invalid signature");
            return;
          }
          await receive(bytes, provider, request, reply, store, queue);
        },
      );
    }
  });
}

function configureShortLinks(app: FastifyInstance, deps: AppDeps): void {
  if (deps.shortLinkRoutes !== undefined) {
    registerShortLinkRoute(app, deps.shortLinkRoutes);
  }
}

async function receive(
  bytes: Buffer,
  provider: WebhookProvider,
  request: FastifyRequest,
  reply: FastifyReply,
  store: WebhookStore,
  queue: WebhookQueue,
): Promise<void> {
  let decoded: unknown;
  try {
    decoded = JSON.parse(bytes.toString("utf8"));
  } catch {
    sendError(reply, request, "VALIDATION_FAILED", "invalid payload");
    return;
  }
  const parsed = webhookEvent.safeParse(decoded);
  if (!parsed.success) {
    sendError(reply, request, "VALIDATION_FAILED", "invalid payload");
    return;
  }
  // Resend's Svix id and Dodo's standard-webhooks id are the dedupe key; the
  // payload body is never trusted for it (D141, §6.5.3).
  const resendId = request.headers["svix-id"];
  const dodoId = request.headers["webhook-id"];
  const providerEventId =
    provider === "resend"
      ? ((typeof resendId === "string" ? resendId : parsed.data.id) ?? "")
      : typeof dodoId === "string"
        ? dodoId
        : "";
  const result = await receiveWebhook({
    provider,
    rawBody: bytes,
    providerEventId,
    eventType: parsed.data.type,
    payload: parsed.data,
    store,
    queue,
  });
  if (result.status >= BAD_REQUEST) {
    const code: ErrorCode =
      result.status === INTERNAL
        ? "INTERNAL"
        : result.status === UNAUTHORIZED
          ? "UNAUTHENTICATED"
          : "VALIDATION_FAILED";
    const message = "error" in result.body ? result.body.error : undefined;
    sendError(reply, request, code, message);
    return;
  }
  await reply.code(result.status).send(result.body);
}

function configureErrors(app: FastifyInstance, deps: AppDeps): void {
  app.setNotFoundHandler((request, reply) => {
    const { status, body } = toErrorEnvelope(
      new AppError("NOT_FOUND"),
      request.id,
    );
    reply.code(status).send(body);
  });

  app.setErrorHandler((error, request, reply) => {
    if (deps.production === true) {
      captureUnexpected(
        error,
        request.id,
        request.routeOptions.url ?? request.url,
      );
    }
    const code = errorCodeOf(error);
    if (statusCodeOf(error) === BAD_REQUEST && code === undefined) {
      sendError(reply, request, "VALIDATION_FAILED", "invalid body");
      return;
    }
    if (code === "FST_ERR_CTP_BODY_TOO_LARGE") {
      sendError(reply, request, "PAYLOAD_TOO_LARGE", "payload too large");
      return;
    }
    if (
      code === "FST_ERR_CTP_INVALID_JSON_BODY" ||
      code === "FST_ERR_CTP_INVALID_MEDIA_TYPE"
    ) {
      sendError(reply, request, "VALIDATION_FAILED", "invalid body");
      return;
    }
    const { status, body } = toErrorEnvelope(error, request.id);
    reply.code(status).send(body);
  });
}

/**
 * The HTTP seam. Ports are injected: the health test passes a throwing db
 * proxy, and the real process passes the singleton pool and Redis client.
 * `readiness()` is a method, never a route (D154). No port is opened here.
 */
export function buildApp(deps: AppDeps): FastifyInstance {
  const app = Fastify({
    ...(deps.loggerInstance === undefined
      ? { logger: deps.logger ?? loggerOptions("silent") }
      : { loggerInstance: deps.loggerInstance }),
    disableRequestLogging: true,
    genReqId: () => newRequestId(),
    // D85: API stays unproxied; Render is the single trusted proxy hop.
    trustProxy: isTrustedProxyHop,
  });
  app.decorate("readiness", () =>
    checkReadiness({ db: deps.db, redis: deps.redis }),
  );
  configureLogging(app, deps);
  configureSecurity(app, deps);
  configureRpc(app, deps);
  configureWebhooks(app, deps);
  configureShortLinks(app, deps);
  // Native HTML report forms submit urlencoded bodies; the report route parses
  // them with the same strict schema as JSON submissions.
  app.addContentTypeParser(
    "application/x-www-form-urlencoded",
    { parseAs: "string" },
    (_request, body, done) => {
      done(null, body);
    },
  );
  configurePublicRoutes(app, {
    publicPages: deps.publicPages,
    publicReports: deps.publicReports,
  });
  configureErrors(app, deps);
  return app;
}
