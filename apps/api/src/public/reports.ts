import {
  publicPageReadInputSchema,
  publicReportAckSchema,
  publicReportInputSchema,
  publicReportTokenSchema,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import type {
  AbuseReportRevisionStatus,
  AbuseReportTargetKind,
  AbuseSubmissionAckRecord,
  AbuseSubmissionInput,
  PublishedRevisionContext,
  ReportablePageContext,
  SubmitAbuseReportResult,
} from "@saas/db";
import { AppError, RateLimitedError, type ErrorCode } from "@saas/errors";
import {
  deriveHmacToken,
  honeypotIsClean,
  issueTimingToken,
  newToken,
  sha256Hex,
  verifyTimingToken,
  verifyTurnstile,
  type RateLimitResult,
  type TurnstileFetcher,
} from "@saas/security";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { toErrorEnvelope } from "../errors";
import { apiTranslator, renderReportResultDocument } from "../messages";

/**
 * Public visitor report intake (Spec 7, T07.06). Reports are anonymous and
 * strict, carry the rendered published revision when verifiable (including
 * verified older published revisions), fall back to a version-unknown whole
 * page report when not, and are protected by the existing honeypot, signed
 * timing token, optional Turnstile and a five-attempts-per-trusted-IP rolling
 * hour limiter. Retrying the same submission token returns the same
 * acknowledgement without creating a new row or incrementing totals.
 *
 * Native HTML form submissions use `application/x-www-form-urlencoded` and
 * receive a no-script HTML result document from the API catalog; JSON callers
 * keep the strict contract and structured error envelope.
 */

export interface PublicReportsPort {
  readonly findAckByTokenHash: (
    tokenHash: string,
  ) => Promise<AbuseSubmissionAckRecord | undefined>;
  readonly findReportablePage: (
    slug: string,
  ) => Promise<ReportablePageContext | undefined>;
  readonly findPublishedRevisionForPage: (
    pageId: string,
    revisionId: string,
  ) => Promise<PublishedRevisionContext | undefined>;
  readonly submit: (
    input: AbuseSubmissionInput,
  ) => Promise<SubmitAbuseReportResult>;
}

export interface PublicReportsRouteDeps {
  readonly port: PublicReportsPort;
  readonly limit: (
    ip: string,
    nowMs: number,
  ) => Promise<RateLimitResult>;
  readonly nowMs: () => number;
  readonly timingSecret: string;
  readonly turnstileSecret?: string | undefined;
  readonly turnstileFetcher?: TurnstileFetcher | undefined;
}

const NO_STORE = "no-store";
const HTTP_OK = 200;
const FOLLOW_UP_TOKEN_PURPOSE = "abuse-report-follow-up";
const FORM_CONTENT_TYPE = "application/x-www-form-urlencoded";
const HTML_CONTENT_TYPE = "text/html; charset=utf-8";

type FormErrorCode =
  | "VALIDATION_FAILED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "UPSTREAM_UNAVAILABLE"
  | "RATE_LIMITED";

function isFormRequest(request: FastifyRequest): boolean {
  const contentType = request.headers["content-type"];
  return (
    typeof contentType === "string" &&
    contentType.toLowerCase().startsWith(FORM_CONTENT_TYPE)
  );
}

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

function errorCopy(
  code: FormErrorCode,
  retryAfter?: number,
): { readonly title: string; readonly message: string; readonly status: number } {
  const translator = apiTranslator;
  const title = translator.format("reportResult.errorTitle");
  switch (code) {
    case "VALIDATION_FAILED":
      return {
        title,
        message: translator.format("reportResult.validationMessage"),
        status: 400,
      };
    case "FORBIDDEN":
      return {
        title,
        message: translator.format("reportResult.botMessage"),
        status: 403,
      };
    case "NOT_FOUND":
      return {
        title,
        message: translator.format("reportResult.notFoundMessage"),
        status: 404,
      };
    case "RATE_LIMITED":
      return {
        title,
        message: translator.format("reportResult.rateLimitedMessage", {
          retryAfter: retryAfter ?? 1,
        }),
        status: 429,
      };
    case "UPSTREAM_UNAVAILABLE":
      return {
        title,
        message: translator.format("reportResult.unavailableMessage"),
        status: 503,
      };
  }
}

function sendReportError(
  reply: FastifyReply,
  request: FastifyRequest,
  formMode: boolean,
  code: FormErrorCode,
  message?: string,
  retryAfter?: number,
): FastifyReply {
  if (!formMode) {
    if (code === "RATE_LIMITED") {
      const retry = retryAfter ?? 1;
      const { status, body } = toErrorEnvelope(
        new RateLimitedError({ retryAfter: retry }),
        request.id,
      );
      return reply
        .code(status)
        .header("cache-control", NO_STORE)
        .header("retry-after", String(retry))
        .send(body);
    }
    return sendError(reply, request, code, message);
  }
  const copy = errorCopy(code, retryAfter);
  const html = renderReportResultDocument({
    title: apiTranslator.format("reportResult.documentTitle", {
      productName: site.name,
    }),
    heading: copy.title,
    message: copy.message,
  });
  const replyWithHtml = reply
    .code(copy.status)
    .header("cache-control", NO_STORE)
    .header("content-type", HTML_CONTENT_TYPE);
  if (code === "RATE_LIMITED") {
    replyWithHtml.header("retry-after", String(retryAfter ?? 1));
  }
  return replyWithHtml.send(html);
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function parseTargetField(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  if (value === "page") {
    return { kind: "page" };
  }
  if (value.startsWith("block:")) {
    return { kind: "block", blockId: value.slice("block:".length) };
  }
  if (value.startsWith("link:")) {
    return { kind: "link", blockId: value.slice("link:".length) };
  }
  return value;
}

function normalizeForm(raw: string): Record<string, string> | undefined {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return undefined;
  }
  const values: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    // Native HTML forms submit every field; an untouched optional or hidden
    // field arrives as an empty string and means "absent", not an error.
    if (value.length === 0) {
      continue;
    }
    if (key === "cf-turnstile-response") {
      values["turnstileToken"] = value;
    } else {
      values[key] = value;
    }
  }
  return values;
}

function parseReportBody(raw: unknown, formMode: boolean): unknown {
  if (typeof raw !== "string") {
    return raw;
  }
  if (!formMode) {
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return undefined;
    }
  }
  const form = normalizeForm(raw);
  if (form === undefined) {
    return undefined;
  }
  const record: Record<string, unknown> = { ...form };
  if ("target" in record) {
    record["target"] = parseTargetField(record["target"]);
  }
  return record;
}

function blocksOf(document: unknown): readonly Record<string, unknown>[] {
  const record = recordOf(document);
  if (record === undefined || !Array.isArray(record["blocks"])) {
    return [];
  }
  return record["blocks"]
    .map((block) => recordOf(block))
    .filter((block): block is Record<string, unknown> => block !== undefined);
}

function targetExists(
  document: unknown,
  target: { readonly kind: AbuseReportTargetKind; readonly blockId?: string },
): boolean {
  if (target.kind === "page") {
    return true;
  }
  return blocksOf(document).some((block) => {
    if (block["id"] !== target.blockId) {
      return false;
    }
    // An individual link target must be a Link block (the rendered link
    // element); every other rendered block type is addressed as a block.
    return target.kind === "link"
      ? block["type"] === "link"
      : block["type"] !== "link";
  });
}

/**
 * Deterministic public follow-up reference: the service stores only its hash,
 * so a retry of the same submission token can return the identical
 * acknowledgement without persisting plaintext. Purpose separation keeps the
 * capability scoped to follow-ups only.
 */
function followUpReferenceFor(
  secret: string,
  submissionToken: string,
): string {
  return deriveHmacToken(secret, FOLLOW_UP_TOKEN_PURPOSE, submissionToken);
}

function toPublicAck(
  record: AbuseSubmissionAckRecord,
  followUpRef: string,
) {
  return publicReportAckSchema.parse({
    accepted: true,
    reportId: record.reportId,
    caseId: record.caseId,
    followUpRef,
    revisionStatus: record.revisionStatus,
    expiresAt: record.expiresAt.toISOString(),
  });
}

function sendAck(
  reply: FastifyReply,
  record: AbuseSubmissionAckRecord,
  followUpRef: string,
): FastifyReply {
  return reply
    .code(HTTP_OK)
    .header("cache-control", NO_STORE)
    .send(toPublicAck(record, followUpRef));
}

function sendFormAck(
  reply: FastifyReply,
  followUpRef: string,
): FastifyReply {
  const translator = apiTranslator;
  const html = renderReportResultDocument({
    title: translator.format("reportResult.documentTitle", {
      productName: site.name,
    }),
    heading: translator.format("reportResult.successTitle"),
    message: translator.format("reportResult.successBody"),
    detailLabel: translator.format("reportResult.followUpLabel"),
    detailValue: followUpRef,
    detailNote: translator.format("reportResult.followUpBody", {
      hours: limits.abuseReports.followUpWindowHours,
    }),
  });
  return reply
    .code(HTTP_OK)
    .header("cache-control", NO_STORE)
    .header("content-type", HTML_CONTENT_TYPE)
    .send(html);
}

export function registerPublicReportRoutes(
  app: FastifyInstance,
  deps: PublicReportsRouteDeps | undefined,
): void {
  app.get(routes.api.publicReportToken(), async (request, reply) => {
    if (deps === undefined || deps.timingSecret.length === 0) {
      return sendError(reply, request, "UPSTREAM_UNAVAILABLE");
    }
    const parsed = publicPageReadInputSchema.safeParse(request.query);
    if (!parsed.success) {
      return sendError(reply, request, "VALIDATION_FAILED", "invalid query");
    }
    const page = await deps.port.findReportablePage(parsed.data.slug);
    if (page === undefined) {
      return sendError(reply, request, "NOT_FOUND");
    }
    const nowMs = deps.nowMs();
    const token = publicReportTokenSchema.parse({
      submissionToken: newToken(),
      timingToken: issueTimingToken(deps.timingSecret, nowMs),
      honeypotField: limits.abuseReports.honeypotField,
      categories: [...limits.abuseReports.categories],
      detailsMaxChars: limits.abuseReports.detailsMaxChars,
      followUpWindowHours: limits.abuseReports.followUpWindowHours,
    });
    return reply.code(HTTP_OK).header("cache-control", NO_STORE).send(token);
  });

  app.post(routes.api.publicReports(), async (request, reply) => {
    const formMode = isFormRequest(request);
    if (deps === undefined || deps.timingSecret.length === 0) {
      return sendReportError(reply, request, formMode, "UPSTREAM_UNAVAILABLE");
    }
    const nowMs = deps.nowMs();
    // Every valid-shaped POST attempt consumes the trusted-IP rolling-hour
    // budget, including retries; retries within budget remain idempotent.
    let rate: RateLimitResult;
    try {
      rate = await deps.limit(request.ip, nowMs);
    } catch (error) {
      request.log.warn({
        event: "public_reports.rate_limit_unavailable",
        error: error instanceof Error ? error.message : "unknown",
      });
      rate = { allowed: true };
    }
    if (!rate.allowed) {
      return sendReportError(
        reply,
        request,
        formMode,
        "RATE_LIMITED",
        undefined,
        rate.retryAfter ?? 1,
      );
    }
    const parsed = publicReportInputSchema.safeParse(
      parseReportBody(request.body, formMode),
    );
    if (!parsed.success) {
      return sendReportError(
        reply,
        request,
        formMode,
        "VALIDATION_FAILED",
        "invalid body",
      );
    }
    const input = parsed.data;
    const tokenHash = sha256Hex(input.submissionToken);
    const followUpRef = followUpReferenceFor(
      deps.timingSecret,
      input.submissionToken,
    );

    // Retried submissions with the original submission token are idempotent:
    // they return the stored acknowledgement without creating a second report
    // row or incrementing totals.
    const existing = await deps.port.findAckByTokenHash(tokenHash);
    if (existing !== undefined) {
      return formMode
        ? sendFormAck(reply, followUpRef)
        : sendAck(reply, existing, followUpRef);
    }

    if (!honeypotIsClean(input.website)) {
      return sendReportError(
        reply,
        request,
        formMode,
        "FORBIDDEN",
        "invalid body",
      );
    }
    if (
      !verifyTimingToken(
        input.timingToken,
        deps.timingSecret,
        nowMs,
        nowMs,
      )
    ) {
      return sendReportError(
        reply,
        request,
        formMode,
        "FORBIDDEN",
        "invalid body",
      );
    }
    if (deps.turnstileSecret !== undefined) {
      if (input.turnstileToken === undefined) {
        return sendReportError(
          reply,
          request,
          formMode,
          "FORBIDDEN",
          "invalid body",
        );
      }
      const outcome = await verifyTurnstile(
        {
          token: input.turnstileToken,
          secret: deps.turnstileSecret,
          remoteIp: request.ip,
        },
        deps.turnstileFetcher,
      );
      if (outcome === "reject") {
        return sendReportError(
          reply,
          request,
          formMode,
          "FORBIDDEN",
          "invalid body",
        );
      }
      if (outcome === "network-fail") {
        return sendReportError(
          reply,
          request,
          formMode,
          "UPSTREAM_UNAVAILABLE",
          "turnstile unavailable",
        );
      }
    }

    const page = await deps.port.findReportablePage(input.slug);
    if (page === undefined) {
      return sendReportError(reply, request, formMode, "NOT_FOUND");
    }
    const target = input.target ?? { kind: "page" as const };
    let revision:
      | {
          readonly id: string;
          readonly number: number;
          readonly document: unknown;
        }
      | undefined;
    let revisionStatus: AbuseReportRevisionStatus;

    if (
      input.revisionId === undefined ||
      input.revisionId === page.publishedRevisionId
    ) {
      revision = {
        id: page.publishedRevisionId,
        number: page.publishedRevisionNumber,
        document: page.document,
      };
      revisionStatus = "verified";
    } else {
      const old = await deps.port.findPublishedRevisionForPage(
        page.pageId,
        input.revisionId,
      );
      if (old === undefined) {
        revision = undefined;
        revisionStatus = "unknown";
      } else {
        revision = {
          id: old.revisionId,
          number: old.revisionNumber,
          document: old.document,
        };
        revisionStatus = "verified";
      }
    }

    if (revisionStatus === "unknown") {
      if (target.kind !== "page") {
        return sendReportError(
          reply,
          request,
          formMode,
          "VALIDATION_FAILED",
          "unverifiable revision target",
        );
      }
    } else if (
      revision === undefined ||
      !targetExists(revision.document, target)
    ) {
      return sendReportError(
        reply,
        request,
        formMode,
        "VALIDATION_FAILED",
        "target not in rendered revision",
      );
    }

    const targetId = target.kind === "page" ? null : (target.blockId ?? null);
    const now = new Date(nowMs);
    const followUpReferenceHash = sha256Hex(followUpRef);
    const inputFollowUpHash =
      input.followUpRef === undefined
        ? undefined
        : sha256Hex(input.followUpRef);
    const submission: AbuseSubmissionInput = {
      pageId: page.pageId,
      ownerUserId: page.userId,
      targetKind: target.kind,
      targetId,
      category: input.category,
      details: input.details,
      reporterContact: input.email,
      submissionTokenHash: tokenHash,
      followUpReferenceHash,
      providedFollowUpReferenceHash: inputFollowUpHash,
      revisionId: revision?.id ?? null,
      revisionNumber: revision?.number ?? null,
      revisionStatus,
      reportedDestination: input.reportedDestination,
      creatorDeletionDeadline: page.creatorDeletionDeadline,
      now,
    };

    try {
      const submitted = await deps.port.submit(submission);
      return formMode
        ? sendFormAck(reply, followUpRef)
        : sendAck(reply, submitted, followUpRef);
    } catch (error) {
      const raced = await deps.port.findAckByTokenHash(tokenHash);
      if (raced !== undefined) {
        return formMode
          ? sendFormAck(reply, followUpRef)
          : sendAck(reply, raced, followUpRef);
      }
      throw error;
    }
  });
}
