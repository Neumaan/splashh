import {
  anything,
  assert,
  asyncProperty,
  property,
  stringMatching,
} from "fast-check";
import { describe, expect, it } from "vitest";

import { pgCode, safeTry, sanitizeDatabaseError } from "../index";

const RUNS = 200;
const SQLSTATE = /^[0-9A-Z]{5}$/;

describe("error properties", () => {
  it("pgCode returns only a SQLSTATE or undefined", () => {
    assert(
      property(anything(), (value) => {
        const code = pgCode(value);
        expect(code === undefined || SQLSTATE.test(code)).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });

  it("pgCode reads a valid code from a wrapped cause", () => {
    assert(
      property(stringMatching(/^[0-9A-Z]{5}$/), (code) => {
        expect(pgCode(new Error("outer", { cause: { code } }))).toBe(code);
      }),
      { numRuns: RUNS },
    );
  });

  it("sanitizeDatabaseError always returns a safe HTTP error", () => {
    assert(
      property(anything(), (value) => {
        const safe = sanitizeDatabaseError(value);
        expect(Number.isInteger(safe.status)).toBe(true);
        expect(safe.status).toBeGreaterThanOrEqual(400);
        expect(safe.status).toBeLessThan(600);
        expect(safe.message.length).toBeGreaterThan(0);
      }),
      { numRuns: RUNS },
    );
  });

  it("safeTry returns every resolved value unchanged", async () => {
    await assert(
      asyncProperty(anything(), async (value) => {
        const [error, result] = await safeTry(Promise.resolve(value));
        expect(error).toBeNull();
        expect(result).toBe(value);
      }),
      { numRuns: RUNS },
    );
  });

  it("safeTry converts every rejection into an Error", async () => {
    await assert(
      asyncProperty(anything(), async (thrown) => {
        const [error, result] = await safeTry(Promise.reject(thrown));
        expect(result).toBeNull();
        expect(error).toBeInstanceOf(Error);
      }),
      { numRuns: RUNS },
    );
  });
});
