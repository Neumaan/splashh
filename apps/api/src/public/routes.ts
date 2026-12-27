import {
  publicPageReadInputSchema,
  publicPageSnapshotSchema,
  publicPageViewAcceptedSchema,
  publicPageViewInputSchema,
} from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import type { PublicPublishedPage } from "@saas/db";
import { AppError, type ErrorCode } from "@saas/errors";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import {
  registerPublicReportRoutes,
  type PublicReportsRouteDeps,
} from "./reports";
import { toErrorEnvelope } from "../errors";

/**
 * Public read-only profile API and first-party beacon seam (Spec 7, T07.01).
 *
 * `GET /api/public/pages?slug=...` returns only the strict public snapshot for a
 * live page. Missing, unpublished and malformed snapshots share one 404 so a
 * visitor cannot tell a draft from a missing page, and no owner, dashboard
 * title or draft field ever crosses this boundary.
 *
 * `POST /api/public/page-views` is the strict beacon wire boundary. Collection,
 * deduplication, visitor keys and timezone buckets belong to T14.05; until that
 * collector lands this seam validates and acknowledges the accepted envelope.
 */

export interface PublicPagesPort {
  readonly findPublishedPageBySlug: (
    slug: string,
  ) => Promise<PublicPublishedPage | undefined>;
}

export interface PublicRouteDeps {
  readonly publicPages?: PublicPagesPort | undefined;
  readonly publicReports?: PublicReportsRouteDeps | undefined;
}

const NO_STORE = "no-store";
const HTTP_OK = 200;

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
  return reply.code(status).header("cache-control", NO_STORE).send(body);
}

function parseBody(raw: unknown): unknown {
  if (typeof raw !== "string") {
    return raw;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

function snapshotResponse(
  row: PublicPublishedPage | undefined,
  reply: FastifyReply,
  request: FastifyRequest,
): FastifyReply {
  if (row === undefined) {
    return sendError(reply, request, "NOT_FOUND");
  }
  if (
    !(row.publishedAt instanceof Date) ||
    Number.isNaN(row.publishedAt.getTime())
  ) {
    return sendError(reply, request, "NOT_FOUND");
  }
  const parsed = publicPageSnapshotSchema.safeParse({
    slug: row.slug,
    revisionId: row.revisionId,
    publishedAt: row.publishedAt.toISOString(),
    document: row.document,
  });
  if (!parsed.success) {
    return sendError(reply, request, "NOT_FOUND");
  }
  // The snapshot is the published document, not a draft. Hidden/scheduled
  // blocks stay in the JSON because the renderer evaluates D237 visibility and
  // the next visibility transition against the public host's clock; only
  // draft-only or owner/private fields are never accepted by the schema.
  return reply
    .code(HTTP_OK)
    .header("cache-control", NO_STORE)
    .send(parsed.data);
}

export function configurePublicRoutes(
  app: FastifyInstance,
  deps: PublicRouteDeps,
): void {
  app.get(routes.api.publicPage(), async (request, reply) => {
    const parsed = publicPageReadInputSchema.safeParse(request.query);
    if (!parsed.success) {
      return sendError(reply, request, "VALIDATION_FAILED", "invalid query");
    }
    const port = deps.publicPages;
    if (port === undefined) {
      return sendError(reply, request, "UPSTREAM_UNAVAILABLE");
    }
    const row = await port.findPublishedPageBySlug(parsed.data.slug);
    return snapshotResponse(row, reply, request);
  });

  app.post(routes.api.publicPageViews(), async (request, reply) => {
    const parsed = publicPageViewInputSchema.safeParse(parseBody(request.body));
    if (!parsed.success) {
      return sendError(reply, request, "VALIDATION_FAILED", "invalid body");
    }
    // T14.05 owns collection, deduplication and timezone buckets. The seam
    // acknowledges only the strict accepted envelope.
    const accepted = publicPageViewAcceptedSchema.parse({ accepted: true });
    return reply.code(HTTP_OK).header("cache-control", NO_STORE).send(accepted);
  });

  registerPublicReportRoutes(app, deps.publicReports);
}
