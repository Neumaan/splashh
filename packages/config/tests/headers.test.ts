import { describe, expect, it } from "vitest";

import { contentSecurityPolicy, securityHeaders } from "../headers";

/**
 * Direct coverage of the shared `@saas/config/headers` leaf (Spec 7, T07.01).
 * `packages/security` re-exports the same functions; these tests pin the
 * implementation in the package that owns it so the config mutation gate
 * covers every branch.
 */

const API = "https://api.splashh.test";
const FRAMES = ["https://player.example.test", "https://media.example.test"];

const BASELINE =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
  `img-src 'self' data: https:; connect-src 'self' ${API}; ` +
  `frame-ancestors 'self'; base-uri 'none'; form-action 'self' ${API}`;

const WITH_FRAMES =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
  `img-src 'self' data: https:; connect-src 'self' ${API}; ` +
  `frame-src ${FRAMES.join(" ")}; ` +
  `frame-ancestors 'self'; base-uri 'none'; form-action 'self' ${API}`;

describe("shared headers leaf", () => {
  it("pins the five security headers", () => {
    expect(securityHeaders).toStrictEqual({
      "Strict-Transport-Security":
        "max-age=63072000; includeSubDomains; preload",
      "X-Frame-Options": "SAMEORIGIN",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
  });

  it("renders the baseline CSP for no or empty frame sources", () => {
    expect(contentSecurityPolicy({ apiOrigin: API })).toBe(BASELINE);
    expect(contentSecurityPolicy({ apiOrigin: API, frameSources: [] })).toBe(
      BASELINE,
    );
  });

  it("adds frame-src only for the exact supplied origins", () => {
    expect(
      contentSecurityPolicy({ apiOrigin: API, frameSources: FRAMES }),
    ).toBe(WITH_FRAMES);
  });
});
