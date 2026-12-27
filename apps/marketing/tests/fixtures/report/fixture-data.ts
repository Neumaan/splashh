import type {
  PageDocumentV1Publish,
  PublicPageSnapshot,
  PublicReportToken,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";

import type { ReportPageResult } from "../../../src/lib/report";

const document: PageDocumentV1Publish = {
  schemaVersion: 1,
  profile: { displayName: "Asha Brown", bio: "Sound designer." },
  blocks: [
    {
      id: "01980200-0000-7000-8000-000000000011",
      placement: {},
      visibility: { hidden: false, pinned: false },
      type: "link",
      data: {
        title: "Portfolio",
        destination: "https://example.test/portfolio",
        highlight: false,
        openInNewTab: false,
      },
    },
    {
      id: "01980200-0000-7000-8000-000000000012",
      placement: {},
      visibility: { hidden: false, pinned: false },
      type: "header",
      data: { text: "Selected work" },
    },
  ],
};

const snapshot: PublicPageSnapshot = {
  slug: "asha",
  revisionId: "01980200-0000-7000-8000-0000000000aa",
  publishedAt: "2026-12-23T10:00:00.000Z",
  document,
};

const token: PublicReportToken = {
  submissionToken: "fixture-submission-token",
  timingToken: "fixture-timing-token",
  honeypotField: limits.abuseReports.honeypotField,
  categories: [...limits.abuseReports.categories],
  detailsMaxChars: limits.abuseReports.detailsMaxChars,
  followUpWindowHours: limits.abuseReports.followUpWindowHours,
};

export const REPORT_PAGE_RESULTS: Readonly<Record<string, ReportPageResult>> = {
  ok: { status: "ok", snapshot, token },
  "not-found": { status: "not-found" },
  unavailable: { status: "unavailable" },
};
