/**
 * Behaviours under test — Spec 4 auth guards (D84, D118, D185, D196, D197, D202c):
 *
 * - `requireRole(actor, resource, action)` throws `AppError("FORBIDDEN")` when
 *   the actor's role lacks the capability, and succeeds otherwise.
 * - `requireRole` refuses admin actions when an admin has not enrolled 2FA (`D196`).
 * - `requireOwner(actor, owned)` throws `AppError("FORBIDDEN")` when
 *   `actor.id !== owned.ownerId` or either id is empty, and succeeds on match.
 * - `isSessionFresh` / `requireFreshAuth` enforce the exact 10-minute window
 *   from `lastVerifiedAt` (never extending via rolling refreshes).
 * - `assertAutoLinkAllowed` refuses auto-linking Google onto an unverified
 *   email+password account (`D197`) and allows verified targets.
 * - `assertValidTimezone` accepts valid IANA zones (`Asia/Kolkata`, `UTC`),
 *   returns the trimmed normalized zone, and rejects unknown zone names.
 */
import { AppError } from "@saas/errors";
import { describe, expect, it } from "vitest";

import {
  assertAutoLinkAllowed,
  assertPasswordSignUpEmailAvailable,
  assertValidTimezone,
  extractGoogleAuthTime,
  isSessionFresh,
  requireFreshAuth,
  requireOwner,
  requireRole,
} from "../guards";
import type { Actor } from "../roles";

const ASHA: Actor = { id: "user-asha", role: "creator" };
const ADMIN_2FA: Actor = {
  id: "user-admin",
  role: "admin",
  twoFactorEnabled: true,
};
const ADMIN_NO_2FA: Actor = {
  id: "user-admin-pending",
  role: "admin",
  twoFactorEnabled: false,
};

describe("requireRole & admin 2FA gate", () => {
  it("allows creator own-resource action and refuses admin-only action", () => {
    expect(() => requireRole(ASHA, "page", "create")).not.toThrow();
    expect(() => requireRole(ASHA, "ban", "ban")).toThrow(AppError);
    try {
      requireRole(ASHA, "ban", "ban");
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({
        code: "FORBIDDEN",
        status: 403,
        message: "Insufficient role permissions",
      });
    }
  });

  it("refuses admin actions until TOTP 2FA is enrolled (D196)", () => {
    expect(() => requireRole(ADMIN_2FA, "ban", "ban")).not.toThrow();
    expect(() => requireRole(ADMIN_NO_2FA, "ban", "ban")).toThrow(AppError);
    expect(() =>
      requireRole({ id: "user-admin-undef", role: "admin" }, "ban", "ban"),
    ).toThrow(AppError);
    try {
      requireRole(ADMIN_NO_2FA, "ban", "ban");
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({
        code: "FORBIDDEN",
        status: 403,
        message: "Admin 2FA enrollment required",
      });
    }
  });
});

describe("requireOwner", () => {
  it("allows matching ownerId and refuses another user or empty ids", () => {
    expect(() => requireOwner(ASHA, { ownerId: "user-asha" })).not.toThrow();
    for (const [actor, owned] of [
      [ASHA, { ownerId: "user-ben" }],
      [{ id: "", role: "creator" as const }, { ownerId: "" }],
    ] as const) {
      try {
        requireOwner(actor, owned);
        expect.unreachable();
      } catch (error) {
        expect(error).toMatchObject({
          code: "FORBIDDEN",
          status: 403,
          message: "Resource ownership mismatch",
        });
      }
    }
  });
});

describe("10-minute recent-auth freshness (D202c)", () => {
  const now = new Date("2026-12-14T10:10:00.000Z");

  it("accepts sessions verified within 10 minutes inclusive and rejects older", () => {
    const exactBoundary = new Date("2026-12-14T10:00:00.000Z");
    const stale = new Date("2026-12-14T09:59:59.999Z");
    const future = new Date("2026-12-14T10:11:00.000Z");

    expect(isSessionFresh(now, now)).toBe(true);
    expect(isSessionFresh(exactBoundary, now)).toBe(true);
    expect(isSessionFresh(stale, now)).toBe(false);
    expect(isSessionFresh(future, now)).toBe(false);

    expect(() => requireFreshAuth(exactBoundary, now)).not.toThrow();
    try {
      requireFreshAuth(stale, now);
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({
        code: "UNAUTHENTICATED",
        status: 401,
        message: "Recent authentication required",
      });
    }
  });
});

describe("Google pre-hijack protection (D197)", () => {
  it("allows auto-link only when the existing user email is already verified", () => {
    expect(() => assertAutoLinkAllowed({ emailVerified: true })).not.toThrow();
    try {
      assertAutoLinkAllowed({ emailVerified: false });
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({
        code: "CONFLICT",
        status: 409,
        message:
          "Sign in with your password to link Google in account settings",
      });
    }
  });

  it("rejects email+password sign-up when an account already exists for that email", () => {
    expect(() => assertPasswordSignUpEmailAvailable(undefined)).not.toThrow();
    try {
      assertPasswordSignUpEmailAvailable({ id: "u1", emailVerified: true });
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({
        code: "CONFLICT",
        status: 409,
        message:
          "An account already exists for this email; sign in with Google",
      });
    }
  });
});

describe("IANA timezone validation", () => {
  it("accepts canonical IANA zones and rejects unknown ones", () => {
    expect(assertValidTimezone("UTC")).toBe("UTC");
    expect(assertValidTimezone("Asia/Kolkata")).toBe("Asia/Kolkata");
    expect(assertValidTimezone("America/New_York")).toBe("America/New_York");
    expect(assertValidTimezone("  Asia/Kolkata  ")).toBe("Asia/Kolkata");
    try {
      assertValidTimezone("Mars/Olympus_Mons");
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({
        code: "VALIDATION_FAILED",
        status: 400,
        message: "Invalid IANA timezone",
      });
    }
    expect(() => assertValidTimezone("")).toThrow(AppError);
    expect(() => assertValidTimezone("   ")).toThrow(AppError);
  });
});

function jwtWithPayload(payload: unknown): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `hdr.${encoded}.sig`;
}

describe("extractGoogleAuthTime (D202c)", () => {
  it("parses numeric auth_time seconds and rejects malformed or missing claims", () => {
    const authSeconds = 1_765_707_000;
    expect(
      extractGoogleAuthTime(jwtWithPayload({ auth_time: authSeconds })),
    ).toStrictEqual(new Date(authSeconds * 1000));
    expect(extractGoogleAuthTime("not-a-jwt")).toBeUndefined();
    expect(
      extractGoogleAuthTime(
        `hdr.${Buffer.from(JSON.stringify({ auth_time: authSeconds })).toString("base64url")}.sig.extra`,
      ),
    ).toBeUndefined();
    expect(extractGoogleAuthTime("a..c")).toBeUndefined();
    expect(extractGoogleAuthTime("a.!!!.c")).toBeUndefined();
    expect(extractGoogleAuthTime(jwtWithPayload(null))).toBeUndefined();
    expect(extractGoogleAuthTime(jwtWithPayload(123))).toBeUndefined();
    expect(
      extractGoogleAuthTime(jwtWithPayload({ sub: "123" })),
    ).toBeUndefined();
    expect(
      extractGoogleAuthTime(jwtWithPayload({ auth_time: 0 })),
    ).toBeUndefined();
    expect(
      extractGoogleAuthTime(jwtWithPayload({ auth_time: -5 })),
    ).toBeUndefined();
    expect(
      extractGoogleAuthTime(jwtWithPayload({ auth_time: "1765707000" })),
    ).toBeUndefined();
  });
});
