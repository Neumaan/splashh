import { createAuth, type AuthInstance } from "@saas/auth";
import { defaults } from "@saas/config/defaults";
import { site } from "@saas/config/site";
import {
  completeUserConsent,
  upsertClerkUser,
  type PlatformDb,
} from "@saas/db";

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const MS_PER_DAY =
  HOURS_PER_DAY * MINUTES_PER_HOUR * SECONDS_PER_MINUTE * MS_PER_SECOND;

/**
 * Builds a Clerk auth instance for real-Postgres API tests that resolves the
 * `__session=<clerkUserId>` cookie directly without contacting Clerk's API.
 */
export function createTestClerkAuth(authTimeMs: () => number): AuthInstance {
  return createAuth({
    secretKey: "sk_test_local_secret",
    publishableKey: "pk_test_local_publishable",
    authorizedParties: [site.urls.app, site.urls.marketing],
    verifyRequest: (request) => {
      const cookieHeader = request.headers.get("cookie") ?? "";
      const match = /(?:^|;\s*)__session=([^;]+)/u.exec(cookieHeader);
      if (match === null) {
        return Promise.resolve(null);
      }
      const clerkUserId = decodeURIComponent(match[1] ?? "");
      const authTime = new Date(authTimeMs());
      return Promise.resolve({
        clerkUserId,
        sessionId: `sess_${clerkUserId}`,
        authTime,
        expiresAt: new Date(authTime.getTime() + MS_PER_DAY),
      });
    },
  });
}

/**
 * Seeds a Clerk-backed user row (and optionally completes legal consent) in
 * real Postgres and returns the matching `__session` cookie header.
 */
export async function seedClerkUserCookie(
  db: PlatformDb,
  options: {
    readonly email: string;
    readonly name?: string;
    readonly timezone?: string;
    readonly consent?: boolean;
    readonly now: Date;
  },
): Promise<string> {
  const normalizedEmail = options.email.trim().toLowerCase();
  const clerkUserId = `user_clerk_${normalizedEmail.replace(/[^a-z0-9]/gu, "_")}`;
  const userId = await upsertClerkUser(db, {
    clerkUserId,
    email: normalizedEmail,
    emailVerified: true,
    name: options.name ?? "Asha",
    twoFactorEnabled: false,
    now: options.now,
  });
  if (options.consent !== false) {
    await completeUserConsent(db, {
      userId,
      termsVersion: defaults.legal.termsVersion,
      timezone: options.timezone ?? "UTC",
      now: options.now,
    });
  }
  return `__session=${encodeURIComponent(clerkUserId)}`;
}
