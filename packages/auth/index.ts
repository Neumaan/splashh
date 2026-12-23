import { createClerkClient } from "@clerk/backend";

export {
  assertValidTimezone,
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

const MS_PER_SECOND = 1000;

export interface VerifiedClerkSession {
  readonly clerkUserId: string;
  readonly sessionId: string;
  readonly authTime: Date;
  readonly expiresAt?: Date | null | undefined;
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
    // Only trust Clerk's explicit auth_time claim; do not fall back to `iat`
    // because short-lived JWT rotation would bypass recent-auth freshness.
    const authTime: unknown = Reflect.get(claims, "auth_time");
    if (typeof authTime === "number" && authTime > 0) {
      return new Date(authTime * MS_PER_SECOND);
    }
  }
  return STALE_EPOCH;
}

function resolveExpiresAt(claims: unknown): Date | null {
  if (claims !== null && typeof claims === "object") {
    const exp: unknown = Reflect.get(claims, "exp");
    if (typeof exp === "number" && exp > 0) {
      return new Date(exp * MS_PER_SECOND);
    }
  }
  return null;
}

const SESSION_PAGE_SIZE = 100;
const MAX_SESSION_PAGES = 10;
const HTTP_NOT_FOUND = 404;

type ClerkClientInstance = ReturnType<typeof createClerkClient>;

async function verifyClerkSession(
  client: ClerkClientInstance,
  deps: CreateClerkAuthDeps,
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
  return {
    clerkUserId: auth.userId,
    sessionId: auth.sessionId,
    authTime: resolveAuthTime(auth.sessionClaims),
    expiresAt: resolveExpiresAt(auth.sessionClaims),
  };
}

async function fetchClerkUserProfile(
  client: ClerkClientInstance,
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

async function listClerkSessions(
  client: ClerkClientInstance,
  clerkUserId: string,
): Promise<ClerkSessionSummary[]> {
  const sessions: ClerkSessionSummary[] = [];
  for (let page = 0; page < MAX_SESSION_PAGES; page += 1) {
    const result = await client.sessions.getSessionList({
      userId: clerkUserId,
      limit: SESSION_PAGE_SIZE,
      offset: page * SESSION_PAGE_SIZE,
    });
    for (const sess of result.data) {
      sessions.push({
        id: sess.id,
        createdAt: new Date(sess.createdAt),
        updatedAt: new Date(sess.updatedAt),
        expiresAt: new Date(sess.expireAt),
      });
    }
    if (result.data.length < SESSION_PAGE_SIZE) {
      break;
    }
  }
  return sessions;
}

async function deleteClerkUserIdempotent(
  client: ClerkClientInstance,
  clerkUserId: string,
): Promise<void> {
  try {
    await client.users.deleteUser(clerkUserId);
  } catch (error) {
    // Idempotent on retry (e.g. account purge job retried after Clerk deletion).
    if (
      error !== null &&
      typeof error === "object" &&
      "status" in error &&
      error.status === HTTP_NOT_FOUND
    ) {
      return;
    }
    throw error;
  }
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

  return {
    provider: "clerk" as const,
    client,
    verifySession: (request: Request) =>
      verifyClerkSession(client, deps, request),
    getUserProfile: (clerkUserId: string) =>
      fetchClerkUserProfile(client, clerkUserId),
    listSessions: (clerkUserId: string) =>
      listClerkSessions(client, clerkUserId),
    revokeSession: async (clerkUserId: string, sessionId: string) => {
      const owned = await listClerkSessions(client, clerkUserId);
      if (!owned.some((sess) => sess.id === sessionId)) {
        return false;
      }
      await client.sessions.revokeSession(sessionId);
      return true;
    },
    deleteUser: (clerkUserId: string) =>
      deleteClerkUserIdempotent(client, clerkUserId),
  };
}

export type AuthInstance = ReturnType<typeof createAuth>;
