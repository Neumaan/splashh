import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { AppError } from "@saas/errors";
import { scrubSensitive, type RateLimitResult } from "@saas/security";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { toErrorEnvelope } from "../errors";
import { resolveShortLink, type ShortLinkResolverPorts } from "./service";
import type { ShortLinkSignals } from "./source";

const ELIGIBLE_REDIRECT_STATUS = 302;

export interface ShortLinkRouteDeps {
  readonly resolver: Omit<ShortLinkResolverPorts, "nowMs">;
  readonly limit: (ip: string, nowMs: number) => Promise<RateLimitResult>;
  readonly nowMs: () => number;
}

const boundedSignal = z
  .string()
  .transform((value) => value.slice(0, limits.shortLinks.signalMaxChars));

const shortLinkRequestSchema = z.object({
  params: z.object({
    code: z.string().max(limits.shortLinks.codeLength),
  }),
  query: z
    .object({
      src: boundedSignal.optional().catch(undefined),
      utm_source: boundedSignal.optional().catch(undefined),
    })
    .catch({}),
  headers: z
    .object({
      referer: boundedSignal.optional().catch(undefined),
      "user-agent": boundedSignal.optional().catch(undefined),
    })
    .catch({}),
});

type ShortLinkRequest = z.infer<typeof shortLinkRequestSchema>;

function signalsOf(request: ShortLinkRequest): ShortLinkSignals {
  return {
    src: request.query.src,
    utmSource: request.query.utm_source,
    referrer: request.headers.referer,
    userAgent: request.headers["user-agent"],
  };
}

function sendCode(
  reply: FastifyReply,
  request: FastifyRequest,
  code: "NOT_FOUND" | "UPSTREAM_UNAVAILABLE" | "RATE_LIMITED",
): FastifyReply {
  const { status, body } = toErrorEnvelope(new AppError(code), request.id);
  return reply.code(status).send(body);
}

async function allowed(
  deps: ShortLinkRouteDeps,
  request: FastifyRequest,
  nowMs: number,
): Promise<RateLimitResult> {
  try {
    return await deps.limit(request.ip, nowMs);
  } catch (error) {
    // The shared limiter already fails open; this is the route boundary guard.
    request.log.warn({
      event: "short_links.rate_limit_unavailable",
      error: scrubSensitive(
        error instanceof Error ? error.message : "unknown",
      ).slice(0, limits.ops.errorMaxChars),
    });
    return { allowed: true };
  }
}

/**
 * Registers `GET /l/:code` (T07.03). Every outcome is `no-store`; only an
 * eligible redirect gets `Location`. HEAD is not exposed so a HEAD probe can
 * never count as an issued click. The route performs no outbound destination
 * fetch; it reads the current record and delegates all policy to the service.
 * Params, query and headers pass through Zod before lookup; the limiter runs
 * before validation so oversized probes still consume the per-IP budget.
 */
export function registerShortLinkRoute(
  app: FastifyInstance,
  deps: ShortLinkRouteDeps,
): void {
  app.get(
    routes.public.shortLink(":code"),
    { exposeHeadRoute: false },
    async (request, reply) => {
      reply.header("cache-control", "no-store");
      const nowMs = deps.nowMs();
      const rate = await allowed(deps, request, nowMs);
      if (!rate.allowed) {
        if (rate.retryAfter !== undefined) {
          reply.header("retry-after", String(rate.retryAfter));
        }
        return sendCode(reply, request, "RATE_LIMITED");
      }
      const parsed = shortLinkRequestSchema.safeParse({
        params: request.params,
        query: request.query,
        headers: request.headers,
      });
      if (!parsed.success) {
        return sendCode(reply, request, "NOT_FOUND");
      }
      let resolution;
      try {
        resolution = await resolveShortLink(
          parsed.data.params.code,
          signalsOf(parsed.data),
          {
            ...deps.resolver,
            nowMs: () => nowMs,
          },
        );
      } catch (error) {
        request.log.warn({
          event: "short_links.resolve_failed",
          error: scrubSensitive(
            error instanceof Error ? error.message : "unknown",
          ).slice(0, limits.ops.errorMaxChars),
        });
        return sendCode(reply, request, "UPSTREAM_UNAVAILABLE");
      }
      if (resolution.kind === "redirect") {
        return reply
          .code(ELIGIBLE_REDIRECT_STATUS)
          .header("location", resolution.targetUrl)
          .send();
      }
      if (resolution.kind === "not_found") {
        return sendCode(reply, request, "NOT_FOUND");
      }
      return sendCode(reply, request, "UPSTREAM_UNAVAILABLE");
    },
  );
}
