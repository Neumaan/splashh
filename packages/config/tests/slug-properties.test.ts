import { assert, constantFrom, property, stringMatching } from "fast-check";
import { describe, it } from "vitest";

import { RESERVED_SLUGS, validateSlug } from "../routes";

/**
 * Rule-heavy validation deserves properties, not a handful of examples. Each
 * predicate below is D96 written independently in the test; fast-check asks for
 * 200 counterexamples from the implementation under test.
 */
const MIN = 3;
const MAX = 30;
const RESERVED_UPPER = new Set(
  RESERVED_SLUGS.map((slug) => slug.toUpperCase()),
);

/** D96, restated from the spec rather than read from lib/slug.ts. */
function d96Accepts(value: string): boolean {
  if (value.length < MIN || value.length > MAX) return false;
  if (!/^[a-z0-9-]+$/u.test(value)) return false;
  if (value.startsWith("-") || value.endsWith("-")) return false;
  if (value.includes("--")) return false;
  if (/^[0-9]+$/u.test(value)) return false;
  return !RESERVED_UPPER.has(value.toUpperCase());
}

describe("slug rules under fast-check (D96)", () => {
  it("accepts every string that satisfies D96", () => {
    assert(
      property(
        stringMatching(/^[a-z0-9-]{3,30}$/u).filter(d96Accepts),
        (slug) => validateSlug(slug).valid,
      ),
      { numRuns: 200 },
    );
  });

  it("refuses an uppercase slug", () => {
    assert(
      property(
        stringMatching(/^[a-z]{3,30}$/u).map((slug) => slug.toUpperCase()),
        (slug) => !validateSlug(slug).valid,
      ),
      { numRuns: 200 },
    );
  });

  it("refuses a slug shorter than 3 or longer than 30", () => {
    assert(
      property(
        stringMatching(/^[a-z0-9]{0,2}$/u),
        (slug) => !validateSlug(slug).valid,
      ),
      { numRuns: 200 },
    );
    assert(
      property(
        stringMatching(/^[a-z0-9]{31,60}$/u),
        (slug) => !validateSlug(slug).valid,
      ),
      { numRuns: 200 },
    );
  });

  it("refuses a leading or trailing hyphen", () => {
    assert(
      property(
        stringMatching(/^[a-z0-9]{3,29}$/u),
        (core) =>
          !validateSlug(`-${core}`).valid && !validateSlug(`${core}-`).valid,
      ),
      { numRuns: 200 },
    );
  });

  it("refuses a double hyphen", () => {
    assert(
      property(
        stringMatching(/^[a-z0-9]{1,10}$/u),
        (part) => !validateSlug(`${part}--${part}`).valid,
      ),
      { numRuns: 200 },
    );
  });

  it("refuses an all-digit slug", () => {
    assert(
      property(
        stringMatching(/^[0-9]{3,30}$/u),
        (slug) => !validateSlug(slug).valid,
      ),
      { numRuns: 200 },
    );
  });

  it("refuses every reserved name in any case", () => {
    assert(
      property(
        constantFrom(...RESERVED_SLUGS),
        (slug) =>
          !validateSlug(slug.toUpperCase()).valid && !validateSlug(slug).valid,
      ),
      { numRuns: 200 },
    );
  });
});
