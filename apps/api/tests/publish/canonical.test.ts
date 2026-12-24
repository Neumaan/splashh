import { assert, jsonValue, property, string, tuple } from "fast-check";
import { describe, expect, it } from "vitest";

import { canonicalJson, pageContentHash } from "../../src/publish/canonical";

/**
 * Canonical JSON and immutable snapshot hashing (T07.02): deterministic across
 * object-key insertion order, omitting undefined members, preserving array
 * order, and SHA-256 hex through `@saas/security`.
 */
describe("canonicalJson", () => {
  it("sorts object keys recursively and omits undefined members", () => {
    expect(
      canonicalJson({
        z: [{ b: 2, a: 1 }, undefined],
        a: { d: undefined, c: null },
        m: "text",
      }),
    ).toBe('{"a":{"c":null},"m":"text","z":[{"a":1,"b":2},null]}');
  });

  it("is independent of object-key insertion order", () => {
    const first = { profile: { bio: "b", displayName: "a" }, blocks: [] };
    const second = { blocks: [], profile: { displayName: "a", bio: "b" } };
    expect(canonicalJson(first)).toBe(canonicalJson(second));
    expect(pageContentHash(first)).toBe(pageContentHash(second));
  });

  it("changes when content or array order changes", () => {
    const base = { schemaVersion: 1, blocks: [{ order: 1 }, { order: 2 }] };
    const reordered = {
      schemaVersion: 1,
      blocks: [{ order: 2 }, { order: 1 }],
    };
    const changed = { schemaVersion: 1, blocks: [{ order: 1 }, { order: 3 }] };
    expect(pageContentHash(base)).not.toBe(pageContentHash(reordered));
    expect(pageContentHash(base)).not.toBe(pageContentHash(changed));
  });

  it("returns a 64-character lowercase SHA-256 hex digest", () => {
    expect(pageContentHash({ schemaVersion: 1, profile: {} })).toMatch(
      /^[0-9a-f]{64}$/u,
    );
  });

  it("canonicalizes arbitrary JSON values consistently (fast-check)", () => {
    assert(
      property(jsonValue(), (value) => {
        const canonical = canonicalJson(value);
        expect(JSON.parse(canonical)).toStrictEqual(
          JSON.parse(JSON.stringify(value)),
        );
        expect(canonicalJson(JSON.parse(canonical))).toBe(canonical);
        return true;
      }),
      { numRuns: 200 },
    );
  });

  it("produces no hash collision for canonical-unequal documents (fast-check)", () => {
    const pair = tuple(jsonValue(), string()).map(([value, key]) => {
      const base = value;
      const changed =
        typeof base === "object" && base !== null && !Array.isArray(base)
          ? { ...base, [`changed_${key}`]: "changed" }
          : { [`changed_${key}`]: base };
      return { base, changed };
    });
    assert(
      property(pair, ({ base, changed }) => {
        if (canonicalJson(base) === canonicalJson(changed)) {
          return true;
        }
        expect(pageContentHash(base)).not.toBe(pageContentHash(changed));
        return true;
      }),
      { numRuns: 200 },
    );
  });
});
