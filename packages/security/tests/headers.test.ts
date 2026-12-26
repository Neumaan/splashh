/**
 * Behaviour under test (`lib/headers.ts`), restated from
 * `.agents/skills/saas-engineering-standards/references/security.md`, sections
 * "Security headers — two places, same set" and "CSP — HTML surfaces only".
 *
 * `securityHeaders`
 * - carries exactly five headers — HSTS, frame options, content type sniffing,
 *   referrer policy, permissions policy — and no others;
 * - uses the canonical casing and the exact spec values for each, so a browser
 *   sees the same policy on Workers and on the API.
 *
 * `contentSecurityPolicy`
 * - renders the eight directives in the documented order with the documented
 *   sources, and puts the caller's API origin in `connect-src` (only the origin
 *   it was given, not a wildcard);
 * - keeps `frame-ancestors 'self'` so nobody else may frame the page;
 * - never allows inline scripts, while keeping inline styles allowed because
 *   Astro inlines critical CSS;
 * - depends on the origin it is given: two origins cannot produce one policy;
 * - omits `frame-src` unless exact frame origins are supplied, and otherwise
 *   scopes `frame-src` to exactly those origins (D236).
 *
 * Not tested: a malformed or empty `apiOrigin`. The spec makes the caller
 * responsible for passing a real origin, and the function is a formatter, not a
 * validator; validating here would invent a rule the spec does not state.
 */
import { providerEmbedFrameOrigins } from "@saas/config/provider-embeds";
import { describe, expect, it } from "vitest";

import { contentSecurityPolicy, securityHeaders } from "../index";

const API_ORIGIN = "https://api.example.com";
const OTHER_API_ORIGIN = "https://api.staging.example.com";

/** Written out from the spec, never read back from the implementation. */
const SPEC_HEADERS = {
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Frame-Options": "SAMEORIGIN",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

describe("securityHeaders", () => {
  it("declares exactly the five hardened headers with their spec values", () => {
    expect(securityHeaders).toEqual(SPEC_HEADERS);
  });

  it("names each header in canonical casing", () => {
    // `toEqual` above would also catch a wrong key; this states the casing
    // requirement directly so a lowercased rewrite is an obvious failure.
    expect(Object.keys(securityHeaders).toSorted()).toStrictEqual([
      "Permissions-Policy",
      "Referrer-Policy",
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "X-Frame-Options",
    ]);
  });
});

describe("contentSecurityPolicy", () => {
  it("renders the whole policy in the documented directive order", () => {
    // Hand-assembled from the spec line, with the spec's example origin.
    expect(contentSecurityPolicy({ apiOrigin: API_ORIGIN })).toBe(
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data: https:; connect-src 'self' https://api.example.com; " +
        "frame-ancestors 'self'; base-uri 'none'; form-action 'self' https://api.example.com",
    );
  });

  it("allows the passed API origin as a connect target", () => {
    const policy = contentSecurityPolicy({ apiOrigin: API_ORIGIN });

    expect(policy).toContain(`connect-src 'self' ${API_ORIGIN}`);
  });

  it("keeps frame-ancestors restricted to self", () => {
    expect(contentSecurityPolicy({ apiOrigin: API_ORIGIN })).toContain(
      "frame-ancestors 'self'",
    );
  });

  it("does not allow inline scripts", () => {
    const policy = contentSecurityPolicy({ apiOrigin: API_ORIGIN });

    expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(policy).toContain("script-src 'self';");
  });

  it("allows inline styles because Astro inlines critical CSS", () => {
    const policy = contentSecurityPolicy({ apiOrigin: API_ORIGIN });

    expect(policy).toContain("style-src 'self' 'unsafe-inline';");
  });

  it("produces a different policy for a different API origin", () => {
    const policy = contentSecurityPolicy({ apiOrigin: API_ORIGIN });
    const otherPolicy = contentSecurityPolicy({ apiOrigin: OTHER_API_ORIGIN });

    expect(policy).not.toBe(otherPolicy);
    expect(otherPolicy).toContain(`connect-src 'self' ${OTHER_API_ORIGIN}`);
  });

  it("omits frame-src when no frame origins are supplied or the list is empty", () => {
    const withoutFrames = contentSecurityPolicy({ apiOrigin: API_ORIGIN });
    const emptyFrames = contentSecurityPolicy({
      apiOrigin: API_ORIGIN,
      frameSources: [],
    });

    expect(withoutFrames).not.toContain("frame-src");
    expect(emptyFrames).toBe(withoutFrames);
  });

  it("scopes frame-src to exactly the supplied provider origins", () => {
    const policy = contentSecurityPolicy({
      apiOrigin: API_ORIGIN,
      frameSources: providerEmbedFrameOrigins,
    });

    expect(policy).toBe(
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data: https:; connect-src 'self' https://api.example.com; " +
        "frame-src https://www.youtube.com https://player.vimeo.com " +
        "https://open.spotify.com https://embed.music.apple.com " +
        "https://w.soundcloud.com; frame-ancestors 'self'; " +
        "base-uri 'none'; form-action 'self' https://api.example.com",
    );
    const frameDirective = policy
      .split("; ")
      .find((directive) => directive.startsWith("frame-src "));
    expect(frameDirective).toBe(
      `frame-src ${providerEmbedFrameOrigins.join(" ")}`,
    );
    expect(frameDirective).not.toContain("*");
    expect(frameDirective).not.toMatch(/frame-src[^;]*\shttps:\s/u);
  });

  it("emits frame-src only for the exact origins a surface supplies", () => {
    const policy = contentSecurityPolicy({
      apiOrigin: API_ORIGIN,
      frameSources: ["https://player.vimeo.com"],
    });

    expect(policy).toContain(
      "frame-src https://player.vimeo.com; frame-ancestors 'self'",
    );
    expect(policy).not.toContain("https://www.youtube.com");
  });
});
