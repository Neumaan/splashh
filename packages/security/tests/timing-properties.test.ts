import { assert, integer, nat, property } from "fast-check";
import { describe, it } from "vitest";

import { issueTimingToken, verifyTimingToken } from "../index";

/**
 * D99: a timing token must accept a fill inside [2s, 30min] from issue and
 * refuse everything outside it, regardless of when the form was shown.
 */
const SECRET = "timing-secret";
const MIN_FILL_MS = 2 * 1000;
const MAX_AGE_MS = 30 * 60 * 1000;

describe("timing token bounds under fast-check (D99)", () => {
  it("accepts every fill inside the decided window", () => {
    assert(
      property(nat({ max: 1_700_000_000_000 }), (issuedAt) => {
        const token = issueTimingToken(SECRET, issuedAt);
        return verifyTimingToken(
          token,
          SECRET,
          issuedAt + MIN_FILL_MS,
          issuedAt + MAX_AGE_MS,
        );
      }),
      { numRuns: 200 },
    );
  });

  it("refuses a fill before the minimum and an age past the maximum", () => {
    assert(
      property(nat({ max: 1_700_000_000_000 }), (issuedAt) => {
        const token = issueTimingToken(SECRET, issuedAt);
        return (
          !verifyTimingToken(
            token,
            SECRET,
            issuedAt + MIN_FILL_MS - 1,
            issuedAt,
          ) &&
          !verifyTimingToken(
            token,
            SECRET,
            issuedAt + MIN_FILL_MS,
            issuedAt + MAX_AGE_MS + 1,
          )
        );
      }),
      { numRuns: 200 },
    );
  });

  it("refuses a token with a different signing key", () => {
    assert(
      property(nat({ max: 1_700_000_000_000 }), (issuedAt) => {
        const token = issueTimingToken(SECRET, issuedAt);
        return !verifyTimingToken(
          token,
          "other-secret",
          issuedAt + MIN_FILL_MS,
          issuedAt,
        );
      }),
      { numRuns: 200 },
    );
  });

  it("refuses a negative age for any issue time, including the past and future", () => {
    assert(
      property(integer({ min: -1_000_000, max: 1_000_000 }), (issuedAt) => {
        const token = issueTimingToken(SECRET, issuedAt);
        return !verifyTimingToken(
          token,
          SECRET,
          issuedAt + MIN_FILL_MS,
          issuedAt - 1,
        );
      }),
      { numRuns: 200 },
    );
  });

  it("keeps the maximum-age boundary exact for any issue time", () => {
    assert(
      property(nat({ max: 1_700_000_000_000 }), (issuedAt) => {
        const token = issueTimingToken(SECRET, issuedAt);
        const fill = issuedAt + MIN_FILL_MS;
        return (
          verifyTimingToken(token, SECRET, fill, issuedAt + MAX_AGE_MS) &&
          !verifyTimingToken(token, SECRET, fill, issuedAt + MAX_AGE_MS + 1)
        );
      }),
      { numRuns: 200 },
    );
  });
});
