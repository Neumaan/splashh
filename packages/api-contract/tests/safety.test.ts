import { describe, expect, it } from "vitest";

import { limits } from "@saas/config/limits";
import {
  contract,
  safetyCheckPageDestinationsInputSchema,
  safetyGetPageStatusInputSchema,
  safetyListAppealsInputSchema,
  safetyReviewAppealInputSchema,
  safetySubmitAppealInputSchema,
} from "../index";

const PAGE_ID = "01980000-0000-7000-8000-000000000010";
const FLAG_ID = "01980000-0000-7000-8000-000000000020";
const APPEAL_ID = "01980000-0000-7000-8000-000000000030";

describe("safety API contract", () => {
  it("mounts all five T07.05 safety procedures on the contract", () => {
    expect(contract.safety.checkPageDestinations["~orpc"].route).toMatchObject({
      method: "POST",
      path: "/safety/check-page-destinations",
    });
    expect(contract.safety.getPageStatus["~orpc"].route).toMatchObject({
      method: "POST",
      path: "/safety/page-status",
    });
    expect(contract.safety.submitAppeal["~orpc"].route).toMatchObject({
      method: "POST",
      path: "/safety/appeals/submit",
    });
    expect(contract.safety.listAppeals["~orpc"].route).toMatchObject({
      method: "POST",
      path: "/safety/appeals/list",
    });
    expect(contract.safety.reviewAppeal["~orpc"].route).toMatchObject({
      method: "POST",
      path: "/safety/appeals/review",
    });
  });

  it("requires document or destinations on checkPageDestinations and rejects unknown keys", () => {
    expect(
      safetyCheckPageDestinationsInputSchema.safeParse({ pageId: PAGE_ID })
        .success,
    ).toBe(false);
    expect(
      safetyCheckPageDestinationsInputSchema.safeParse({
        pageId: PAGE_ID,
        destinations: ["https://example.com/ok"],
      }).success,
    ).toBe(true);
    expect(
      safetyCheckPageDestinationsInputSchema.safeParse({
        pageId: PAGE_ID,
        destinations: ["https://example.com/ok"],
        extra: true,
      }).success,
    ).toBe(false);
  });

  it("validates getPageStatus, submitAppeal, listAppeals and reviewAppeal bounds strictly", () => {
    expect(
      safetyGetPageStatusInputSchema.safeParse({ pageId: PAGE_ID }).success,
    ).toBe(true);
    expect(
      safetyGetPageStatusInputSchema.safeParse({ pageId: "bad" }).success,
    ).toBe(false);

    expect(
      safetySubmitAppealInputSchema.safeParse({
        pageId: PAGE_ID,
        destination: "https://example.com/a",
        flagId: FLAG_ID,
        note: "False positive",
      }).success,
    ).toBe(true);
    expect(
      safetySubmitAppealInputSchema.safeParse({
        pageId: PAGE_ID,
        destination: "https://example.com/a",
        flagId: FLAG_ID,
        note: "   ",
      }).success,
    ).toBe(false);
    expect(
      safetySubmitAppealInputSchema.safeParse({
        pageId: PAGE_ID,
        destination: "https://example.com/a",
        flagId: FLAG_ID,
        note: "a".repeat(limits.safety.appealNoteMaxChars + 1),
      }).success,
    ).toBe(false);

    expect(
      safetyListAppealsInputSchema.safeParse({ status: "pending" }).success,
    ).toBe(true);
    expect(
      safetyListAppealsInputSchema.safeParse({
        cursor: "c".repeat(limits.media.cursorMaxChars + 1),
      }).success,
    ).toBe(false);

    expect(
      safetyReviewAppealInputSchema.safeParse({
        appealId: APPEAL_ID,
        flagId: FLAG_ID,
        destination: "https://example.com/a",
        decision: "approved",
        reason: "Verified clean",
      }).success,
    ).toBe(true);
    expect(
      safetyReviewAppealInputSchema.safeParse({
        appealId: APPEAL_ID,
        flagId: FLAG_ID,
        destination: "https://example.com/a",
        decision: "approved",
        reason: "r".repeat(limits.safety.appealDecisionReasonMaxChars + 1),
      }).success,
    ).toBe(false);
  });
});
