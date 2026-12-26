import { describe, expect, it } from "vitest";

import { evaluateShortLinkEligibility } from "../../src/short-links/eligibility";
import { NOW_MS, redirectRecord } from "./support";

const TARGET = "https://example.com/live";

describe("short-link eligibility policy (T07.03)", () => {
  it("allows an active live link with a matching unexpired allow verdict", () => {
    expect(
      evaluateShortLinkEligibility(redirectRecord(), NOW_MS),
    ).toStrictEqual({ kind: "eligible", targetUrl: TARGET });
  });

  it("returns generic not_found for disabled links, suspended or non-public pages and banned owners", () => {
    const cases = [
      redirectRecord({ status: "disabled" }),
      redirectRecord({ pageStatus: "unpublished" }),
      redirectRecord({ pageStatus: "unpublished", pagePublishedAt: null }),
      redirectRecord({ pagePublishedAt: null }),
      redirectRecord({ ownerBanned: true }),
      redirectRecord({ pageSuspended: true }),
    ];
    for (const record of cases) {
      expect(evaluateShortLinkEligibility(record, NOW_MS)).toStrictEqual({
        kind: "not_found",
      });
    }
  });

  it("returns not_found for a blocked verdict regardless of expiry", () => {
    expect(
      evaluateShortLinkEligibility(
        redirectRecord({
          safetyStatus: "blocked",
          safetyCheckedUrl: TARGET,
          safetyCheckedAt: new Date(NOW_MS - 1000),
          safetyExpiresAt: null,
        }),
        NOW_MS,
      ),
    ).toStrictEqual({ kind: "not_found" });
  });

  it("returns evidence_missing for unknown, mismatched, incomplete or expired allow evidence", () => {
    const cases = [
      redirectRecord({
        safetyStatus: "unknown",
        safetyCheckedUrl: null,
        safetyCheckedAt: null,
        safetyExpiresAt: null,
      }),
      redirectRecord({ safetyCheckedUrl: "https://example.com/other" }),
      redirectRecord({ safetyCheckedAt: null }),
      redirectRecord({ safetyExpiresAt: null }),
    ];
    for (const record of cases) {
      expect(evaluateShortLinkEligibility(record, NOW_MS)).toStrictEqual({
        kind: "evidence_missing",
      });
    }
  });

  it("treats the exact expiry instant as expired and one millisecond before as valid", () => {
    const expiresAt = new Date(NOW_MS + 1_000);
    const record = redirectRecord({ safetyExpiresAt: expiresAt });
    expect(
      evaluateShortLinkEligibility(record, expiresAt.getTime()),
    ).toStrictEqual({ kind: "evidence_missing" });
    expect(
      evaluateShortLinkEligibility(record, expiresAt.getTime() - 1),
    ).toStrictEqual({ kind: "eligible", targetUrl: TARGET });
  });

  it("prefers the live target from the current row, never a cached target", () => {
    const record = redirectRecord({
      targetUrl: "https://example.com/new",
      safetyCheckedUrl: "https://example.com/new",
    });
    expect(evaluateShortLinkEligibility(record, NOW_MS)).toStrictEqual({
      kind: "eligible",
      targetUrl: "https://example.com/new",
    });
    expect(
      evaluateShortLinkEligibility(
        redirectRecord({
          targetUrl: "https://example.com/new",
          safetyCheckedUrl: "https://example.com/live",
        }),
        NOW_MS,
      ),
    ).toStrictEqual({ kind: "evidence_missing" });
  });
});
