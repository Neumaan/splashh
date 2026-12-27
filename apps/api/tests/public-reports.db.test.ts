/**
 * Real Postgres 18 + Fastify contract for T07.06 public visitor report intake:
 *
 * - `GET /api/public/reports/token` mints the strict server challenge only for
 *   live pages and validates its query.
 * - `POST /api/public/reports` accepts strict JSON and native urlencoded forms,
 *   enforces honeypot/timing/Turnstile controls, validates the rendered
 *   published revision (including verified older revisions) and falls back to
 *   a version-unknown whole-page report only when the revision is unknown.
 * - The limiter runs before body parsing on the trusted visitor IP and fails
 *   open when the limiter itself throws.
 * - Retrying the same submission token returns the identical acknowledgement
 *   without a second row, and raced submissions re-read the stored ack.
 *
 * Only the limiter and Turnstile network transport are injected doubles; the
 * Fastify server, routes, security primitives, contract schemas and Postgres
 * helpers all run for real.
 */
import {
  publicReportAckSchema,
  publicReportTokenSchema,
} from "@saas/api-contract";
import { defaults } from "@saas/config/defaults";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import {
  claimInitialPageSlug,
  findAbuseReportBySubmissionTokenHash,
  findPublishedRevisionForReport,
  findReportablePageBySlug,
  schema,
  submitAbuseReport,
} from "@saas/db";
import {
  buildRateLimitKey,
  deriveHmacToken,
  issueTimingToken,
  sha256Hex,
  verifyTimingToken,
  type LimiterCheck,
  type RateLimitResult,
  type TurnstileFetcher,
} from "@saas/security";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { FastifyBaseLogger } from "fastify";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";
import { loggerOptions } from "../src/logger";
import { createReportLimiter } from "../src/public/report-rate-limit";
import type {
  PublicReportsPort,
  PublicReportsRouteDeps,
} from "../src/public/reports";
import { buildApp } from "../src/server";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

const NOW_MS = new Date("2026-12-27T10:00:00.000Z").getTime();
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const SECRET = "test-report-timing-secret";
const TIMING_AGE_MS = 5_000;
const DEFAULT_IP = "203.0.113.5";
const UNKNOWN_REVISION = "01980800-0000-7000-8000-0000000000aa";
const BLOCK_V1_LINK = "01980800-0000-7000-8000-000000000001";
const BLOCK_V1_HEADER = "01980800-0000-7000-8000-000000000002";
const BLOCK_V2_LINK = "01980800-0000-7000-8000-000000000011";
const BLOCK_V2_HEADER = "01980800-0000-7000-8000-000000000012";
const BLOCK_V2_DIVIDER = "01980800-0000-7000-8000-000000000013";

const DOCUMENT_V1 = {
  schemaVersion: 1,
  profile: { displayName: "Asha v1" },
  blocks: [
    {
      id: BLOCK_V1_LINK,
      type: "link",
      placement: {},
      visibility: { hidden: false, pinned: false },
      data: { title: "Old link", destination: "https://asha.example/old" },
    },
    {
      id: BLOCK_V1_HEADER,
      type: "header",
      placement: {},
      visibility: { hidden: false, pinned: false },
      data: { text: "Old header" },
    },
  ],
};

const DOCUMENT_V2 = {
  schemaVersion: 1,
  profile: { displayName: "Asha v2" },
  blocks: [
    {
      id: BLOCK_V2_LINK,
      type: "link",
      placement: {},
      visibility: { hidden: false, pinned: false },
      data: { title: "New link", destination: "https://asha.example/new" },
    },
    {
      id: BLOCK_V2_HEADER,
      type: "header",
      placement: {},
      visibility: { hidden: false, pinned: false },
      data: { text: "New header" },
    },
    {
      id: BLOCK_V2_DIVIDER,
      type: "divider",
      placement: {},
      visibility: { hidden: false, pinned: false },
      data: {},
    },
  ],
};

interface SeededPage {
  readonly userId: string;
  readonly pageId: string;
  readonly revisionId: string;
  readonly oldRevisionId: string;
}

async function seedPage(options: {
  readonly slug: string;
  readonly live?: boolean;
  readonly oldStatus?: "published" | "queued" | "superseded";
}): Promise<SeededPage> {
  const [user] = await db
    .insert(schema.user)
    .values({ email: `${options.slug}@example.test`, name: "Asha" })
    .returning({ id: schema.user.id });
  if (user === undefined) {
    throw new Error("Expected inserted user");
  }
  const claim = await claimInitialPageSlug(db, {
    userId: user.id,
    slug: options.slug,
    now: new Date(NOW_MS - 3 * MS_PER_DAY),
  });
  if (!claim.ok) {
    throw new Error(`Expected slug claim to succeed: ${options.slug}`);
  }
  const oldCreatedAt = new Date(NOW_MS - 3 * MS_PER_DAY);
  const currentCreatedAt = new Date(NOW_MS - 2 * MS_PER_DAY);
  const [oldRevision] = await db
    .insert(schema.pageRevisions)
    .values({
      pageId: claim.pageId,
      userId: user.id,
      revisionNumber: 1,
      document: DOCUMENT_V1,
      contentHash: "sha256:1",
      createdAt: oldCreatedAt,
    })
    .returning({ id: schema.pageRevisions.id });
  const [revision] = await db
    .insert(schema.pageRevisions)
    .values({
      pageId: claim.pageId,
      userId: user.id,
      revisionNumber: 2,
      document: DOCUMENT_V2,
      contentHash: "sha256:2",
      createdAt: currentCreatedAt,
    })
    .returning({ id: schema.pageRevisions.id });
  if (oldRevision === undefined || revision === undefined) {
    throw new Error("Expected inserted revisions");
  }
  await db.insert(schema.pagePublications).values([
    {
      pageId: claim.pageId,
      userId: user.id,
      revisionId: oldRevision.id,
      revisionNumber: 1,
      status: options.oldStatus ?? "published",
      completedAt: new Date(NOW_MS - 3 * MS_PER_DAY + 60_000),
      createdAt: oldCreatedAt,
      updatedAt: new Date(NOW_MS - 3 * MS_PER_DAY + 60_000),
    },
    {
      pageId: claim.pageId,
      userId: user.id,
      revisionId: revision.id,
      revisionNumber: 2,
      status: "published",
      completedAt: new Date(NOW_MS - 2 * MS_PER_DAY + 60_000),
      createdAt: currentCreatedAt,
      updatedAt: new Date(NOW_MS - 2 * MS_PER_DAY + 60_000),
    },
  ]);
  if (options.live !== false) {
    await db
      .update(schema.pages)
      .set({
        status: "live",
        publishedVersionId: revision.id,
        publishedAt: new Date(NOW_MS - 2 * MS_PER_DAY + 60_000),
        title: "Private title",
      })
      .where(eq(schema.pages.id, claim.pageId));
  }
  return {
    userId: user.id,
    pageId: claim.pageId,
    revisionId: revision.id,
    oldRevisionId: oldRevision.id,
  };
}

interface LimitCall {
  readonly ip: string;
  readonly nowMs: number;
}

interface HarnessOptions {
  readonly limit?: PublicReportsRouteDeps["limit"];
  readonly nowMs?: () => number;
  readonly timingSecret?: string;
  readonly turnstileSecret?: string;
  readonly turnstileFetcher?: TurnstileFetcher;
  readonly port?: Partial<PublicReportsPort>;
  readonly unwired?: boolean;
  readonly loggerInstance?: FastifyBaseLogger;
}

function createHarness(options: HarnessOptions = {}) {
  const limitCalls: LimitCall[] = [];
  const defaultLimit = (ip: string, atMs: number): Promise<RateLimitResult> => {
    limitCalls.push({ ip, nowMs: atMs });
    return Promise.resolve({ allowed: true });
  };
  const clockNow = options.nowMs ?? (() => NOW_MS);
  const port: PublicReportsPort = {
    findAckByTokenHash: (tokenHash) =>
      findAbuseReportBySubmissionTokenHash(db, tokenHash),
    findReportablePage: (slug) => findReportablePageBySlug(db, slug),
    findPublishedRevisionForPage: (pageId, revisionId) =>
      findPublishedRevisionForReport(db, pageId, revisionId),
    submit: (input) => submitAbuseReport(db, input),
    ...options.port,
  };
  const deps: PublicReportsRouteDeps = {
    port,
    limit: options.limit ?? defaultLimit,
    nowMs: clockNow,
    timingSecret: options.timingSecret ?? SECRET,
    ...(options.turnstileSecret === undefined
      ? {}
      : { turnstileSecret: options.turnstileSecret }),
    ...(options.turnstileFetcher === undefined
      ? {}
      : { turnstileFetcher: options.turnstileFetcher }),
  };
  const app = buildApp({
    db: { ping: () => Promise.resolve() },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 0, nowMs: clockNow },
    ...(options.loggerInstance === undefined
      ? { logger: loggerOptions("silent") }
      : { loggerInstance: options.loggerInstance }),
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    ...(options.unwired === true ? {} : { publicReports: deps }),
  });
  return { app, limitCalls };
}

let nowMs = NOW_MS;
let tokenSequence = 0;

beforeEach(async () => {
  await truncatePublicTables(pool);
  nowMs = NOW_MS;
  tokenSequence = 0;
});

afterAll(async () => {
  await pool.end();
});

function nextSubmissionToken(): string {
  tokenSequence += 1;
  return `submission-token-${tokenSequence}`;
}

function validTimingToken(baseMs: number = nowMs): string {
  return issueTimingToken(SECRET, baseMs - TIMING_AGE_MS);
}

function reportBody(
  submissionToken: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    slug: "asha",
    submissionToken,
    category: "scam-spam",
    timingToken: validTimingToken(),
    ...overrides,
  };
}

function postJson(
  app: ReturnType<typeof buildApp>,
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
  remoteAddress: string = DEFAULT_IP,
) {
  return app.inject({
    method: "POST",
    url: routes.api.publicReports(),
    remoteAddress,
    headers: { "content-type": "application/json", ...headers },
    payload: JSON.stringify(body),
  });
}

function postForm(
  app: ReturnType<typeof buildApp>,
  fields: Record<string, string>,
  remoteAddress: string = DEFAULT_IP,
) {
  return app.inject({
    method: "POST",
    url: routes.api.publicReports(),
    remoteAddress,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams(fields).toString(),
  });
}

function getToken(app: ReturnType<typeof buildApp>, query = "slug=asha") {
  return app.inject({
    method: "GET",
    url: `${routes.api.publicReportToken()}?${query}`,
    remoteAddress: DEFAULT_IP,
  });
}

interface JsonError {
  readonly code?: string;
  readonly message?: string;
  readonly details?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function errorOf(response: { json(): unknown }): JsonError {
  const body = response.json();
  if (!isRecord(body) || !isRecord(body["error"])) {
    return {};
  }
  const error = body["error"];
  return {
    ...(typeof error["code"] === "string" ? { code: error["code"] } : {}),
    ...(typeof error["message"] === "string"
      ? { message: error["message"] }
      : {}),
    details: error["details"],
  };
}

async function reportsForPage(pageId: string) {
  return db
    .select()
    .from(schema.abuseReports)
    .where(eq(schema.abuseReports.pageId, pageId));
}

describe("GET /api/public/reports/token", () => {
  it("mints the strict challenge only for live pages with no-store and strict query validation", async () => {
    await seedPage({ slug: "asha" });
    const { app, limitCalls } = createHarness();

    const first = await getToken(app);
    expect(first.statusCode).toBe(200);
    expect(first.headers["cache-control"]).toBe("no-store");
    const token = publicReportTokenSchema.parse(first.json());
    expect(token).toMatchObject({
      honeypotField: limits.abuseReports.honeypotField,
      categories: [...limits.abuseReports.categories],
      detailsMaxChars: limits.abuseReports.detailsMaxChars,
      followUpWindowHours: limits.abuseReports.followUpWindowHours,
    });
    expect(token.submissionToken.length).toBeGreaterThan(0);
    expect(
      verifyTimingToken(
        token.timingToken,
        SECRET,
        nowMs + 2_000,
        nowMs + 2_000,
      ),
    ).toBe(true);
    expect(verifyTimingToken(token.timingToken, SECRET, nowMs, nowMs)).toBe(
      false,
    );

    const second = publicReportTokenSchema.parse((await getToken(app)).json());
    expect(second.submissionToken).not.toBe(token.submissionToken);
    expect(limitCalls).toHaveLength(0);

    const missing = await getToken(app, "slug=missing");
    expect(missing.statusCode).toBe(404);
    expect(missing.headers["cache-control"]).toBe("no-store");
    expect(errorOf(missing)).toMatchObject({ code: "NOT_FOUND" });

    await seedPage({ slug: "hidden", live: false });
    const hidden = await getToken(app, "slug=hidden");
    expect(hidden.statusCode).toBe(404);
    expect(errorOf(hidden)).toMatchObject({ code: "NOT_FOUND" });

    for (const query of [
      "",
      "slug=",
      "slug=Not_Allowed",
      "slug=asha&draft=true",
      `slug=${"a".repeat(41)}`,
    ]) {
      const invalid = await getToken(app, query);
      expect(invalid.statusCode).toBe(400);
      expect(invalid.headers["cache-control"]).toBe("no-store");
      expect(errorOf(invalid)).toMatchObject({
        code: "VALIDATION_FAILED",
        message: "invalid query",
      });
    }
  });

  it("returns 503 when intake ports or the timing secret are missing", async () => {
    await seedPage({ slug: "asha" });
    const unwired = createHarness({ unwired: true });
    for (const response of [
      await getToken(unwired.app),
      await postJson(unwired.app, reportBody(nextSubmissionToken())),
    ]) {
      expect(response.statusCode).toBe(503);
      expect(response.headers["cache-control"]).toBe("no-store");
      expect(errorOf(response)).toMatchObject({
        code: "UPSTREAM_UNAVAILABLE",
      });
    }
    const formUnwired = await postForm(unwired.app, {
      slug: "asha",
      submissionToken: nextSubmissionToken(),
      category: "scam-spam",
      timingToken: validTimingToken(),
    });
    expect(formUnwired.statusCode).toBe(503);
    expect(formUnwired.headers["content-type"]).toBe(
      "text/html; charset=UTF-8",
    );

    const noSecret = createHarness({ timingSecret: "" });
    for (const response of [
      await getToken(noSecret.app),
      await postJson(noSecret.app, reportBody(nextSubmissionToken())),
    ]) {
      expect(response.statusCode).toBe(503);
      expect(errorOf(response)).toMatchObject({ code: "UPSTREAM_UNAVAILABLE" });
    }
  });
});

describe("POST /api/public/reports JSON intake", () => {
  it("accepts a 2000-character report against the current revision and stores its evidence and deterministic follow-up reference", async () => {
    const page = await seedPage({ slug: "asha" });
    const { app, limitCalls } = createHarness();
    const submissionToken = nextSubmissionToken();
    const details = "x".repeat(limits.abuseReports.detailsMaxChars);
    const res = await postJson(
      app,
      reportBody(submissionToken, {
        details,
        email: "reporter@example.com",
        revisionId: page.revisionId,
        target: { kind: "page" },
        reportedDestination: "https://evil.example/login",
      }),
    );
    expect(res.statusCode).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    const ack = publicReportAckSchema.parse(res.json());
    const expectedFollowUp = deriveHmacToken(
      SECRET,
      "abuse-report-follow-up",
      submissionToken,
    );
    expect(ack).toMatchObject({
      accepted: true,
      followUpRef: expectedFollowUp,
      revisionStatus: "verified",
      expiresAt: new Date(
        NOW_MS + limits.abuseReports.retentionReceiptDays * MS_PER_DAY,
      ).toISOString(),
    });
    expect(limitCalls).toStrictEqual([{ ip: DEFAULT_IP, nowMs: NOW_MS }]);

    const rows = await reportsForPage(page.pageId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: ack.reportId,
      caseId: ack.caseId,
      pageId: page.pageId,
      ownerUserId: page.userId,
      targetKind: "page",
      targetId: null,
      category: "scam-spam",
      details,
      reporterContact: "reporter@example.com",
      reportedDestination: "https://evil.example/login",
      revisionId: page.revisionId,
      revisionNumber: 2,
      revisionStatus: "verified",
      submissionTokenHash: sha256Hex(submissionToken),
      followUpReferenceHash: sha256Hex(expectedFollowUp),
    });
    expect(rows[0]?.expiresAt.toISOString()).toBe(ack.expiresAt);
  });

  it("rejects oversize details, bad email, unknown fields, invalid categories and malformed JSON without writing", async () => {
    const page = await seedPage({ slug: "asha" });
    const { app, limitCalls } = createHarness();
    const invalidBodies: Record<string, unknown>[] = [
      reportBody(nextSubmissionToken(), {
        details: "x".repeat(limits.abuseReports.detailsMaxChars + 1),
      }),
      reportBody(nextSubmissionToken(), { email: "not-an-email" }),
      reportBody(nextSubmissionToken(), { admin: true }),
      reportBody(nextSubmissionToken(), { category: "not-a-category" }),
      reportBody(nextSubmissionToken(), { submissionToken: "" }),
      reportBody(nextSubmissionToken(), { timingToken: "" }),
    ];
    for (const body of invalidBodies) {
      const res = await postJson(app, body);
      expect(res.statusCode).toBe(400);
      expect(res.headers["cache-control"]).toBe("no-store");
      expect(errorOf(res)).toMatchObject({
        code: "VALIDATION_FAILED",
        message: "invalid body",
      });
    }
    const malformed = await app.inject({
      method: "POST",
      url: routes.api.publicReports(),
      remoteAddress: DEFAULT_IP,
      headers: { "content-type": "application/json" },
      payload: "{not json",
    });
    expect(malformed.statusCode).toBe(400);
    expect(errorOf(malformed)).toMatchObject({ code: "VALIDATION_FAILED" });
    expect(limitCalls).toHaveLength(invalidBodies.length);
    expect(await reportsForPage(page.pageId)).toHaveLength(0);
  });

  it("enforces honeypot, timing token and Turnstile controls before page lookup", async () => {
    await seedPage({ slug: "asha" });
    const allow = createHarness();
    const honeypot = await postJson(
      allow.app,
      reportBody(nextSubmissionToken(), {
        slug: "missing",
        website: "https://spam.example",
      }),
    );
    expect(honeypot.statusCode).toBe(403);
    expect(errorOf(honeypot)).toMatchObject({ code: "FORBIDDEN" });

    const tooFresh = await postJson(
      allow.app,
      reportBody(nextSubmissionToken(), {
        slug: "missing",
        timingToken: issueTimingToken(SECRET, nowMs),
      }),
    );
    expect(tooFresh.statusCode).toBe(403);
    expect(errorOf(tooFresh)).toMatchObject({ code: "FORBIDDEN" });

    const expiredToken = issueTimingToken(
      SECRET,
      nowMs - defaults.timingToken.maxAgeSeconds * 1_000 - 1,
    );
    const expired = await postJson(
      allow.app,
      reportBody(nextSubmissionToken(), {
        slug: "missing",
        timingToken: expiredToken,
      }),
    );
    expect(expired.statusCode).toBe(403);

    const tampered = await postJson(
      allow.app,
      reportBody(nextSubmissionToken(), {
        timingToken: `${validTimingToken()}x`,
      }),
    );
    expect(tampered.statusCode).toBe(403);

    const missingPage = await postJson(
      allow.app,
      reportBody(nextSubmissionToken(), { slug: "missing" }),
    );
    expect(missingPage.statusCode).toBe(404);
    expect(errorOf(missingPage)).toMatchObject({ code: "NOT_FOUND" });

    const fetcher = vi.fn<TurnstileFetcher["post"]>();
    fetcher.mockResolvedValue({
      json: () => Promise.resolve({ success: true }),
    });
    const turnstile = createHarness({
      turnstileSecret: "turnstile-secret",
      turnstileFetcher: { post: fetcher },
    });
    const missingToken = await postJson(
      turnstile.app,
      reportBody(nextSubmissionToken()),
    );
    expect(missingToken.statusCode).toBe(403);
    expect(fetcher).not.toHaveBeenCalled();

    fetcher.mockResolvedValueOnce({
      json: () => Promise.resolve({ success: false }),
    });
    const rejected = await postJson(
      turnstile.app,
      reportBody(nextSubmissionToken(), { turnstileToken: "bad-token" }),
    );
    expect(rejected.statusCode).toBe(403);
    expect(errorOf(rejected)).toMatchObject({ code: "FORBIDDEN" });

    fetcher.mockRejectedValueOnce(new Error("turnstile down"));
    const networkFail = await postJson(
      turnstile.app,
      reportBody(nextSubmissionToken(), { turnstileToken: "net-token" }),
    );
    expect(networkFail.statusCode).toBe(503);
    expect(errorOf(networkFail)).toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
    });

    const passed = await postJson(
      turnstile.app,
      reportBody(nextSubmissionToken(), { turnstileToken: "good-token" }),
    );
    expect(passed.statusCode).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(3);
    const call = fetcher.mock.calls.at(-1);
    expect(call?.[0]).toBe(defaults.turnstile.verifyUrl);
    expect(call?.[1].timeout).toBe(defaults.turnstile.timeoutMs);
    expect(call?.[1].body.get("secret")).toBe("turnstile-secret");
    expect(call?.[1].body.get("response")).toBe("good-token");
    expect(call?.[1].body.get("remoteip")).toBe(DEFAULT_IP);
  });

  it("caps the receipt deadline at the creator deletion deadline", async () => {
    const page = await seedPage({ slug: "asha" });
    const deletionAt = new Date(NOW_MS + 5 * MS_PER_DAY);
    await db
      .update(schema.user)
      .set({
        deletionRequestedAt: new Date(NOW_MS),
        deletionScheduledFor: deletionAt,
      })
      .where(eq(schema.user.id, page.userId));
    const { app } = createHarness();
    const res = await postJson(app, reportBody(nextSubmissionToken()));
    expect(res.statusCode).toBe(200);
    expect(publicReportAckSchema.parse(res.json()).expiresAt).toBe(
      deletionAt.toISOString(),
    );
  });
});

describe("POST /api/public/reports form mode", () => {
  it("accepts urlencoded forms with empty optional fields dropped and returns a no-script HTML acknowledgement", async () => {
    const page = await seedPage({ slug: "asha" });
    const { app } = createHarness();
    const submissionToken = "form-token-1";
    const res = await postForm(app, {
      slug: "asha",
      submissionToken,
      category: "scam-spam",
      target: `link:${BLOCK_V2_LINK}`,
      details: "",
      email: "",
      website: "",
      "cf-turnstile-response": "",
      timingToken: validTimingToken(),
    });
    const followUp = deriveHmacToken(
      SECRET,
      "abuse-report-follow-up",
      submissionToken,
    );
    expect(res.statusCode).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["content-type"]).toBe("text/html; charset=UTF-8");
    expect(res.body).toContain("<!doctype html>");
    expect(res.body).toContain("<h1>Report received</h1>");
    expect(res.body).toContain("Keep this reference");
    expect(res.body).toContain(followUp);
    expect(res.body).not.toContain("<script");

    const rows = await reportsForPage(page.pageId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      targetKind: "link",
      targetId: BLOCK_V2_LINK,
      details: null,
      reporterContact: null,
      revisionStatus: "verified",
      followUpReferenceHash: sha256Hex(followUp),
    });

    const second = await postForm(app, {
      slug: "asha",
      submissionToken: "form-token-2",
      category: "harassment",
      target: `block:${BLOCK_V2_HEADER}`,
      timingToken: validTimingToken(),
    });
    expect(second.statusCode).toBe(200);
    const rowsAfter = await reportsForPage(page.pageId);
    expect(rowsAfter.find((row) => row.targetKind === "block")?.targetId).toBe(
      BLOCK_V2_HEADER,
    );
  });

  it("renders HTML error documents for validation, bot, missing-page and rate-limit failures", async () => {
    await seedPage({ slug: "asha" });
    const allow = createHarness();
    const invalid = await postForm(allow.app, {
      slug: "asha",
      submissionToken: nextSubmissionToken(),
      category: "nope",
      timingToken: validTimingToken(),
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.headers["content-type"]).toBe("text/html; charset=UTF-8");
    expect(invalid.headers["cache-control"]).toBe("no-store");
    expect(invalid.body).toContain("Report not sent");
    expect(invalid.body).toContain("Check the form and try again.");

    const bot = await postForm(allow.app, {
      slug: "missing",
      submissionToken: nextSubmissionToken(),
      category: "scam-spam",
      website: "spam",
      timingToken: validTimingToken(),
    });
    expect(bot.statusCode).toBe(403);
    expect(bot.body).toContain(
      "We could not verify this submission. Reload the form and try again.",
    );

    const missing = await postForm(allow.app, {
      slug: "missing",
      submissionToken: nextSubmissionToken(),
      category: "scam-spam",
      timingToken: validTimingToken(),
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.body).toContain("This page is not available for reporting.");

    const limited = createHarness({
      limit: () =>
        Promise.resolve({
          allowed: false,
          status: 429,
          code: "RATE_LIMITED",
          retryAfter: 42,
        }),
    });
    const formLimited = await postForm(limited.app, {
      slug: "asha",
      submissionToken: nextSubmissionToken(),
      category: "scam-spam",
      timingToken: validTimingToken(),
    });
    expect(formLimited.statusCode).toBe(429);
    expect(formLimited.headers["retry-after"]).toBe("42");
    expect(formLimited.body).toContain(
      "Too many attempts. Please try again in 42 seconds.",
    );
    const jsonLimited = await postJson(
      limited.app,
      reportBody(nextSubmissionToken()),
    );
    expect(jsonLimited.statusCode).toBe(429);
    expect(jsonLimited.headers["retry-after"]).toBe("42");
    expect(errorOf(jsonLimited)).toMatchObject({
      code: "RATE_LIMITED",
      message: "Too many requests",
      details: { retryAfter: 42 },
    });
  });
});

describe("POST /api/public/reports idempotency and follow-ups", () => {
  it("returns the identical acknowledgement for a retried submission token without creating another row", async () => {
    const page = await seedPage({ slug: "asha" });
    const { app, limitCalls } = createHarness();
    const submissionToken = "retry-token";
    const first = await postJson(
      app,
      reportBody(submissionToken, { details: "first details" }),
    );
    expect(first.statusCode).toBe(200);
    const ack = publicReportAckSchema.parse(first.json());

    const retry = await postJson(
      app,
      reportBody(submissionToken, {
        slug: "missing",
        category: "other",
        details: "changed details",
        website: "filled-honeypot",
        timingToken: "not-a-valid-timing-token",
      }),
    );
    expect(retry.statusCode).toBe(200);
    expect(retry.headers["cache-control"]).toBe("no-store");
    expect(publicReportAckSchema.parse(retry.json())).toStrictEqual(ack);
    expect(limitCalls).toHaveLength(2);
    const rows = await reportsForPage(page.pageId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.details).toBe("first details");
  });

  it("re-reads a stored acknowledgement when a concurrent submit throws", async () => {
    const page = await seedPage({ slug: "asha" });
    const submissionToken = "race-token";
    const normal = createHarness();
    const created = await postJson(
      normal.app,
      reportBody(submissionToken, { details: "race details" }),
    );
    expect(created.statusCode).toBe(200);
    const ack = publicReportAckSchema.parse(created.json());

    let lookups = 0;
    const raced = createHarness({
      port: {
        findAckByTokenHash: (tokenHash) => {
          lookups += 1;
          if (lookups === 1) {
            return Promise.resolve(undefined);
          }
          return findAbuseReportBySubmissionTokenHash(db, tokenHash);
        },
        submit: () => Promise.reject(new Error("duplicate key race")),
      },
    });
    const recovered = await postJson(
      raced.app,
      reportBody(submissionToken, { details: "race details" }),
    );
    expect(recovered.statusCode).toBe(200);
    expect(publicReportAckSchema.parse(recovered.json())).toStrictEqual(ack);
    expect(lookups).toBe(2);
    expect(await reportsForPage(page.pageId)).toHaveLength(1);

    const broken = createHarness({
      port: {
        findAckByTokenHash: () => Promise.resolve(undefined),
        submit: () => Promise.reject(new Error("unexpected failure")),
      },
    });
    const failed = await postJson(broken.app, reportBody("broken-token"));
    expect(failed.statusCode).toBe(500);
    expect(errorOf(failed)).toMatchObject({ code: "INTERNAL" });
  });

  it("appends a follow-up carrying the root reference to the same open case", async () => {
    const page = await seedPage({ slug: "asha" });
    const { app } = createHarness();
    const rootToken = "follow-root";
    const rootRes = await postJson(
      app,
      reportBody(rootToken, { details: "root evidence" }),
    );
    expect(rootRes.statusCode).toBe(200);
    const rootAck = publicReportAckSchema.parse(rootRes.json());

    const childToken = "follow-child";
    const childRes = await postJson(
      app,
      reportBody(childToken, {
        details: "more evidence",
        followUpRef: rootAck.followUpRef,
      }),
    );
    expect(childRes.statusCode).toBe(200);
    const childAck = publicReportAckSchema.parse(childRes.json());
    expect(childAck.caseId).toBe(rootAck.caseId);
    expect(childAck.reportId).not.toBe(rootAck.reportId);

    const rows = await reportsForPage(page.pageId);
    const child = rows.find((row) => row.id === childAck.reportId);
    expect(child).toMatchObject({
      followUpForReportId: rootAck.reportId,
      followUpReferenceHash: sha256Hex(childAck.followUpRef),
      caseId: rootAck.caseId,
    });
  });
});

describe("POST /api/public/reports revision and target validation", () => {
  it("validates targets against the current document and accepts older published revisions", async () => {
    const page = await seedPage({ slug: "asha" });
    const { app } = createHarness();

    const currentLink = await postJson(
      app,
      reportBody(nextSubmissionToken(), {
        target: { kind: "link", blockId: BLOCK_V2_LINK },
      }),
    );
    expect(currentLink.statusCode).toBe(200);
    expect(publicReportAckSchema.parse(currentLink.json()).revisionStatus).toBe(
      "verified",
    );

    const currentBlock = await postJson(
      app,
      reportBody(nextSubmissionToken(), {
        target: { kind: "block", blockId: BLOCK_V2_DIVIDER },
      }),
    );
    expect(currentBlock.statusCode).toBe(200);

    const oldLink = await postJson(
      app,
      reportBody(nextSubmissionToken(), {
        revisionId: page.oldRevisionId,
        target: { kind: "link", blockId: BLOCK_V1_LINK },
      }),
    );
    expect(oldLink.statusCode).toBe(200);
    const oldAck = publicReportAckSchema.parse(oldLink.json());
    expect(oldAck.revisionStatus).toBe("verified");
    const rows = await reportsForPage(page.pageId);
    const oldRow = rows.find((row) => row.id === oldAck.reportId);
    expect(oldRow).toMatchObject({
      revisionId: page.oldRevisionId,
      revisionNumber: 1,
      revisionStatus: "verified",
      targetKind: "link",
      targetId: BLOCK_V1_LINK,
    });

    const mismatches: Record<string, unknown>[] = [];
    mismatches.push(
      reportBody(nextSubmissionToken(), {
        target: { kind: "link", blockId: BLOCK_V2_HEADER },
      }),
    );
    mismatches.push(
      reportBody(nextSubmissionToken(), {
        target: { kind: "block", blockId: BLOCK_V2_LINK },
      }),
    );
    mismatches.push(
      reportBody(nextSubmissionToken(), {
        revisionId: page.oldRevisionId,
        target: { kind: "link", blockId: BLOCK_V2_LINK },
      }),
    );
    for (const body of mismatches) {
      const res = await postJson(app, body);
      expect(res.statusCode).toBe(400);
      expect(errorOf(res)).toMatchObject({
        code: "VALIDATION_FAILED",
        message: "target not in rendered revision",
      });
    }

    const malformedTarget = await postJson(
      app,
      reportBody(nextSubmissionToken(), {
        target: { kind: "link", blockId: "not-a-uuid" },
      }),
    );
    expect(malformedTarget.statusCode).toBe(400);
    expect(errorOf(malformedTarget)).toMatchObject({
      code: "VALIDATION_FAILED",
      message: "invalid body",
    });
  });

  it("falls back to a version-unknown whole-page report only for an unknown revision", async () => {
    const page = await seedPage({ slug: "asha" });
    const { app } = createHarness();

    const fallback = await postJson(
      app,
      reportBody(nextSubmissionToken(), {
        revisionId: UNKNOWN_REVISION,
        target: { kind: "page" },
      }),
    );
    expect(fallback.statusCode).toBe(200);
    const ack = publicReportAckSchema.parse(fallback.json());
    expect(ack.revisionStatus).toBe("unknown");
    const rows = await reportsForPage(page.pageId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: ack.reportId,
      revisionId: null,
      revisionNumber: null,
      revisionStatus: "unknown",
      targetKind: "page",
      targetId: null,
    });

    const unknownLink = await postJson(
      app,
      reportBody(nextSubmissionToken(), {
        revisionId: UNKNOWN_REVISION,
        target: { kind: "link", blockId: BLOCK_V2_LINK },
      }),
    );
    expect(unknownLink.statusCode).toBe(400);
    expect(errorOf(unknownLink)).toMatchObject({
      code: "VALIDATION_FAILED",
      message: "unverifiable revision target",
    });
    expect(await reportsForPage(page.pageId)).toHaveLength(1);
  });
});

describe("POST /api/public/reports rate limiting and fail-open", () => {
  it("limits five attempts per trusted IP rolling hour before parsing and uses the single trusted proxy hop", async () => {
    await seedPage({ slug: "asha" });
    const hits = new Map<string, number[]>();
    const keys: string[] = [];
    const check: LimiterCheck = (key) => {
      keys.push(key);
      const stamps = (hits.get(key) ?? []).filter(
        (stamp) =>
          nowMs - stamp < limits.abuseReports.rate.windowSeconds * 1_000,
      );
      const allowed = stamps.length < limits.abuseReports.rate.perIp;
      if (allowed) {
        stamps.push(nowMs);
      }
      hits.set(key, stamps);
      return Promise.resolve({
        success: allowed,
        reset: nowMs + limits.abuseReports.rate.windowSeconds * 1_000,
      });
    };
    const limit = createReportLimiter({
      check,
      salt: "rate-salt",
      telemetry: {
        captureException: vi.fn(),
        warnThrottled: vi.fn(),
      },
    });
    const { app } = createHarness({ limit });

    for (
      let attempt = 0;
      attempt < limits.abuseReports.rate.perIp;
      attempt += 1
    ) {
      const res = await postJson(app, { invalid: true });
      expect(res.statusCode).toBe(400);
    }
    const limited = await postJson(app, { invalid: true });
    expect(limited.statusCode).toBe(429);
    expect(limited.headers["cache-control"]).toBe("no-store");
    expect(limited.headers["retry-after"]).toBe("3600");
    expect(limited.headers["x-ratelimit-limit"]).toBeUndefined();
    expect(errorOf(limited)).toMatchObject({
      code: "RATE_LIMITED",
      details: { retryAfter: 3600 },
    });
    const expectedKey = buildRateLimitKey({
      route: routes.api.publicReports(),
      identity: DEFAULT_IP,
      salt: "rate-salt",
    });
    expect(keys).toHaveLength(6);
    expect(new Set(keys)).toStrictEqual(new Set([expectedKey]));
    expect(expectedKey).not.toContain(DEFAULT_IP);

    const otherIp = await postJson(app, { invalid: true }, {}, "203.0.113.6");
    expect(otherIp.statusCode).toBe(400);

    nowMs += limits.abuseReports.rate.windowSeconds * 1_000;
    const afterWindow = await postJson(app, { invalid: true });
    expect(afterWindow.statusCode).toBe(400);

    const captured = createHarness();
    const proxied = await postJson(
      captured.app,
      { invalid: true },
      { "x-forwarded-for": "203.0.113.9, 198.51.100.7" },
      "10.0.0.1",
    );
    expect(proxied.statusCode).toBe(400);
    expect(captured.limitCalls).toStrictEqual([
      { ip: "198.51.100.7", nowMs: NOW_MS },
    ]);
    const spoofed = await postJson(
      captured.app,
      { invalid: true },
      { "x-forwarded-for": "198.51.100.7" },
      "8.8.8.8",
    );
    expect(spoofed.statusCode).toBe(400);
    expect(captured.limitCalls[1]).toStrictEqual({
      ip: "8.8.8.8",
      nowMs: NOW_MS,
    });
  });

  it("fails open and logs a warning when the limiter throws", async () => {
    const page = await seedPage({ slug: "asha" });
    const warn = vi.fn();
    const info = vi.fn();
    const spyLogger: FastifyBaseLogger = {
      level: "info",
      fatal: vi.fn(),
      error: vi.fn(),
      warn,
      info,
      debug: vi.fn(),
      trace: vi.fn(),
      silent: vi.fn(),
      child: () => spyLogger,
    };
    const { app } = createHarness({
      limit: () => Promise.reject(new Error("limiter unavailable")),
      loggerInstance: spyLogger,
    });
    const res = await postJson(app, reportBody(nextSubmissionToken()));
    expect(res.statusCode).toBe(200);
    expect(await reportsForPage(page.pageId)).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "public_reports.rate_limit_unavailable",
        error: "limiter unavailable",
      }),
    );
  });
});
