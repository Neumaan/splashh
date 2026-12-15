import { assert, integer, property, string } from "fast-check";
import { describe, expect, it } from "vitest";

import { isSessionFresh } from "../guards";
import { validatePasswordPolicy } from "../password-policy";

const RUNS = 200;

describe("auth policy properties", () => {
  it("never accepts a password shorter than 15 or longer than 128 characters", () => {
    assert(
      property(string({ maxLength: 160 }), (candidate) => {
        const result = validatePasswordPolicy(candidate);
        if (candidate.length < 15) {
          expect(result).toStrictEqual({ valid: false, reason: "too-short" });
        } else if (candidate.length > 128) {
          expect(result).toStrictEqual({ valid: false, reason: "too-long" });
        } else {
          expect(result.valid || result.reason === "common-password").toBe(
            true,
          );
        }
      }),
      { numRuns: RUNS },
    );
  });

  it("freshness window is strictly bounded to [0, 10 minutes]", () => {
    const now = new Date("2026-12-14T12:00:00.000Z");
    assert(
      property(integer({ min: -120_000, max: 1_200_000 }), (ageMs) => {
        const verifiedAt = new Date(now.getTime() - ageMs);
        expect(isSessionFresh(verifiedAt, now)).toBe(
          ageMs >= 0 && ageMs <= 600_000,
        );
      }),
      { numRuns: RUNS },
    );
  });
});
