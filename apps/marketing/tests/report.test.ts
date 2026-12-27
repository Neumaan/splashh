/**
 * Unit contract for the T07.06 marketing report helpers: catalog-backed
 * category/target options, config-owned public report URLs, strict token
 * loading and the snapshot-then-challenge resolution used by `/report`.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type {
  PageDocumentV1Publish,
  PublicPageSnapshot,
  PublicReportToken,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { describe, expect, it } from "vitest";

import { marketingTranslator } from "../src/lib/i18n";
import {
  profileUnavailableHeaders,
  type ProfileFetcher,
} from "../src/lib/profile";
import {
  REPORT_HTTP_NOT_FOUND,
  REPORT_HTTP_OK,
  REPORT_HTTP_SERVICE_UNAVAILABLE,
  loadReportToken,
  publicReportEndpoint,
  publicReportTokenUrl,
  reportCategoryOptions,
  reportTargetOptions,
  resolveReportPage,
} from "../src/lib/report";

const API = "https://api.example.test";
const SLUG = "asha";

const DOCUMENT: PageDocumentV1Publish = {
  schemaVersion: 1,
  profile: { displayName: "Asha Brown", bio: "Sound designer." },
  blocks: [],
};

const SNAPSHOT: PublicPageSnapshot = {
  slug: SLUG,
  revisionId: "01980000-0000-7000-8000-000000000001",
  publishedAt: "2026-12-20T12:30:00.000Z",
  document: DOCUMENT,
};

const TOKEN: PublicReportToken = {
  submissionToken: "submission-token",
  timingToken: "timing-token",
  honeypotField: limits.abuseReports.honeypotField,
  categories: [...limits.abuseReports.categories],
  detailsMaxChars: limits.abuseReports.detailsMaxChars,
  followUpWindowHours: limits.abuseReports.followUpWindowHours,
};

interface FetchStep {
  readonly status: number;
  readonly payload?: unknown;
  readonly throwError?: boolean;
  readonly invalidJson?: boolean;
}

function recordingFetcher(steps: readonly FetchStep[]): {
  readonly fetcher: ProfileFetcher;
  readonly calls: string[];
} {
  const calls: string[] = [];
  let index = 0;
  return {
    calls,
    fetcher: {
      get: (url) => {
        calls.push(url);
        const step = steps[index];
        index += 1;
        if (step === undefined || step.throwError === true) {
          return Promise.reject(new Error("network down"));
        }
        return Promise.resolve({
          ok: step.status >= 200 && step.status < 300,
          status: step.status,
          json: () =>
            step.invalidJson === true
              ? Promise.reject(new Error("bad json"))
              : Promise.resolve(step.payload),
        });
      },
    },
  };
}

describe("marketing report helpers (T07.06)", () => {
  it("publishes catalog-backed categories in config order", () => {
    expect(reportCategoryOptions()).toStrictEqual([
      { value: "phishing-malware", label: "Phishing or malware" },
      { value: "scam-spam", label: "Scam or spam" },
      { value: "impersonation", label: "Impersonation" },
      { value: "harassment", label: "Harassment" },
      { value: "prohibited-content", label: "Prohibited content" },
      { value: "other", label: "Other" },
    ]);
    expect(reportCategoryOptions().map((option) => option.value)).toStrictEqual(
      [...limits.abuseReports.categories],
    );
  });

  it("numbers block and link targets independently after the whole-page option", () => {
    expect(
      reportTargetOptions([
        { id: "link-1", type: "link" },
        { id: "header-1", type: "header" },
        { id: "divider-1", type: "divider" },
        { id: "link-2", type: "link" },
      ]),
    ).toStrictEqual([
      { value: "page", label: "Whole page" },
      { value: "link:link-1", label: "Link 1" },
      { value: "block:header-1", label: "Block 1" },
      { value: "block:divider-1", label: "Block 2" },
      { value: "link:link-2", label: "Link 2" },
    ]);
  });

  it("builds config-owned report endpoints and token URLs without a trailing slash", () => {
    expect(publicReportEndpoint(`${API}///`)).toBe(
      `${API}${routes.api.publicReports()}`,
    );
    expect(publicReportTokenUrl(`${API}/`, SLUG)).toBe(
      `${API}${routes.api.publicReportToken()}?slug=${SLUG}`,
    );
    expect(publicReportTokenUrl(API, "a b")).toBe(
      `${API}${routes.api.publicReportToken()}?slug=a+b`,
    );
  });

  it("resolves every report catalog key referenced by the report UI", () => {
    const sources = [
      "../src/components/ReportPage.astro",
      "../src/components/ReportControl.astro",
      "../src/lib/report.ts",
    ].map((path) =>
      readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8"),
    );
    const keys = new Set(
      sources.flatMap((source) =>
        [...source.matchAll(/"(report\.[A-Za-z0-9.]+)"/gu)].map(
          (match) => match[1] ?? "",
        ),
      ),
    );
    expect(keys.size).toBeGreaterThan(0);
    for (const key of keys) {
      expect(marketingTranslator.hasKey(key), key).toBe(true);
    }
    expect(
      marketingTranslator.format("report.followUpHint", {
        hours: limits.abuseReports.followUpWindowHours,
      }),
    ).toContain(`${limits.abuseReports.followUpWindowHours} hours`);
  });
});

describe("loadReportToken", () => {
  it("returns the validated server-minted token for a canonical slug", async () => {
    const { fetcher, calls } = recordingFetcher([
      { status: 200, payload: TOKEN },
    ]);
    await expect(
      loadReportToken(`${API}/`, SLUG, fetcher),
    ).resolves.toStrictEqual({
      status: "ok",
      token: TOKEN,
    });
    expect(calls).toStrictEqual([
      `${API}${routes.api.publicReportToken()}?slug=${SLUG}`,
    ]);
  });

  it.each([" asha ", "Asha", "", "a", "bad_slug"])(
    "refuses non-canonical slug %j without fetching",
    async (rawSlug) => {
      const { fetcher, calls } = recordingFetcher([
        { status: 200, payload: TOKEN },
      ]);
      await expect(
        loadReportToken(API, rawSlug, fetcher),
      ).resolves.toStrictEqual({ status: "not-found" });
      expect(calls).toStrictEqual([]);
    },
  );

  it("maps 404, upstream failures and bad payloads to explicit outcomes", async () => {
    const notFound = recordingFetcher([{ status: 404 }]);
    await expect(
      loadReportToken(API, SLUG, notFound.fetcher),
    ).resolves.toStrictEqual({ status: "not-found" });

    const unavailable = recordingFetcher([{ status: 503 }]);
    await expect(
      loadReportToken(API, SLUG, unavailable.fetcher),
    ).resolves.toStrictEqual({ status: "unavailable" });

    const thrown = recordingFetcher([{ status: 200, throwError: true }]);
    await expect(
      loadReportToken(API, SLUG, thrown.fetcher),
    ).resolves.toStrictEqual({ status: "unavailable" });

    const invalidJson = recordingFetcher([{ status: 200, invalidJson: true }]);
    await expect(
      loadReportToken(API, SLUG, invalidJson.fetcher),
    ).resolves.toStrictEqual({ status: "unavailable" });

    const malformed = recordingFetcher([
      { status: 200, payload: { ...TOKEN, detailsMaxChars: 0 } },
    ]);
    await expect(
      loadReportToken(API, SLUG, malformed.fetcher),
    ).resolves.toStrictEqual({ status: "unavailable" });
  });
});

describe("resolveReportPage", () => {
  const headers = profileUnavailableHeaders(API);

  it("returns not-found without fetching for an empty slug", async () => {
    const { fetcher, calls } = recordingFetcher([{ status: 200 }]);
    await expect(
      resolveReportPage({ apiOrigin: API, slug: "", fetcher }),
    ).resolves.toStrictEqual({
      result: { status: "not-found" },
      httpStatus: REPORT_HTTP_NOT_FOUND,
      headers,
    });
    expect(calls).toStrictEqual([]);
  });

  it("resolves snapshot then token and returns both on success", async () => {
    const { fetcher, calls } = recordingFetcher([
      { status: 200, payload: SNAPSHOT },
      { status: 200, payload: TOKEN },
    ]);
    await expect(
      resolveReportPage({ apiOrigin: API, slug: SLUG, fetcher }),
    ).resolves.toStrictEqual({
      result: { status: "ok", snapshot: SNAPSHOT, token: TOKEN },
      httpStatus: REPORT_HTTP_OK,
      headers: profileUnavailableHeaders(API),
    });
    expect(calls).toStrictEqual([
      `${API}${routes.api.publicPage()}?slug=${SLUG}`,
      `${API}${routes.api.publicReportToken()}?slug=${SLUG}`,
    ]);
  });

  it("keeps snapshot not-found separate from unavailable intake", async () => {
    const snapshotMissing = recordingFetcher([{ status: 404 }]);
    await expect(
      resolveReportPage({
        apiOrigin: API,
        slug: SLUG,
        fetcher: snapshotMissing.fetcher,
      }),
    ).resolves.toMatchObject({
      result: { status: "not-found" },
      httpStatus: REPORT_HTTP_NOT_FOUND,
    });
    expect(snapshotMissing.calls).toHaveLength(1);

    const snapshotBad = recordingFetcher([
      { status: 200, payload: { ...SNAPSHOT, slug: "someone-else" } },
    ]);
    await expect(
      resolveReportPage({
        apiOrigin: API,
        slug: SLUG,
        fetcher: snapshotBad.fetcher,
      }),
    ).resolves.toMatchObject({
      result: { status: "not-found" },
      httpStatus: REPORT_HTTP_NOT_FOUND,
    });

    const snapshotUnavailable = recordingFetcher([{ status: 503 }]);
    await expect(
      resolveReportPage({
        apiOrigin: API,
        slug: SLUG,
        fetcher: snapshotUnavailable.fetcher,
      }),
    ).resolves.toMatchObject({
      result: { status: "unavailable" },
      httpStatus: REPORT_HTTP_SERVICE_UNAVAILABLE,
    });
  });

  it("reports token failure outcomes after a valid snapshot", async () => {
    const tokenMissing = recordingFetcher([
      { status: 200, payload: SNAPSHOT },
      { status: 404 },
    ]);
    await expect(
      resolveReportPage({
        apiOrigin: API,
        slug: SLUG,
        fetcher: tokenMissing.fetcher,
      }),
    ).resolves.toStrictEqual({
      result: { status: "not-found" },
      httpStatus: REPORT_HTTP_NOT_FOUND,
      headers,
    });

    const tokenUnavailable = recordingFetcher([
      { status: 200, payload: SNAPSHOT },
      { status: 200, invalidJson: true },
    ]);
    await expect(
      resolveReportPage({
        apiOrigin: API,
        slug: SLUG,
        fetcher: tokenUnavailable.fetcher,
      }),
    ).resolves.toStrictEqual({
      result: { status: "unavailable" },
      httpStatus: REPORT_HTTP_SERVICE_UNAVAILABLE,
      headers,
    });
  });
});
