import { createClerkClient } from "@clerk/backend";

export {
  assertAutoLinkAllowed,
  assertPasswordSignUpEmailAvailable,
  assertValidTimezone,
  extractGoogleAuthTime,
  isSessionFresh,
  requireFreshAuth,
  requireOwner,
  requireRole,
} from "./lib/guards";
export {
  assertValidPassword,
  validatePasswordPolicy,
  type PasswordPolicyResult,
  type PasswordRejectionReason,
} from "./lib/password-policy";
export {
  createSecondaryStorage,
  type SecondaryStorage,
  type SecondaryStorageClient,
} from "./lib/rate-limit-storage";

const MS_PER_SECOND = 1000;

export interface VerifiedClerkSession {
  readonly clerkUserId: string;
  readonly sessionId: string;
  readonly authTime: Date;
}

export interface ClerkUserProfile {
  readonly clerkUserId: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly name: string;
  readonly image: string | null;
  readonly twoFactorEnabled: boolean;
  readonly hasPassword: boolean;
  readonly linkedProviders: readonly ("credential" | "google")[];
}

export interface ClerkSessionSummary {
  readonly id: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly expiresAt: Date;
}

export interface CreateClerkAuthDeps {
  readonly secretKey: string;
  readonly publishableKey: string;
  readonly authorizedParties?: readonly string[] | undefined;
  readonly jwtKey?: string | undefined;
  /** Optional seam for unit tests without contacting Clerk's API. */
  readonly verifyRequest?: (
    request: Request,
  ) => Promise<VerifiedClerkSession | null>;
}

function resolvePrimaryEmail(user: {
  readonly primaryEmailAddressId: string | null;
  readonly emailAddresses: readonly {
    readonly id: string;
    readonly emailAddress: string;
    readonly verification?: { readonly status?: string | null } | null;
  }[];
}): { readonly email: string; readonly verified: boolean } | null {
  const primary =
    user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId) ??
    user.emailAddresses[0];
  if (primary === undefined) {
    return null;
  }
  return {
    email: primary.emailAddress.trim().toLowerCase(),
    verified: primary.verification?.status === "verified",
  };
}

function extractProviders(user: {
  readonly passwordEnabled: boolean;
  readonly externalAccounts: readonly { readonly provider: string }[];
}): ("credential" | "google")[] {
  const providers = new Set<"credential" | "google">();
  if (user.passwordEnabled) {
    providers.add("credential");
  }
  for (const acct of user.externalAccounts) {
    if (acct.provider === "oauth_google" || acct.provider === "google") {
      providers.add("google");
    }
  }
  return [...providers];
}

const STALE_EPOCH = new Date(0);

function resolveAuthTime(claims: unknown): Date {
  if (claims !== null && typeof claims === "object") {
    // Prefer Clerk's explicit auth_time claim when present; fall back to stale
    // epoch rather than Date.now() so refreshed or claimless JWTs never bypass
    // recent-auth freshness checks.
    const authTime: unknown = Reflect.get(claims, "auth_time");
    if (typeof authTime === "number" && authTime > 0) {
      return new Date(authTime * MS_PER_SECOND);
    }
    const iat: unknown = Reflect.get(claims, "iat");
    if (typeof iat === "number" && iat > 0) {
      return new Date(iat * MS_PER_SECOND);
    }
  }
  return STALE_EPOCH;
}

/**
 * Configures Clerk authentication using `@clerk/backend`.
 * Verifies Clerk session JWTs from `__session` cookies or `Authorization: Bearer`
 * headers and exposes minimal user/session operations for `apps/api`.
 */
export function createAuth(deps: CreateClerkAuthDeps) {
  const client = createClerkClient({
    secretKey: deps.secretKey,
    publishableKey: deps.publishableKey,
  });

  async function verifySession(
    request: Request,
  ): Promise<VerifiedClerkSession | null> {
    if (deps.verifyRequest !== undefined) {
      return deps.verifyRequest(request);
    }
    const options = {
      ...(deps.authorizedParties === undefined
        ? {}
        : { authorizedParties: [...deps.authorizedParties] }),
      ...(deps.jwtKey === undefined ? {} : { jwtKey: deps.jwtKey }),
    };
    const state = await client.authenticateRequest(request, options);
    if (!state.isSignedIn) {
      return null;
    }
    const auth = state.toAuth();
    if (
      auth.tokenType !== "session_token" ||
      auth.userId === null ||
      auth.sessionId === null
    ) {
      return null;
    }
    return {
      clerkUserId: auth.userId,
      sessionId: auth.sessionId,
      authTime: resolveAuthTime(auth.sessionClaims),
    };
  }

  async function getUserProfile(
    clerkUserId: string,
  ): Promise<ClerkUserProfile | null> {
    const user = await client.users.getUser(clerkUserId);
    const primary = resolvePrimaryEmail(user);
    if (primary === null) {
      return null;
    }
    const fallbackName = primary.email.split("@")[0] ?? "Creator";
    const name = (user.fullName ?? user.firstName ?? fallbackName).trim();
    return {
      clerkUserId: user.id,
      email: primary.email,
      emailVerified: primary.verified,
      name: name.length > 0 ? name : fallbackName,
      image: user.imageUrl.length > 0 ? user.imageUrl : null,
      twoFactorEnabled: user.twoFactorEnabled,
      hasPassword: user.passwordEnabled,
      linkedProviders: extractProviders(user),
    };
  }

  async function listSessions(
    clerkUserId: string,
  ): Promise<ClerkSessionSummary[]> {
    const result = await client.sessions.getSessionList({
      userId: clerkUserId,
    });
    return result.data.map((sess) => ({
      id: sess.id,
      createdAt: new Date(sess.createdAt),
      updatedAt: new Date(sess.updatedAt),
      expiresAt: new Date(sess.expireAt),
    }));
  }

  async function revokeSession(
    clerkUserId: string,
    sessionId: string,
  ): Promise<boolean> {
    const owned = await listSessions(clerkUserId);
    if (!owned.some((sess) => sess.id === sessionId)) {
      return false;
    }
    await client.sessions.revokeSession(sessionId);
    return true;
  }

  async function deleteUser(clerkUserId: string): Promise<void> {
    await client.users.deleteUser(clerkUserId);
  }

  return {
    provider: "clerk" as const,
    client,
    verifySession,
    getUserProfile,
    listSessions,
    revokeSession,
    deleteUser,
  };
}

export type AuthInstance = ReturnType<typeof createAuth>;
