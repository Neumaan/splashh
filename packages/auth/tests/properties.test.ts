import { array, assert, constantFrom, property } from "fast-check";
import { describe, expect, it } from "vitest";

import { isPreviewHost } from "../index";

const RUNS = 200;
const label = array(constantFrom("a", "b", "c", "0", "1", "-"), {
  minLength: 1,
  maxLength: 12,
}).map((chars) => chars.join(""));

describe("isPreviewHost properties", () => {
  it("accepts any labelled preview host, case-insensitively", () => {
    assert(
      property(label, (host) => {
        expect(isPreviewHost(`${host}.workers.dev`)).toBe(true);
        expect(isPreviewHost(`${host}.workers.dev.`)).toBe(true);
        expect(isPreviewHost(`${host}.onrender.com`)).toBe(true);
        expect(isPreviewHost(`${host.toUpperCase()}.WORKERS.DEV`)).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });

  it("rejects hosts padded with whitespace", () => {
    assert(
      property(label, (host) => {
        expect(isPreviewHost(` ${host}.workers.dev`)).toBe(false);
        expect(isPreviewHost(`${host}.workers.dev `)).toBe(false);
        expect(isPreviewHost(`\t${host}.onrender.com`)).toBe(false);
      }),
      { numRuns: RUNS },
    );
  });

  it("rejects lookalike suffixes", () => {
    assert(
      property(label, (host) => {
        expect(isPreviewHost(`${host}workers.dev`)).toBe(false);
        expect(isPreviewHost(`${host}.workers.dev.example.com`)).toBe(false);
        expect(isPreviewHost(`${host}.onrender.com.example.com`)).toBe(false);
      }),
      { numRuns: RUNS },
    );
  });
});
