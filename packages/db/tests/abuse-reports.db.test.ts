/**
 * Real Postgres 18 contract for T07.06 visitor reports and moderation
 * (D191/D192, D105, D84): anonymous submission acknowledgements with retry
 * idempotency, append-only follow-up grouping, deadline scrubbing, operator
 * audited review/enforcement, merging, reopening, D192 owner erasure, the
 * expiry purge job and the public reportable-page lookup.
 */
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  claimInitialPageSlug,
  claimExpiredDeletions,
  eraseAbuseCase,
  eraseAbuseReportsForOwner,
  findAbuseReportBySubmissionTokenHash,
  findPublishedPageBySlug,
  findPublishedRevisionForReport,
  findReportablePageBySlug,
  findShortLinkForRedirectByCode,
  hardDeleteClaimedUser,
  listAbuseCasesForOperator,
  mergeAbuseCases,
  purgeExpiredAbuseReports,
  requestAccountDeletion,
  reopenAbuseCase,
  resolveAbuseCase,
  schema,
  scrubExpiredAbuseReports,
  submitAbuseReport,
  type AbuseSubmissionInput,
} from "../index";
import { authSchema } from "../auth-schema";
import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

const NOW = new Date("2026-12-20T10:00:00.000Z");
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const BLOCK_A = "01980800-0000-7000-8000-000000000001";
const BLOCK_B = "01980800-0000-7000-8000-000000000002";
const BLOCK_C = "01980800-0000-7000-8000-000000000003";

const DOCUMENT_V1 = {
  schemaVersion: 1,
  profile: { displayName: "Asha" },
  blocks: [
    {
      id: BLOCK_A,
      type: "link",
      placement: {},
      visibility: { hidden: false, pinned: false },
      data: { title: "Site", destination: "https://asha.example/a" },
    },
    {
      id: BLOCK_B,
      type: "header",
      placement: {},
      visibility: { hidden: false, pinned: false },
      data: { text: "Hello" },
    },
  ],
};
const DOCUMENT_V2 = {
  ...DOCUMENT_V1,
  profile: { displayName: "Asha v2" },
};

function addMs(base: Date, ms: number): Date {
  return new Date(base.getTime() + ms);
}

async function insertUser(email: string): Promise<string> {
  const [user] = await db
    .insert(authSchema.user)
    .values({ email, name: "Asha" })
    .returning({ id: authSchema.user.id });
  if (user === undefined) {
    throw new Error("Expected inserted user");
  }
  return user.id;
}

interface SeededPage {
  readonly userId: string;
  readonly pageId: string;
  readonly revisionId: string;
  readonly oldRevisionId: string;
}

async function seedPage(options: {
  readonly email: string;
  readonly slug: string;
  readonly live?: boolean;
  readonly oldStatus?: "published" | "queued" | "superseded";
}): Promise<SeededPage> {
  const userId = await insertUser(options.email);
  const claim = await claimInitialPageSlug(db, {
    userId,
    slug: options.slug,
    now: NOW,
  });
  if (!claim.ok) {
    throw new Error(`Expected slug claim to succeed: ${options.slug}`);
  }
  const [oldRevision] = await db
    .insert(schema.pageRevisions)
    .values({
      pageId: claim.pageId,
      userId,
      revisionNumber: 1,
      document: DOCUMENT_V1,
      contentHash: "sha256:1",
      createdAt: new Date("2026-12-18T10:00:00.000Z"),
    })
    .returning({ id: schema.pageRevisions.id });
  const [revision] = await db
    .insert(schema.pageRevisions)
    .values({
      pageId: claim.pageId,
      userId,
      revisionNumber: 2,
      document: DOCUMENT_V2,
      contentHash: "sha256:2",
      createdAt: new Date("2026-12-19T10:00:00.000Z"),
    })
    .returning({ id: schema.pageRevisions.id });
  if (oldRevision === undefined || revision === undefined) {
    throw new Error("Expected inserted revisions");
  }
  await db.insert(schema.pagePublications).values([
    {
      pageId: claim.pageId,
      userId,
      revisionId: oldRevision.id,
      revisionNumber: 1,
      status: options.oldStatus ?? "published",
      completedAt: new Date("2026-12-18T10:05:00.000Z"),
      createdAt: new Date("2026-12-18T10:00:00.000Z"),
      updatedAt: new Date("2026-12-18T10:05:00.000Z"),
    },
    {
      pageId: claim.pageId,
      userId,
      revisionId: revision.id,
      revisionNumber: 2,
      status: "published",
      completedAt: new Date("2026-12-19T10:05:00.000Z"),
      createdAt: new Date("2026-12-19T10:00:00.000Z"),
      updatedAt: new Date("2026-12-19T10:05:00.000Z"),
    },
  ]);
  if (options.live !== false) {
    await db
      .update(schema.pages)
      .set({
        status: "live",
        publishedVersionId: revision.id,
        publishedAt: new Date("2026-12-19T10:05:00.000Z"),
        title: "Private title",
      })
      .where(eq(schema.pages.id, claim.pageId));
  }
  return {
    userId,
    pageId: claim.pageId,
    revisionId: revision.id,
    oldRevisionId: oldRevision.id,
  };
}

async function insertShortLink(
  page: SeededPage,
  blockId: string,
  code: string,
  status: "active" | "disabled" = "active",
): Promise<string> {
  const [link] = await db
    .insert(schema.shortLink)
    .values({
      userId: page.userId,
      pageId: page.pageId,
      blockId,
      code,
      targetUrl: `https://asha.example/${code}`,
      status,
    })
    .returning({ id: schema.shortLink.id });
  if (link === undefined) {
    throw new Error("Expected inserted short link");
  }
  return link.id;
}

function submission(
  page: SeededPage,
  overrides: Partial<AbuseSubmissionInput> = {},
): AbuseSubmissionInput {
  return {
    pageId: page.pageId,
    ownerUserId: page.userId,
    targetKind: "page",
    targetId: null,
    category: "phishing-malware",
    details: "Looks like a phishing page",
    reporterContact: "reporter@example.com",
    submissionTokenHash: `token-${Math.random().toString(36).slice(2)}`,
    followUpReferenceHash: `follow-${Math.random().toString(36).slice(2)}`,
    revisionId: page.revisionId,
    revisionNumber: 2,
    revisionStatus: "verified",
    reportedDestination: "https://evil.example/login",
    now: NOW,
    ...overrides,
  };
}

async function reportRows(pageId: string) {
  const rows = await db
    .select()
    .from(schema.abuseReports)
    .where(eq(schema.abuseReports.pageId, pageId));
  return rows;
}

async function allReports() {
  return db.select().from(schema.abuseReports);
}

async function totalsRows() {
  return db.select().from(schema.abuseReportTotals);
}

async function decisionRows() {
  return db.select().from(schema.abuseReportDecisions);
}

async function caseRow(caseId: string) {
  const [row] = await db
    .select()
    .from(schema.abuseCases)
    .where(eq(schema.abuseCases.id, caseId));
  return row;
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});
afterAll(async () => {
  await pool.end();
});

describe("submitAbuseReport on Postgres 18", () => {
  it("creates a case and acknowledgement, expires at 90 days, and retries return the same ack without incrementing totals", async () => {
    const page = await seedPage({ email: "asha@example.com", slug: "asha" });
    const input = submission(page, {
      submissionTokenHash: "token-1",
      followUpReferenceHash: "follow-1",
    });

    const created = await submitAbuseReport(db, input);
    expect(created.kind).toBe("created");
    expect(created.expiresAt).toStrictEqual(addMs(NOW, 90 * MS_PER_DAY));
    expect(created.revisionStatus).toBe("verified");
    const [row] = await reportRows(page.pageId);
    expect(row).toMatchObject({
      caseId: created.caseId,
      details: input.details,
      reporterContact: input.reporterContact,
      reportedDestination: input.reportedDestination,
      submissionTokenHash: "token-1",
      followUpReferenceHash: "follow-1",
      followUpForReportId: null,
      revisionStatus: "verified",
      revisionNumber: 2,
    });
    expect(await totalsRows()).toStrictEqual([
      {
        day: "2026-12-20",
        category: "phishing-malware",
        targetKind: "page",
        submissionKind: "report",
        submitted: 1,
        resolved: 0,
      },
    ]);

    const retry = await submitAbuseReport(db, {
      ...input,
      details: "changed retry payload",
      now: addMs(NOW, MS_PER_HOUR),
    });
    expect(retry).toStrictEqual({ ...created, kind: "existing" });
    expect(await reportRows(page.pageId)).toHaveLength(1);
    expect(await totalsRows()).toHaveLength(1);
    expect((await totalsRows())[0]?.submitted).toBe(1);

    const stored = await findAbuseReportBySubmissionTokenHash(db, "token-1");
    expect(stored).toMatchObject({
      reportId: created.reportId,
      caseId: created.caseId,
      expiresAt: created.expiresAt,
    });
  });

  it("caps receipt expiry at the creator hard-deletion deadline and serializes concurrent retries", async () => {
    const page = await seedPage({ email: "cap@example.com", slug: "cap" });
    const deadline = addMs(NOW, 7 * MS_PER_DAY);
    const capped = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "token-cap",
        creatorDeletionDeadline: deadline,
      }),
    );
    expect(capped.expiresAt).toStrictEqual(deadline);

    const later = addMs(NOW, 200 * MS_PER_DAY);
    const uncapped = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "token-late",
        creatorDeletionDeadline: later,
        now: addMs(NOW, MS_PER_DAY),
        followUpReferenceHash: "follow-late",
      }),
    );
    expect(uncapped.expiresAt).toStrictEqual(
      addMs(addMs(NOW, MS_PER_DAY), 90 * MS_PER_DAY),
    );

    const input = submission(page, {
      submissionTokenHash: "token-race",
      followUpReferenceHash: "follow-race",
    });
    const results = await Promise.all([
      submitAbuseReport(db, input),
      submitAbuseReport(db, input),
      submitAbuseReport(db, input),
    ]);
    expect(results.filter((result) => result.kind === "created")).toHaveLength(
      1,
    );
    expect(results.filter((result) => result.kind === "existing")).toHaveLength(
      2,
    );
    const raceRows = (await reportRows(page.pageId)).filter(
      (row) => row.submissionTokenHash === "token-race",
    );
    expect(raceRows).toHaveLength(1);
    const reportTotals = await totalsRows();
    const submittedTotal = reportTotals
      .filter((row) => row.submissionKind === "report")
      .reduce((sum, row) => sum + row.submitted, 0);
    expect(submittedTotal).toBe(3);
  });

  it("groups append-only follow-ups into the open unresolved case within 24 hours and creates a new case otherwise", async () => {
    const page = await seedPage({ email: "group@example.com", slug: "group" });
    const root = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "root-token",
        followUpReferenceHash: "root-ref",
        now: NOW,
      }),
    );
    const followUp = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "follow-token",
        followUpReferenceHash: "follow-ref",
        providedFollowUpReferenceHash: "root-ref",
        details: "More evidence",
        now: addMs(NOW, 23 * MS_PER_HOUR),
      }),
    );
    expect(followUp.kind).toBe("created");
    expect(followUp.caseId).toBe(root.caseId);
    expect(followUp.reportId).not.toBe(root.reportId);
    expect(followUp.expiresAt).toStrictEqual(
      addMs(addMs(NOW, 23 * MS_PER_HOUR), 90 * MS_PER_DAY),
    );
    const followRows = (await reportRows(page.pageId)).filter(
      (row) => row.id === followUp.reportId,
    );
    expect(followRows[0]).toMatchObject({
      caseId: root.caseId,
      followUpForReportId: root.reportId,
    });
    const totals = await totalsRows();
    expect(
      totals.find((row) => row.submissionKind === "report")?.submitted,
    ).toBe(1);
    expect(
      totals.find((row) => row.submissionKind === "follow_up")?.submitted,
    ).toBe(1);

    // After the 24-hour window the same reference starts a new case.
    const late = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "late-token",
        followUpReferenceHash: "late-ref",
        providedFollowUpReferenceHash: "root-ref",
        now: addMs(NOW, 24 * MS_PER_HOUR + 1),
      }),
    );
    expect(late.caseId).not.toBe(root.caseId);

    // A different target never groups even within the window.
    const otherTarget = await submitAbuseReport(
      db,
      submission(page, {
        targetKind: "block",
        targetId: BLOCK_A,
        submissionTokenHash: "other-target-token",
        followUpReferenceHash: "other-target-ref",
        providedFollowUpReferenceHash: "root-ref",
        now: addMs(NOW, MS_PER_HOUR),
      }),
    );
    expect(otherTarget.caseId).not.toBe(root.caseId);
    // A target report without a valid reference creates its own case.
    const noReference = await submitAbuseReport(
      db,
      submission(page, {
        targetKind: "link",
        targetId: BLOCK_A,
        submissionTokenHash: "no-ref-token",
        followUpReferenceHash: "no-ref",
        now: addMs(NOW, MS_PER_HOUR),
      }),
    );
    expect(noReference.caseId).not.toBe(root.caseId);
  });

  it("does not group follow-ups after the root case resolves or is erased", async () => {
    const page = await seedPage({
      email: "resolved@example.com",
      slug: "resolved",
    });
    const operatorId = await insertUser("operator@example.com");
    const root = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "root-token",
        followUpReferenceHash: "root-ref",
      }),
    );
    await resolveAbuseCase(db, {
      caseId: root.caseId,
      actorUserId: operatorId,
      decision: "no_action",
      reason: "Reviewed and found no violation",
      now: addMs(NOW, MS_PER_HOUR),
    });
    const afterResolve = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "post-resolve-token",
        followUpReferenceHash: "post-resolve-ref",
        providedFollowUpReferenceHash: "root-ref",
        now: addMs(NOW, 2 * MS_PER_HOUR),
      }),
    );
    expect(afterResolve.caseId).not.toBe(root.caseId);

    const erased = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "erased-root-token",
        followUpReferenceHash: "erased-root-ref",
        now: addMs(NOW, 3 * MS_PER_HOUR),
      }),
    );
    await eraseAbuseCase(db, {
      caseId: erased.caseId,
      actorUserId: operatorId,
      reason: "D192 erasure",
      now: addMs(NOW, 4 * MS_PER_HOUR),
    });
    const afterErase = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "post-erase-token",
        followUpReferenceHash: "post-erase-ref",
        providedFollowUpReferenceHash: "erased-root-ref",
        now: addMs(NOW, 5 * MS_PER_HOUR),
      }),
    );
    expect(afterErase.caseId).not.toBe(erased.caseId);
  });
});

describe("moderation review, enforcement, reopen and merge", () => {
  it("disables only the reported block link, records audited decisions and never extends deadlines on resolution or reopen", async () => {
    const page = await seedPage({ email: "block@example.com", slug: "block" });
    const operatorId = await insertUser("operator@example.com");
    const linkA = await insertShortLink(page, BLOCK_A, "aaaaaaaa");
    const linkB = await insertShortLink(page, BLOCK_B, "bbbbbbbb");
    await insertShortLink(page, BLOCK_C, "cccccccc", "disabled");
    const submitted = await submitAbuseReport(
      db,
      submission(page, {
        targetKind: "link",
        targetId: BLOCK_A,
        category: "scam-spam",
        submissionTokenHash: "block-token",
        followUpReferenceHash: "block-ref",
      }),
    );
    const resolveAt = addMs(NOW, 10 * MS_PER_DAY);
    const resolved = await resolveAbuseCase(db, {
      caseId: submitted.caseId,
      actorUserId: operatorId,
      decision: "link_disabled",
      reason: "Confirmed malicious destination",
      now: resolveAt,
    });
    expect(resolved).toStrictEqual({
      caseId: submitted.caseId,
      outcome: "link_disabled",
      resolvedAt: resolveAt,
      pageId: page.pageId,
      pageSlug: "block",
      disabledLinkCount: 1,
      pageSuspended: false,
    });
    const [rowA] = await db
      .select()
      .from(schema.shortLink)
      .where(eq(schema.shortLink.id, linkA));
    const [rowB] = await db
      .select()
      .from(schema.shortLink)
      .where(eq(schema.shortLink.id, linkB));
    expect(rowA?.status).toBe("disabled");
    expect(rowB?.status).toBe("active");

    const resolvedCase = await caseRow(submitted.caseId);
    expect(resolvedCase).toMatchObject({
      status: "resolved",
      outcome: "link_disabled",
      resolvedByUserId: operatorId,
      resolutionReason: "Confirmed malicious destination",
      resolvedAt: resolveAt,
    });
    const decisions = await decisionRows();
    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({
      caseId: submitted.caseId,
      actorUserId: operatorId,
      decision: "link_disabled",
      reason: "Confirmed malicious destination",
      decidedAt: resolveAt,
    });
    // Resolution caps submission expiry at 30 days from resolution.
    const [resolvedRow] = (await reportRows(page.pageId)).filter(
      (row) => row.id === submitted.reportId,
    );
    expect(resolvedRow?.resolvedAt).toStrictEqual(resolveAt);
    expect(resolvedRow?.expiresAt).toStrictEqual(
      addMs(resolveAt, 30 * MS_PER_DAY),
    );
    const resolvedTotals = await totalsRows();
    const resolvedTotal = (rows: typeof resolvedTotals) =>
      rows
        .filter((tot) => tot.submissionKind === "report")
        .reduce((sum, tot) => sum + tot.resolved, 0);
    expect(resolvedTotal(resolvedTotals)).toBe(1);

    // Reopen preserves the deadline and records an audit row; resolving again
    // does not increment the resolved total a second time.
    const reopened = await reopenAbuseCase(db, {
      caseId: submitted.caseId,
      actorUserId: operatorId,
      reason: "Creator appealed with new context",
      now: addMs(resolveAt, MS_PER_DAY),
    });
    expect(reopened).toStrictEqual({
      caseId: submitted.caseId,
      reopened: true,
    });
    const reopenedCase = await caseRow(submitted.caseId);
    expect(reopenedCase).toMatchObject({
      status: "open",
      outcome: null,
      resolvedAt: null,
      resolvedByUserId: null,
      resolutionReason: null,
    });
    const [reopenedRow] = (await reportRows(page.pageId)).filter(
      (row) => row.id === submitted.reportId,
    );
    expect(reopenedRow?.expiresAt).toStrictEqual(
      addMs(resolveAt, 30 * MS_PER_DAY),
    );
    await resolveAbuseCase(db, {
      caseId: submitted.caseId,
      actorUserId: operatorId,
      decision: "no_action",
      reason: "Dismissed on appeal",
      now: addMs(resolveAt, 2 * MS_PER_DAY),
    });
    const afterSecond = await totalsRows();
    expect(resolvedTotal(afterSecond)).toBe(1);
    const allDecisions = await decisionRows();
    expect(allDecisions.map((d) => d.decision)).toEqual([
      "link_disabled",
      "reopened",
      "no_action",
    ]);
  });

  it("suspends the page, hides it from public reads and redirects, and refuses invalid state transitions", async () => {
    const page = await seedPage({
      email: "suspend@example.com",
      slug: "suspend",
    });
    const operatorId = await insertUser("operator@example.com");
    await insertShortLink(page, BLOCK_A, "dddddddd");
    const submitted = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "suspend-token",
        followUpReferenceHash: "suspend-ref",
      }),
    );
    const resolved = await resolveAbuseCase(db, {
      caseId: submitted.caseId,
      actorUserId: operatorId,
      decision: "page_suspended",
      reason: "Confirmed prohibited content",
      now: addMs(NOW, MS_PER_HOUR),
    });
    expect(resolved.pageSuspended).toBe(true);
    expect(resolved.disabledLinkCount).toBe(0);
    const suspensions = await db.select().from(schema.pageSuspensions);
    expect(suspensions).toHaveLength(1);
    expect(suspensions[0]).toMatchObject({
      pageId: page.pageId,
      suspendedByUserId: operatorId,
      reason: "Confirmed prohibited content",
      liftedAt: null,
    });
    expect(await findPublishedPageBySlug(db, "suspend")).toBeUndefined();
    expect(await findReportablePageBySlug(db, "suspend")).toBeUndefined();
    const redirect = await findShortLinkForRedirectByCode(db, "dddddddd");
    expect(redirect).toMatchObject({
      status: "active",
      pageSuspended: true,
    });

    await expect(
      resolveAbuseCase(db, {
        caseId: submitted.caseId,
        actorUserId: operatorId,
        decision: "no_action",
        reason: "Second decision",
        now: addMs(NOW, 2 * MS_PER_HOUR),
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const reopen = (now: Date) =>
      reopenAbuseCase(db, {
        caseId: submitted.caseId,
        actorUserId: operatorId,
        reason: "Operator reopened for further review",
        now,
      });
    await expect(reopen(addMs(NOW, 2 * MS_PER_HOUR))).resolves.toMatchObject({
      reopened: true,
    });
    await expect(reopen(addMs(NOW, 3 * MS_PER_HOUR))).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await expect(
      resolveAbuseCase(db, {
        caseId: "01980800-0000-7000-8000-0000000000ff",
        actorUserId: operatorId,
        decision: "no_action",
        reason: "Missing",
        now: addMs(NOW, 2 * MS_PER_HOUR),
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Page-wide link_disabled disables every active link for the page.
    const page2 = await seedPage({ email: "all@example.com", slug: "all" });
    await insertShortLink(page2, BLOCK_A, "eeeeeeee");
    await insertShortLink(page2, BLOCK_B, "ffffffff");
    const pageCase = await submitAbuseReport(
      db,
      submission(page2, {
        submissionTokenHash: "all-token",
        followUpReferenceHash: "all-ref",
      }),
    );
    const pageResolved = await resolveAbuseCase(db, {
      caseId: pageCase.caseId,
      actorUserId: operatorId,
      decision: "link_disabled",
      reason: "Disable all links",
      now: addMs(NOW, MS_PER_HOUR),
    });
    expect(pageResolved.disabledLinkCount).toBe(2);
  });

  it("auditably merges cases while preserving evidence, deadlines and follow-up grouping", async () => {
    const pageA = await seedPage({ email: "a@example.com", slug: "page-a" });
    const pageB = await seedPage({ email: "b@example.com", slug: "page-b" });
    const operatorId = await insertUser("operator@example.com");
    const source = await submitAbuseReport(
      db,
      submission(pageB, {
        details: "Source evidence",
        reporterContact: "source@example.com",
        submissionTokenHash: "source-token",
        followUpReferenceHash: "source-ref",
      }),
    );
    const target = await submitAbuseReport(
      db,
      submission(pageA, {
        details: "Target evidence",
        reporterContact: "target@example.com",
        submissionTokenHash: "target-token",
        followUpReferenceHash: "target-ref",
      }),
    );
    const before = await reportRows(pageB.pageId);
    const merged = await mergeAbuseCases(db, {
      sourceCaseId: source.caseId,
      targetCaseId: target.caseId,
      reason: "Same operator campaign",
      actorUserId: operatorId,
      now: addMs(NOW, MS_PER_HOUR),
    });
    expect(merged).toStrictEqual({ merged: true, movedCount: 1 });
    const sourceCase = await caseRow(source.caseId);
    expect(sourceCase).toMatchObject({
      status: "merged",
      mergedIntoCaseId: target.caseId,
      pageId: pageB.pageId,
      ownerUserId: pageB.userId,
    });
    expect(await reportRows(pageB.pageId)).toEqual(before);
    const decisions = await decisionRows();
    expect(decisions[0]).toMatchObject({
      caseId: source.caseId,
      actorUserId: operatorId,
      decision: "merged",
      reason: "Same operator campaign",
    });

    // A follow-up carrying the merged source's reference attaches to the live
    // target root case, not the now-merged source case.
    const followUp = await submitAbuseReport(
      db,
      submission(pageB, {
        submissionTokenHash: "merged-follow-token",
        followUpReferenceHash: "merged-follow-ref",
        providedFollowUpReferenceHash: "source-ref",
        now: addMs(NOW, 2 * MS_PER_HOUR),
      }),
    );
    expect(followUp.caseId).toBe(target.caseId);

    // Operator queue shows only the root with grouped children/submissions.
    const cases = await listAbuseCasesForOperator(db, {
      now: addMs(NOW, 3 * MS_PER_HOUR),
    });
    expect(cases).toHaveLength(1);
    expect(cases[0]).toMatchObject({
      id: target.caseId,
      mergedCaseIds: [source.caseId],
    });
    expect(cases[0]?.submissions).toHaveLength(3);
    expect(cases[0]?.decisions).toHaveLength(1);
    const openOnly = await listAbuseCasesForOperator(db, {
      status: "resolved",
      now: addMs(NOW, 3 * MS_PER_HOUR),
    });
    expect(openOnly).toHaveLength(0);

    await expect(
      mergeAbuseCases(db, {
        sourceCaseId: target.caseId,
        targetCaseId: target.caseId,
        reason: "Self",
        actorUserId: operatorId,
        now: addMs(NOW, 4 * MS_PER_HOUR),
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await expect(
      mergeAbuseCases(db, {
        sourceCaseId: source.caseId,
        targetCaseId: target.caseId,
        reason: "Merged source is closed",
        actorUserId: operatorId,
        now: addMs(NOW, 4 * MS_PER_HOUR),
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      mergeAbuseCases(db, {
        sourceCaseId: target.caseId,
        targetCaseId: "01980800-0000-7000-8000-0000000000ff",
        reason: "Missing target",
        actorUserId: operatorId,
        now: addMs(NOW, 4 * MS_PER_HOUR),
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("deadline expiry, D192 erasure and owner hard deletion", () => {
  it("scrubs expired submissions at their own deadline and anonymizes the case only when all reports are scrubbed", async () => {
    const page = await seedPage({
      email: "expire@example.com",
      slug: "expire",
    });
    const root = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "expire-root",
        followUpReferenceHash: "expire-root-ref",
        now: NOW,
      }),
    );
    const followUp = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "expire-follow",
        followUpReferenceHash: "expire-follow-ref",
        providedFollowUpReferenceHash: "expire-root-ref",
        now: addMs(NOW, MS_PER_HOUR),
      }),
    );
    expect(followUp.caseId).toBe(root.caseId);
    expect(followUp.expiresAt).toStrictEqual(
      addMs(addMs(NOW, MS_PER_HOUR), 90 * MS_PER_DAY),
    );
    const firstExpiry = addMs(NOW, 90 * MS_PER_DAY);
    // One second before expiry nothing is scrubbed; retry/merge-style reads
    // never extend the stored deadline.
    expect(
      await purgeExpiredAbuseReports(db, addMs(firstExpiry, -1000)),
    ).toStrictEqual({ redactedCount: 0 });
    const purged = await purgeExpiredAbuseReports(db, firstExpiry);
    expect(purged).toStrictEqual({ redactedCount: 1 });
    const rows = await allReports();
    const scrubbed = rows.find((row) => row.id === root.reportId);
    const untouched = rows.find((row) => row.id === followUp.reportId);
    expect(scrubbed).toMatchObject({
      details: null,
      reporterContact: null,
      reportedDestination: null,
      submissionTokenHash: null,
      followUpReferenceHash: null,
      followUpForReportId: null,
      pageId: null,
      ownerUserId: null,
      revisionId: null,
      targetId: null,
      revisionStatus: "unknown",
    });
    expect(scrubbed?.scrubbedAt).toBeInstanceOf(Date);
    expect(untouched?.details).toBe("Looks like a phishing page");
    expect(untouched?.scrubbedAt).toBeNull();
    // Case retains its identifying metadata while one report is still live.
    const liveCase = await caseRow(root.caseId);
    expect(liveCase?.pageId).toBe(page.pageId);
    expect(liveCase?.scrubbedAt).toBeNull();
    expect(liveCase?.erasedAt).toBeNull();

    const second = await scrubExpiredAbuseReports(db, followUp.expiresAt);
    expect(second).toStrictEqual({ scrubbedCount: 1 });
    expect(
      await scrubExpiredAbuseReports(db, followUp.expiresAt),
    ).toStrictEqual({ scrubbedCount: 0 });
    const scrubbedCase = await caseRow(root.caseId);
    expect(scrubbedCase).toMatchObject({
      pageId: null,
      ownerUserId: null,
      targetId: null,
      erasedAt: null,
    });
    expect(scrubbedCase?.scrubbedAt).toBeInstanceOf(Date);
    // Non-identifying operational totals survive scrubbing.
    expect(await totalsRows()).toHaveLength(2);
  });

  it("erases an open case and its merged children with no identifying evidence or audit case copies", async () => {
    const pageA = await seedPage({
      email: "erase-a@example.com",
      slug: "erase-a",
    });
    const pageB = await seedPage({
      email: "erase-b@example.com",
      slug: "erase-b",
    });
    const operatorId = await insertUser("operator@example.com");
    const root = await submitAbuseReport(
      db,
      submission(pageA, {
        submissionTokenHash: "erase-root",
        followUpReferenceHash: "erase-root-ref",
      }),
    );
    const child = await submitAbuseReport(
      db,
      submission(pageB, {
        details: "Child evidence",
        reporterContact: "child@example.com",
        submissionTokenHash: "erase-child",
        followUpReferenceHash: "erase-child-ref",
      }),
    );
    await mergeAbuseCases(db, {
      sourceCaseId: child.caseId,
      targetCaseId: root.caseId,
      reason: "Merge before erasure",
      actorUserId: operatorId,
      now: addMs(NOW, MS_PER_HOUR),
    });
    await eraseAbuseCase(db, {
      caseId: root.caseId,
      actorUserId: operatorId,
      reason: "D192 erasure request",
      now: addMs(NOW, 2 * MS_PER_HOUR),
    });

    const rows = await db.select().from(schema.abuseReports);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toMatchObject({
        pageId: null,
        ownerUserId: null,
        revisionId: null,
        revisionNumber: null,
        revisionStatus: "unknown",
        targetId: null,
        details: null,
        reporterContact: null,
        submissionTokenHash: null,
        followUpReferenceHash: null,
        followUpForReportId: null,
        reportedDestination: null,
      });
      expect(row.scrubbedAt).toBeInstanceOf(Date);
    }
    for (const caseId of [root.caseId, child.caseId]) {
      const erased = await caseRow(caseId);
      expect(erased).toMatchObject({
        pageId: null,
        ownerUserId: null,
        targetId: null,
      });
      expect(erased?.erasedAt).toBeInstanceOf(Date);
      expect(erased?.scrubbedAt).toBeInstanceOf(Date);
    }
    const decisions = await decisionRows();
    expect(decisions.map((decision) => decision.caseId)).toEqual([null, null]);
    const erasedDecisions = decisions.filter(
      (decision) => decision.decision === "erased",
    );
    expect(erasedDecisions).toHaveLength(1);
    expect(erasedDecisions[0]).toMatchObject({
      caseId: null,
      actorUserId: operatorId,
      decision: "erased",
      reason: "D192 erasure request",
    });
    await expect(
      eraseAbuseCase(db, {
        caseId: root.caseId,
        actorUserId: operatorId,
        reason: "Again",
        now: addMs(NOW, 3 * MS_PER_HOUR),
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      eraseAbuseCase(db, {
        caseId: child.caseId,
        actorUserId: operatorId,
        reason: "Merged child erased too",
        now: addMs(NOW, 3 * MS_PER_HOUR),
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("erases only the deleting creator's identifying reports, promotes merged children and keeps non-identifying totals", async () => {
    const pageA = await seedPage({
      email: "owner-a@example.com",
      slug: "owner-a",
    });
    const pageB = await seedPage({
      email: "owner-b@example.com",
      slug: "owner-b",
    });
    const operatorId = await insertUser("operator@example.com");
    const root = await submitAbuseReport(
      db,
      submission(pageA, {
        submissionTokenHash: "owner-a-token",
        followUpReferenceHash: "owner-a-ref",
      }),
    );
    const child = await submitAbuseReport(
      db,
      submission(pageB, {
        details: "Owner B evidence stays",
        reporterContact: "b-reporter@example.com",
        submissionTokenHash: "owner-b-token",
        followUpReferenceHash: "owner-b-ref",
      }),
    );
    await mergeAbuseCases(db, {
      sourceCaseId: child.caseId,
      targetCaseId: root.caseId,
      reason: "Merge across owners",
      actorUserId: operatorId,
      now: addMs(NOW, MS_PER_HOUR),
    });
    const erased = await eraseAbuseReportsForOwner(db, {
      userId: pageA.userId,
      actorUserId: operatorId,
      reason: "creator-account-erasure",
      now: addMs(NOW, 2 * MS_PER_HOUR),
    });
    expect(erased).toStrictEqual({ erasedCaseCount: 1 });
    const rows = new Map(
      (await allReports()).map((row) => [row.id, row] as const),
    );
    expect(rows.get(root.reportId)).toMatchObject({
      details: null,
      reporterContact: null,
      pageId: null,
      scrubbedAt: expect.any(Date),
    });
    expect(rows.get(child.reportId)).toMatchObject({
      pageId: pageB.pageId,
      details: "Owner B evidence stays",
      reporterContact: "b-reporter@example.com",
      scrubbedAt: null,
    });
    expect(await caseRow(root.caseId)).toMatchObject({
      erasedAt: expect.any(Date),
    });
    const childCase = await caseRow(child.caseId);
    expect(childCase).toMatchObject({
      status: "open",
      mergedIntoCaseId: null,
      erasedAt: null,
    });
    const decisions = await decisionRows();
    expect(
      decisions
        .filter((row) => row.decision === "erased")
        .map((row) => row.caseId),
    ).toEqual([null]);
    const totals = await totalsRows();
    expect(totals).toHaveLength(1);
    expect(totals[0]).toMatchObject({
      submitted: 2,
      resolved: 0,
      submissionKind: "report",
      targetKind: "page",
    });
  });

  it("tightens report deadlines on account deletion and erases evidence during hard deletion", async () => {
    const page = await seedPage({
      email: "delete@example.com",
      slug: "delete",
    });
    const submitted = await submitAbuseReport(
      db,
      submission(page, {
        submissionTokenHash: "delete-token",
        followUpReferenceHash: "delete-ref",
      }),
    );
    const deletion = await requestAccountDeletion(db, {
      userId: page.userId,
      graceDays: 7,
      now: addMs(NOW, MS_PER_DAY),
    });
    const scheduled = deletion.deletionScheduledFor;
    const [tightened] = await reportRows(page.pageId);
    expect(tightened?.expiresAt).toStrictEqual(scheduled);
    expect(tightened?.expiresAt.getTime()).toBeLessThan(
      submitted.expiresAt.getTime(),
    );

    const claimed = await claimExpiredDeletions(db, addMs(scheduled, 1000));
    expect(claimed).toContain(page.userId);
    await hardDeleteClaimedUser(db, {
      userId: page.userId,
      cooldownDays: 30,
      now: addMs(scheduled, 1000),
    });
    const [scrubbed] = await db.select().from(schema.abuseReports);
    expect(scrubbed).toMatchObject({
      pageId: null,
      ownerUserId: null,
      revisionId: null,
      revisionStatus: "unknown",
      details: null,
      reporterContact: null,
      submissionTokenHash: null,
      followUpReferenceHash: null,
      reportedDestination: null,
    });
    expect(scrubbed?.scrubbedAt).toBeInstanceOf(Date);
    const decisions = await decisionRows();
    expect(decisions.some((row) => row.decision === "erased")).toBe(true);
    expect(decisions.every((row) => row.caseId === null)).toBe(true);
    const remainingUsers = await db
      .select({ id: authSchema.user.id })
      .from(authSchema.user)
      .where(eq(authSchema.user.id, page.userId));
    expect(remainingUsers).toHaveLength(0);
    expect(await totalsRows()).toHaveLength(1);
  });
});

describe("public reportable lookup and revisions", () => {
  it("reports only live non-banned unsuspended pages with creator deletion deadlines", async () => {
    const live = await seedPage({ email: "live@example.com", slug: "live" });
    const deletion = new Date("2027-01-05T10:00:00.000Z");
    await db
      .update(authSchema.user)
      .set({ deletionScheduledFor: deletion, deletionRequestedAt: NOW })
      .where(eq(authSchema.user.id, live.userId));
    const found = await findReportablePageBySlug(db, "live");
    expect(found).toMatchObject({
      pageId: live.pageId,
      userId: live.userId,
      slug: "live",
      publishedRevisionId: live.revisionId,
      publishedRevisionNumber: 2,
      creatorDeletionDeadline: deletion,
      document: DOCUMENT_V2,
    });
    expect(found).not.toHaveProperty("title");

    const hidden = await seedPage({
      email: "hidden@example.com",
      slug: "hidden",
      live: false,
    });
    expect(await findReportablePageBySlug(db, "hidden")).toBeUndefined();

    const banned = await seedPage({
      email: "banned@example.com",
      slug: "banned",
    });
    await db
      .update(authSchema.user)
      .set({ banned: true })
      .where(eq(authSchema.user.id, banned.userId));
    expect(await findReportablePageBySlug(db, "banned")).toBeUndefined();

    await db.insert(schema.pageSuspensions).values({
      pageId: live.pageId,
      suspendedByUserId: live.userId,
      reason: "Operator suspension",
      createdAt: NOW,
    });
    expect(await findReportablePageBySlug(db, "live")).toBeUndefined();
    expect(hidden.pageId.length).toBeGreaterThan(0);
  });

  it("validates older published revisions only for the same page and excludes non-published publication rows", async () => {
    const page = await seedPage({
      email: "revisions@example.com",
      slug: "revisions",
    });
    const old = await findPublishedRevisionForReport(
      db,
      page.pageId,
      page.oldRevisionId,
    );
    expect(old).toStrictEqual({
      revisionId: page.oldRevisionId,
      revisionNumber: 1,
      document: DOCUMENT_V1,
    });
    expect(
      await findPublishedRevisionForReport(db, page.pageId, page.revisionId),
    ).toMatchObject({ revisionId: page.revisionId, revisionNumber: 2 });

    const queued = await seedPage({
      email: "queued@example.com",
      slug: "queued",
      oldStatus: "queued",
    });
    expect(
      await findPublishedRevisionForReport(
        db,
        queued.pageId,
        queued.oldRevisionId,
      ),
    ).toBeUndefined();
    // Cross-page revision ids are rejected.
    expect(
      await findPublishedRevisionForReport(db, page.pageId, queued.revisionId),
    ).toBeUndefined();
    expect(
      await findPublishedRevisionForReport(
        db,
        page.pageId,
        "01980800-0000-7000-8000-0000000000ff",
      ),
    ).toBeUndefined();
  });
});
