import {
  publicPageReadInputSchema,
  publicReportAckSchema,
  publicReportInputSchema,
  publicReportTokenSchema,
  type PublicReportInput,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import type {
  AbuseReportRevisionStatus,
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
  scrubSensitive,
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
  readonly limit: (ip: string, nowMs: number) => Promise<RateLimitResult>;
  readonly nowMs: () => number;
  readonly timingSecret: string;
  readonly turnstileSecret?: string | undefined;
  readonly turnstileFetcher?: TurnstileFetcher | undefined;
}

const NO_STORE = "no-store";
const HTTP_OK = 200;
const FOLLOW_UP_TOKEN_PURPOSE = "abuse-report-follow-up";
const FORM_CONTENT_TYPE = "application/x-www-form-urlencoded";
const HTML_CONTENT_TYPE = "text/html; charset=UTF-8";
const DEFAULT_RETRY_AFTER_SECONDS = 1;

type FormErrorCode =
  | "VALIDATION_FAILED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "UPSTREAM_UNAVAILABLE"
  | "RATE_LIMITED";

type FormMessageKey =
  | "reportResult.validationMessage"
  | "reportResult.botMessage"
  | "reportResult.notFoundMessage"
  | "reportResult.rateLimitedMessage"
  | "reportResult.unavailableMessage";

interface ErrorCopySpec {
  readonly messageKey: FormMessageKey;
  readonly status: number;
}

const ERROR_SPECS: Readonly<Record<FormErrorCode, ErrorCopySpec>> = {
  VALIDATION_FAILED: {
    messageKey: "reportResult.validationMessage",
    status: 400,
  },
  FORBIDDEN: { messageKey: "reportResult.botMessage", status: 403 },
  NOT_FOUND: { messageKey: "reportResult.notFoundMessage", status: 404 },
  RATE_LIMITED: {
    messageKey: "reportResult.rateLimitedMessage",
    status: 429,
  },
  UPSTREAM_UNAVAILABLE: {
    messageKey: "reportResult.unavailableMessage",
    status: 503,
  },
};

type ReportTarget =
  | { readonly kind: "page" }
  | { readonly kind: "block" | "link"; readonly blockId: string };

interface ResolvedRevision {
  readonly id: string;
  readonly number: number;
  readonly document: unknown;
}

interface RevisionSelection {
  readonly revision: ResolvedRevision | undefined;
  readonly status: AbuseReportRevisionStatus;
}

interface PostContext {
  readonly deps: PublicReportsRouteDeps;
  readonly request: FastifyRequest;
  readonly reply: FastifyReply;
  readonly formMode: boolean;
}

function isFormRequest(request: FastifyRequest): boolean {
  const contentType = request.headers["content-type"];
  return (
    typeof contentType === "string" &&
    contentType.toLowerCase().startsWith(FORM_CONTENT_TYPE)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
): {
  readonly title: string;
  readonly message: string;
  readonly status: number;
} {
  const spec = ERROR_SPECS[code];
  const message =
    code === "RATE_LIMITED"
      ? apiTranslator.format("reportResult.rateLimitedMessage", {
          retryAfter: retryAfter ?? DEFAULT_RETRY_AFTER_SECONDS,
        })
      : apiTranslator.format(spec.messageKey);
  return {
    title: apiTranslator.format("reportResult.errorTitle"),
    message,
    status: spec.status,
  };
}

function sendJsonRateLimitError(
  reply: FastifyReply,
  request: FastifyRequest,
  retryAfter?: number,
): FastifyReply {
  const retry = retryAfter ?? DEFAULT_RETRY_AFTER_SECONDS;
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

function sendHtmlReportError(
  reply: FastifyReply,
  code: FormErrorCode,
  retryAfter?: number,
): FastifyReply {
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
    replyWithHtml.header(
      "retry-after",
      String(retryAfter ?? DEFAULT_RETRY_AFTER_SECONDS),
    );
  }
  return replyWithHtml.send(html);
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
    return code === "RATE_LIMITED"
      ? sendJsonRateLimitError(reply, request, retryAfter)
      : sendError(reply, request, code, message);
  }
  return sendHtmlReportError(reply, code, retryAfter);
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
  if (!isRecord(document) || !Array.isArray(document["blocks"])) {
    return [];
  }
  const blocks: readonly unknown[] = document["blocks"];
  return blocks.filter(isRecord);
}

function targetExists(document: unknown, target: ReportTarget): boolean {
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
function followUpReferenceFor(secret: string, submissionToken: string): string {
  return deriveHmacToken(secret, FOLLOW_UP_TOKEN_PURPOSE, submissionToken);
}

function toPublicAck(record: AbuseSubmissionAckRecord, followUpRef: string) {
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

function sendFormAck(reply: FastifyReply, followUpRef: string): FastifyReply {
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

function sendAckForMode(
  context: PostContext,
  record: AbuseSubmissionAckRecord,
  followUpRef: string,
): FastifyReply {
  return context.formMode
    ? sendFormAck(context.reply, followUpRef)
    : sendAck(context.reply, record, followUpRef);
}

function sendFailure(
  context: PostContext,
  code: FormErrorCode,
  message?: string,
  retryAfter?: number,
): FastifyReply {
  return sendReportError(
    context.reply,
    context.request,
    context.formMode,
    code,
    message,
    retryAfter,
  );
}

async function handleReportTokenRequest(
  deps: PublicReportsRouteDeps | undefined,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  if (deps === undefined || deps.timingSecret.length === 0) {
    return sendError(reply, request, "UPSTREAM_UNAVAILABLE");
  }
  const parsed = publicPageReadInputSchema.safeParse(request.query);
  if (!parsed.success) {
    return sendError(reply, request, "VALIDATION_FAILED", "invalid query");
  }
  return respondWithToken(deps, parsed.data.slug, request, reply);
}

async function respondWithToken(
  deps: PublicReportsRouteDeps,
  slug: string,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const page = await deps.port.findReportablePage(slug);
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
}

async function consumeRateLimit(
  deps: PublicReportsRouteDeps,
  request: FastifyRequest,
  nowMs: number,
): Promise<RateLimitResult> {
  try {
    return await deps.limit(request.ip, nowMs);
  } catch (error) {
    request.log.warn({
      event: "public_reports.rate_limit_unavailable",
      error: scrubSensitive(
        error instanceof Error ? error.message : "unknown",
      ).slice(0, limits.ops.errorMaxChars),
    });
    return { allowed: true };
  }
}

async function botControlRefusal(
  deps: PublicReportsRouteDeps,
  request: FastifyRequest,
  input: PublicReportInput,
  nowMs: number,
): Promise<FormErrorCode | undefined> {
  if (!honeypotIsClean(input.website)) {
    return "FORBIDDEN";
  }
  if (!verifyTimingToken(input.timingToken, deps.timingSecret, nowMs, nowMs)) {
    return "FORBIDDEN";
  }
  if (deps.turnstileSecret === undefined) {
    return undefined;
  }
  if (input.turnstileToken === undefined) {
    return "FORBIDDEN";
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
    return "FORBIDDEN";
  }
  return outcome === "network-fail" ? "UPSTREAM_UNAVAILABLE" : undefined;
}

async function resolveRevisionSelection(
  deps: PublicReportsRouteDeps,
  page: ReportablePageContext,
  input: PublicReportInput,
): Promise<RevisionSelection> {
  if (
    input.revisionId === undefined ||
    input.revisionId === page.publishedRevisionId
  ) {
    return {
      revision: {
        id: page.publishedRevisionId,
        number: page.publishedRevisionNumber,
        document: page.document,
      },
      status: "verified",
    };
  }
  const old = await deps.port.findPublishedRevisionForPage(
    page.pageId,
    input.revisionId,
  );
  if (old === undefined) {
    return { revision: undefined, status: "unknown" };
  }
  return {
    revision: {
      id: old.revisionId,
      number: old.revisionNumber,
      document: old.document,
    },
    status: "verified",
  };
}

interface Refusal {
  readonly code: FormErrorCode;
  readonly message: string;
}

function targetRefusal(
  selection: RevisionSelection,
  target: ReportTarget,
): Refusal | undefined {
  if (selection.status === "unknown") {
    // An unverifiable revision can only fall back to a whole-page report.
    return target.kind === "page"
      ? undefined
      : {
          code: "VALIDATION_FAILED",
          message: "unverifiable revision target",
        };
  }
  if (
    selection.revision === undefined ||
    !targetExists(selection.revision.document, target)
  ) {
    return {
      code: "VALIDATION_FAILED",
      message: "target not in rendered revision",
    };
  }
  return undefined;
}

function buildSubmissionInput(
  page: ReportablePageContext,
  input: PublicReportInput,
  target: ReportTarget,
  selection: RevisionSelection,
  tokenHash: string,
  followUpRef: string,
  nowMs: number,
): AbuseSubmissionInput {
  const followUpReferenceHash = sha256Hex(followUpRef);
  const inputFollowUpHash =
    input.followUpRef === undefined ? undefined : sha256Hex(input.followUpRef);
  return {
    pageId: page.pageId,
    ownerUserId: page.userId,
    targetKind: target.kind,
    targetId: target.kind === "page" ? null : target.blockId,
    category: input.category,
    details: input.details,
    reporterContact: input.email,
    submissionTokenHash: tokenHash,
    followUpReferenceHash,
    providedFollowUpReferenceHash: inputFollowUpHash,
    revisionId: selection.revision?.id ?? null,
    revisionNumber: selection.revision?.number ?? null,
    revisionStatus: selection.status,
    reportedDestination: input.reportedDestination,
    creatorDeletionDeadline: page.creatorDeletionDeadline,
    now: new Date(nowMs),
  };
}

async function submitWithRaceFallback(
  context: PostContext,
  submission: AbuseSubmissionInput,
  tokenHash: string,
  followUpRef: string,
): Promise<FastifyReply> {
  try {
    const submitted = await context.deps.port.submit(submission);
    return sendAckForMode(context, submitted, followUpRef);
  } catch (error) {
    const raced = await context.deps.port.findAckByTokenHash(tokenHash);
    if (raced !== undefined) {
      return sendAckForMode(context, raced, followUpRef);
    }
    throw error;
  }
}

async function handleValidatedReport(
  context: PostContext,
  input: PublicReportInput,
  nowMs: number,
): Promise<FastifyReply> {
  const { deps } = context;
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
    return sendAckForMode(context, existing, followUpRef);
  }
  const refusal = await botControlRefusal(deps, context.request, input, nowMs);
  if (refusal !== undefined) {
    return sendFailure(context, refusal, "invalid body");
  }
  const page = await deps.port.findReportablePage(input.slug);
  if (page === undefined) {
    return sendFailure(context, "NOT_FOUND");
  }
  const target: ReportTarget = input.target ?? { kind: "page" };
  const selection = await resolveRevisionSelection(deps, page, input);
  const targetIssue = targetRefusal(selection, target);
  if (targetIssue !== undefined) {
    return sendFailure(context, targetIssue.code, targetIssue.message);
  }
  const submission = buildSubmissionInput(
    page,
    input,
    target,
    selection,
    tokenHash,
    followUpRef,
    nowMs,
  );
  return submitWithRaceFallback(context, submission, tokenHash, followUpRef);
}

async function handleReportPost(
  deps: PublicReportsRouteDeps | undefined,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const formMode = isFormRequest(request);
  if (deps === undefined || deps.timingSecret.length === 0) {
    return sendReportError(reply, request, formMode, "UPSTREAM_UNAVAILABLE");
  }
  const nowMs = deps.nowMs();
  // Every valid-shaped POST attempt consumes the trusted-IP rolling-hour
  // budget, including retries; retries within budget remain idempotent.
  const rate = await consumeRateLimit(deps, request, nowMs);
  if (!rate.allowed) {
    return sendReportError(
      reply,
      request,
      formMode,
      "RATE_LIMITED",
      undefined,
      rate.retryAfter,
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
  const context: PostContext = { deps, request, reply, formMode };
  return handleValidatedReport(context, parsed.data, nowMs);
}

export function registerPublicReportRoutes(
  app: FastifyInstance,
  deps: PublicReportsRouteDeps | undefined,
): void {
  app.get(routes.api.publicReportToken(), (request, reply) =>
    handleReportTokenRequest(deps, request, reply),
  );
  app.post(routes.api.publicReports(), (request, reply) =>
    handleReportPost(deps, request, reply),
  );
}
