import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import { AppError } from "@saas/errors";

import {
  can,
  type Action,
  type Actor,
  type Owned,
  type Resource,
} from "../roles";

const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const RECENT_AUTH_MS =
  limits.auth.recentAuthMinutes * SECONDS_PER_MINUTE * MS_PER_SECOND;

/**
 * Runtime capability enforcement (D84, D118, D196). Admin actions additionally
 * require enrolled TOTP 2FA.
 */
export function requireRole(
  actor: Actor,
  resource: Resource,
  action: Action,
): void {
  if (actor.role === "admin" && actor.twoFactorEnabled !== true) {
    throw new AppError("FORBIDDEN", "Admin 2FA enrollment required");
  }
  if (!can(actor.role, resource, action)) {
    throw new AppError("FORBIDDEN", "Insufficient role permissions");
  }
}

/** Runtime ownership guard complementing `@saas/db` `ownedBy` (D139). */
export function requireOwner(actor: Actor, owned: Owned): void {
  if (actor.id.length === 0 || actor.id !== owned.ownerId) {
    throw new AppError("FORBIDDEN", "Resource ownership mismatch");
  }
}

/**
 * Checks whether `lastVerifiedAt` sits inside the live 10-minute recent-auth
 * window `[now - 10m, now]` without relying on `cookieCache` (D202c).
 */
export function isSessionFresh(lastVerifiedAt: Date, now: Date): boolean {
  const ageMs = now.getTime() - lastVerifiedAt.getTime();
  return ageMs >= 0 && ageMs <= RECENT_AUTH_MS;
}

export function requireFreshAuth(lastVerifiedAt: Date, now: Date): void {
  if (!isSessionFresh(lastVerifiedAt, now)) {
    throw new AppError("UNAUTHENTICATED", "Recent authentication required");
  }
}

/**
 * Prevents pre-hijacking via Google OAuth auto-linking when an email+password
 * account exists with `emailVerified: false` (D187, D197).
 */
export function assertAutoLinkAllowed(existingUser: {
  readonly emailVerified: boolean;
}): void {
  if (!existingUser.emailVerified) {
    throw new AppError(
      "CONFLICT",
      "Sign in with your password to link Google in account settings",
    );
  }
}

export function assertPasswordSignUpEmailAvailable(
  existingUser:
    { readonly id: string; readonly emailVerified: boolean } | undefined,
): void {
  if (existingUser !== undefined) {
    throw new AppError(
      "CONFLICT",
      "An account already exists for this email; sign in with Google",
    );
  }
}

export function assertValidTimezone(timezone: string): string {
  const normalized = timezone.trim();
  try {
    Intl.DateTimeFormat(site.languages.formattingLocale, {
      timeZone: normalized,
    }).resolvedOptions();
  } catch {
    throw new AppError("VALIDATION_FAILED", "Invalid IANA timezone");
  }
  return normalized;
}

const JWT_SEGMENT_COUNT = 3;

function decodeJwtPayload(segment: string): { readonly value: unknown } | null {
  try {
    return {
      value: JSON.parse(Buffer.from(segment, "base64url").toString("utf8")),
    };
  } catch {
    return null;
  }
}

/**
 * Reads Google ID token `auth_time` claim (seconds since Unix epoch) from a
 * verified JWT without mutating timestamps (`D202c`).
 */
export function extractGoogleAuthTime(idToken: string): Date | undefined {
  const parts = idToken.split(".");
  if (parts.length !== JWT_SEGMENT_COUNT) {
    return undefined;
  }
  const decoded = decodeJwtPayload(String(parts[1]));
  if (decoded === null) {
    return undefined;
  }
  const parsed = decoded.value;
  if (parsed === null || typeof parsed !== "object") {
    return undefined;
  }
  const authTime: unknown = Reflect.get(parsed, "auth_time");
  if (typeof authTime !== "number" || authTime <= 0) {
    return undefined;
  }
  return new Date(authTime * MS_PER_SECOND);
}
