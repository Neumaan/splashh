import {
  array,
  assert,
  constant,
  constantFrom,
  oneof,
  property,
  string,
} from "fast-check";
import { describe, expect, it } from "vitest";

import {
  evaluateRobotsForUrl,
  evaluateRobotsRules,
  parseRobots,
  robotsFreshnessSeconds,
  robotsPathOf,
  robotsPatternMatches,
  selectRobotsRules,
} from "../../src/links/robots";

const AGENT = "Splashh/1.0";

describe("parseRobots", () => {
  it("groups consecutive user-agent lines and ignores comments and unknown fields", () => {
    const groups = parseRobots(
      [
        "\uFEFF# robots",
        "User-agent: Splashh",
        "User-agent: OtherBot",
        "Disallow: /private # comment",
        "Allow: /private/public",
        "Sitemap: https://example.com/sitemap.xml",
        "",
        "User-agent: *",
        "Disallow:",
        "Disallow: /tmp",
      ].join("\n"),
    );

    expect(groups).toStrictEqual([
      {
        userAgents: ["Splashh", "OtherBot"],
        rules: [
          { allow: false, pattern: "/private" },
          { allow: true, pattern: "/private/public" },
        ],
      },
      {
        userAgents: ["*"],
        rules: [{ allow: false, pattern: "/tmp" }],
      },
    ]);
  });

  it("keeps a group together across comment-only lines", () => {
    const groups = parseRobots(
      ["User-agent: Splashh", "# note", "Disallow: /private"].join("\n"),
    );
    expect(groups).toStrictEqual([
      {
        userAgents: ["Splashh"],
        rules: [{ allow: false, pattern: "/private" }],
      },
    ]);
  });

  it("ignores user-agent groups that start a new group after rules", () => {
    const groups = parseRobots(
      ["User-agent: A", "Disallow: /a", "User-agent: B", "Disallow: /b"].join(
        "\n",
      ),
    );
    expect(groups).toStrictEqual([
      {
        userAgents: ["A"],
        rules: [{ allow: false, pattern: "/a" }],
      },
      {
        userAgents: ["B"],
        rules: [{ allow: false, pattern: "/b" }],
      },
    ]);
  });
});

describe("selectRobotsRules and evaluateRobotsForUrl", () => {
  const groups = parseRobots(
    [
      "User-agent: *",
      "Disallow: /",
      "",
      "User-agent: Splashh",
      "Disallow: /private",
      "Allow: /private/ok",
    ].join("\n"),
  );

  it("prefers the named fetcher group over the wildcard", () => {
    const rules = selectRobotsRules(groups, AGENT);
    expect(rules).toStrictEqual([
      { allow: false, pattern: "/private" },
      { allow: true, pattern: "/private/ok" },
    ]);
  });

  it("uses the wildcard when no specific group matches and a named empty group denies all fallback", () => {
    expect(
      evaluateRobotsForUrl(
        groups,
        "Unrelated/2.0",
        new URL("https://x.test/a"),
      ),
    ).toMatchObject({ allowed: false });
    const emptySpecific = parseRobots(
      "User-agent: Splashh\n\nUser-agent: *\nDisallow: /hidden",
    );
    expect(
      evaluateRobotsForUrl(
        emptySpecific,
        AGENT,
        new URL("https://x.test/hidden"),
      ),
    ).toMatchObject({ allowed: true, rule: null });
    const sharedGroup = parseRobots(
      "User-agent: Splashh\nUser-agent: *\nDisallow: /hidden",
    );
    expect(
      evaluateRobotsForUrl(
        sharedGroup,
        AGENT,
        new URL("https://x.test/hidden"),
      ),
    ).toMatchObject({ allowed: false });
  });

  it("uses path plus query and lets the longest pattern win with Allow tie-break", () => {
    const rules = [
      { allow: false, pattern: "/docs" },
      { allow: true, pattern: "/docs/public" },
      { allow: true, pattern: "/equal" },
      { allow: false, pattern: "/equal" },
    ];
    expect(evaluateRobotsRules(rules, "/docs/public/page")).toMatchObject({
      allowed: true,
    });
    expect(evaluateRobotsRules(rules, "/docs?x=1")).toMatchObject({
      allowed: false,
    });
    expect(evaluateRobotsRules(rules, "/equal")).toMatchObject({
      allowed: true,
    });
    expect(robotsPathOf(new URL("https://x.test/a/b?c=d"))).toBe("/a/b?c=d");
  });

  it("matches wildcards and end anchors without regular expressions", () => {
    expect(robotsPatternMatches("/a*b", "/axyzb")).toBe(true);
    expect(robotsPatternMatches("/a*b$", "/axyzb")).toBe(true);
    expect(robotsPatternMatches("/a*b$", "/axyzbc")).toBe(false);
    expect(robotsPatternMatches("/private", "/private/page")).toBe(true);
    expect(robotsPatternMatches("/private$", "/private/page")).toBe(false);
    expect(robotsPatternMatches("*", "/anything")).toBe(true);
    expect(robotsPatternMatches("/a.b", "/axb")).toBe(false);
  });

  it("is consistent for arbitrary wildcard patterns and paths", () => {
    assert(
      property(
        string({ maxLength: 20 }).filter((value) => !/[?#]/u.test(value)),
        array(oneof(constantFrom(..."/abcXYZ".split("")), constant("*")), {
          maxLength: 30,
        }).map((chars) => `/${chars.join("")}`),
        (pattern, path) => {
          const direct = robotsPatternMatches(pattern, path);
          const anchored = robotsPatternMatches(`${pattern}$`, path);
          if (anchored) {
            expect(direct).toBe(true);
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("robotsFreshnessSeconds", () => {
  const NOW = Date.parse("2026-12-22T10:00:00.000Z");
  const CAP = 3_600;

  it("caps at one hour and honours shorter max-age, s-maxage and Age", () => {
    expect(robotsFreshnessSeconds({}, CAP, NOW)).toBe(CAP);
    expect(
      robotsFreshnessSeconds({ "cache-control": "max-age=600" }, CAP, NOW),
    ).toBe(600);
    expect(
      robotsFreshnessSeconds(
        { "cache-control": "max-age=600, Age: 90" },
        CAP,
        NOW,
      ),
    ).toBe(600);
    expect(
      robotsFreshnessSeconds(
        { "cache-control": "s-maxage=7200, max-age=5", age: "120" },
        CAP,
        NOW,
      ),
    ).toBe(3_480);
    expect(
      robotsFreshnessSeconds(
        { "cache-control": "max-age=7200", age: "30" },
        CAP,
        NOW,
      ),
    ).toBe(3_570);
  });

  it("treats an unparsable Expires header as stale", () => {
    expect(
      robotsFreshnessSeconds(
        {
          date: new Date(NOW).toUTCString(),
          expires: "not-a-date",
        },
        CAP,
        NOW,
      ),
    ).toBe(0);
  });

  it("uses Expires relative to Date or now and subtracts Age", () => {
    expect(
      robotsFreshnessSeconds(
        {
          date: new Date(NOW).toUTCString(),
          expires: new Date(NOW + 300_000).toUTCString(),
          age: "45",
        },
        CAP,
        NOW,
      ),
    ).toBe(255);
    expect(
      robotsFreshnessSeconds(
        {
          expires: new Date(NOW + 30_000).toUTCString(),
          age: "45",
        },
        CAP,
        NOW,
      ),
    ).toBe(0);
  });

  it("never caches no-store, no-cache or expired Age", () => {
    expect(
      robotsFreshnessSeconds({ "cache-control": "no-store" }, CAP, NOW),
    ).toBe(0);
    expect(
      robotsFreshnessSeconds({ "cache-control": "no-cache" }, CAP, NOW),
    ).toBe(0);
    expect(
      robotsFreshnessSeconds(
        { "cache-control": "max-age=60", age: "60" },
        CAP,
        NOW,
      ),
    ).toBe(0);
    expect(robotsFreshnessSeconds({}, 0, NOW)).toBe(0);
  });
});
