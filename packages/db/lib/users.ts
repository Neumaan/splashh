import { AppError } from "@saas/errors";
import { and, desc, eq, isNull, ne } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { ownedBy } from "./owned-by";
import { schema } from "../schema";

type Db = NodePgDatabase<typeof schema>;
type DbTransaction = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type UserRole = (typeof schema.userRole.enumValues)[number];
export type OnboardingStep = (typeof schema.onboardingStep.enumValues)[number];

export interface UserSessionState {
  readonly id: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly name: string;
  readonly role: UserRole;
  readonly banned: boolean;
  readonly banReason: string | null;
  readonly banExpires: Date | null;
  readonly twoFactorEnabled: boolean;
  readonly timezone: string;
  readonly ageConfirmedAt: Date | null;
  readonly termsAcceptedAt: Date | null;
  readonly termsVersion: string | null;
  readonly onboardingStep: OnboardingStep;
  readonly onboardingCompletedAt: Date | null;
  readonly deletionRequestedAt: Date | null;
  readonly deletionScheduledFor: Date | null;
  readonly hasPassword: boolean;
  readonly linkedProviders: readonly ("credential" | "google")[];
}

export interface LiveSessionInfo {
  readonly id: string;
  readonly userId: string;
  readonly expiresAt: Date;
  readonly lastVerifiedAt: Date;
}

export interface SessionListItem {
  readonly id: string;
  readonly userAgent: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly expiresAt: Date;
}

function toProviders(
  rows: readonly {
    readonly providerId: string;
    readonly password: string | null;
  }[],
): {
  hasPassword: boolean;
  linkedProviders: ("credential" | "google")[];
} {
  const providers = new Set<"credential" | "google">();
  let hasPassword = false;
  for (const row of rows) {
    if (row.providerId === "credential" || row.providerId === "google") {
      providers.add(row.providerId);
    }
    if (row.password !== null && row.password.length > 0) {
      hasPassword = true;
    }
  }
  return { hasPassword, linkedProviders: [...providers] };
}

export async function findUserByEmail(
  db: Db,
  email: string,
): Promise<
  | {
      readonly id: string;
      readonly email: string;
      readonly emailVerified: boolean;
    }
  | undefined
> {
  const rows = await db
    .select({
      id: schema.user.id,
      email: schema.user.email,
      emailVerified: schema.user.emailVerified,
    })
    .from(schema.user)
    .where(eq(schema.user.email, email.toLowerCase()))
    .limit(1);
  return rows[0];
}

export async function findUserSessionState(
  db: Db,
  userId: string,
): Promise<UserSessionState | undefined> {
  const [row] = await db
    .select({
      id: schema.user.id,
      email: schema.user.email,
      emailVerified: schema.user.emailVerified,
      name: schema.user.name,
      role: schema.user.role,
      banned: schema.user.banned,
      banReason: schema.user.banReason,
      banExpires: schema.user.banExpires,
      twoFactorEnabled: schema.user.twoFactorEnabled,
      timezone: schema.user.timezone,
      ageConfirmedAt: schema.user.ageConfirmedAt,
      termsAcceptedAt: schema.user.termsAcceptedAt,
      termsVersion: schema.user.termsVersion,
      onboardingStep: schema.user.onboardingStep,
      onboardingCompletedAt: schema.user.onboardingCompletedAt,
      deletionRequestedAt: schema.user.deletionRequestedAt,
      deletionScheduledFor: schema.user.deletionScheduledFor,
    })
    .from(schema.user)
    .where(eq(schema.user.id, userId))
    .limit(1);
  if (row === undefined) {
    return undefined;
  }
  const accounts = await db
    .select({
      providerId: schema.account.providerId,
      password: schema.account.password,
    })
    .from(schema.account)
    .where(ownedBy(schema.account, userId));
  return { ...row, ...toProviders(accounts) };
}

export async function findLiveSession(
  db: Db,
  sessionId: string,
  userId: string,
): Promise<LiveSessionInfo | undefined> {
  const rows = await db
    .select({
      id: schema.session.id,
      userId: schema.session.userId,
      expiresAt: schema.session.expiresAt,
      lastVerifiedAt: schema.session.lastVerifiedAt,
    })
    .from(schema.session)
    .where(
      and(eq(schema.session.id, sessionId), ownedBy(schema.session, userId)),
    )
    .limit(1);
  return rows[0];
}

export async function touchSessionVerifiedAt(
  db: Db,
  sessionId: string,
  userId: string,
  verifiedAt: Date,
): Promise<void> {
  await db
    .update(schema.session)
    .set({ lastVerifiedAt: verifiedAt, updatedAt: verifiedAt })
    .where(
      and(eq(schema.session.id, sessionId), ownedBy(schema.session, userId)),
    );
}

export async function touchLatestUserSessionVerifiedAt(
  db: Db,
  userId: string,
  verifiedAt: Date,
): Promise<void> {
  const [latest] = await db
    .select({ id: schema.session.id })
    .from(schema.session)
    .where(ownedBy(schema.session, userId))
    .orderBy(desc(schema.session.createdAt))
    .limit(1);
  if (latest === undefined) {
    return;
  }
  await touchSessionVerifiedAt(db, latest.id, userId, verifiedAt);
}

export function listUserSessions(
  db: Db,
  userId: string,
): Promise<SessionListItem[]> {
  return db
    .select({
      id: schema.session.id,
      userAgent: schema.session.userAgent,
      createdAt: schema.session.createdAt,
      updatedAt: schema.session.updatedAt,
      expiresAt: schema.session.expiresAt,
    })
    .from(schema.session)
    .where(ownedBy(schema.session, userId))
    .orderBy(desc(schema.session.createdAt));
}

export async function revokeUserSession(
  db: Db,
  sessionId: string,
  userId: string,
): Promise<boolean> {
  const deleted = await db
    .delete(schema.session)
    .where(
      and(eq(schema.session.id, sessionId), ownedBy(schema.session, userId)),
    )
    .returning({ id: schema.session.id });
  return deleted.length > 0;
}

export async function revokeOtherUserSessions(
  db: Db,
  currentSessionId: string,
  userId: string,
): Promise<number> {
  const deleted = await db
    .delete(schema.session)
    .where(
      and(
        ownedBy(schema.session, userId),
        ne(schema.session.id, currentSessionId),
      ),
    )
    .returning({ id: schema.session.id });
  return deleted.length;
}

export async function completeUserConsent(
  db: Db,
  input: {
    readonly userId: string;
    readonly termsVersion: string;
    readonly timezone: string;
    readonly now: Date;
  },
): Promise<UserSessionState | undefined> {
  await db
    .update(schema.user)
    .set({
      ageConfirmedAt: input.now,
      termsAcceptedAt: input.now,
      termsVersion: input.termsVersion,
      timezone: input.timezone,
      onboardingStep: "slug",
      updatedAt: input.now,
    })
    .where(eq(schema.user.id, input.userId));
  return findUserSessionState(db, input.userId);
}

export async function deleteIncompleteConsentUser(
  db: Pick<Db, "delete">,
  userId: string,
): Promise<boolean> {
  const deleted = await db
    .delete(schema.user)
    .where(
      and(
        eq(schema.user.id, userId),
        isNull(schema.user.termsAcceptedAt),
        isNull(schema.user.ageConfirmedAt),
      ),
    )
    .returning({ id: schema.user.id });
  return deleted.length > 0;
}

export async function updateUserProfile(
  db: Db,
  input: {
    readonly userId: string;
    readonly name: string;
    readonly timezone: string;
    readonly now: Date;
  },
): Promise<UserSessionState | undefined> {
  await db
    .update(schema.user)
    .set({ name: input.name, timezone: input.timezone, updatedAt: input.now })
    .where(eq(schema.user.id, input.userId));
  return findUserSessionState(db, input.userId);
}

export async function updateUserEmail(
  db: Db,
  input: {
    readonly userId: string;
    readonly newEmail: string;
    readonly now: Date;
  },
): Promise<
  | {
      readonly ok: true;
      readonly previousEmail: string;
      readonly session: UserSessionState;
    }
  | { readonly ok: false; readonly reason: "not-found" | "conflict" }
> {
  const normalized = input.newEmail.trim().toLowerCase();
  const current = await findUserSessionState(db, input.userId);
  if (current === undefined) {
    return { ok: false, reason: "not-found" };
  }
  if (current.email === normalized) {
    return { ok: true, previousEmail: current.email, session: current };
  }
  const existing = await findUserByEmail(db, normalized);
  if (existing !== undefined && existing.id !== input.userId) {
    return { ok: false, reason: "conflict" };
  }
  await db
    .update(schema.user)
    .set({ email: normalized, updatedAt: input.now })
    .where(eq(schema.user.id, input.userId));
  const updated = await findUserSessionState(db, input.userId);
  if (updated === undefined) {
    return { ok: false, reason: "not-found" };
  }
  return { ok: true, previousEmail: current.email, session: updated };
}

export async function findLatestGoogleIdToken(
  db: Db,
  userId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ idToken: schema.account.idToken })
    .from(schema.account)
    .where(
      and(
        ownedBy(schema.account, userId),
        eq(schema.account.providerId, "google"),
      ),
    )
    .orderBy(desc(schema.account.updatedAt))
    .limit(1);
  return row?.idToken ?? null;
}

export async function unlinkUserProvider(
  db: Db,
  input: { readonly userId: string; readonly providerId: "google" },
): Promise<
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "no-password" | "not-linked" }
> {
  const state = await findUserSessionState(db, input.userId);
  if (state === undefined || !state.hasPassword) {
    return { ok: false, reason: "no-password" };
  }
  const deleted = await db
    .delete(schema.account)
    .where(
      and(
        ownedBy(schema.account, input.userId),
        eq(schema.account.providerId, input.providerId),
      ),
    )
    .returning({ id: schema.account.id });
  return deleted.length > 0
    ? { ok: true }
    : { ok: false, reason: "not-linked" };
}

export async function updateUserOnboardingStep(
  db: Db,
  input: {
    readonly userId: string;
    readonly step: OnboardingStep;
    readonly now: Date;
  },
): Promise<UserSessionState | undefined> {
  const completedAt = input.step === "completed" ? input.now : null;
  await db
    .update(schema.user)
    .set({
      onboardingStep: input.step,
      ...(completedAt === null ? {} : { onboardingCompletedAt: completedAt }),
      updatedAt: input.now,
    })
    .where(eq(schema.user.id, input.userId));
  return findUserSessionState(db, input.userId);
}

export async function bootstrapAdminRole(
  db: Db,
  email: string,
  now: Date,
): Promise<boolean> {
  const updated = await db
    .update(schema.user)
    .set({ role: "admin", updatedAt: now })
    .where(eq(schema.user.email, email.trim().toLowerCase()))
    .returning({ id: schema.user.id });
  return updated.length > 0;
}

export function operatorResetTwoFactor(
  db: Db,
  email: string,
  now: Date,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [target] = await tx
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.email, email.trim().toLowerCase()))
      .limit(1);
    if (target === undefined) {
      return false;
    }
    await tx
      .delete(schema.twoFactor)
      .where(ownedBy(schema.twoFactor, target.id));
    await tx
      .update(schema.user)
      .set({ twoFactorEnabled: false, updatedAt: now })
      .where(eq(schema.user.id, target.id));
    return true;
  });
}

export async function disableUserTwoFactor(
  db: Db,
  userId: string,
  now: Date,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(schema.twoFactor).where(ownedBy(schema.twoFactor, userId));
    await tx
      .update(schema.user)
      .set({ twoFactorEnabled: false, updatedAt: now })
      .where(eq(schema.user.id, userId));
  });
}

export async function findTwoFactorRecord(
  db: Db,
  userId: string,
): Promise<
  { readonly secret: string; readonly backupCodes: string } | undefined
> {
  const [row] = await db
    .select({
      secret: schema.twoFactor.secret,
      backupCodes: schema.twoFactor.backupCodes,
    })
    .from(schema.twoFactor)
    .where(ownedBy(schema.twoFactor, userId))
    .limit(1);
  return row;
}

export async function findClerkIdByUserId(
  db: Db,
  userId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ clerkUserId: schema.user.clerkUserId })
    .from(schema.user)
    .where(eq(schema.user.id, userId))
    .limit(1);
  return row?.clerkUserId ?? null;
}

const CLERK_SESSION_TOKEN_PREFIX = "clerk:";

function clerkSessionToken(clerkSessionId: string): string {
  return `${CLERK_SESSION_TOKEN_PREFIX}${clerkSessionId}`;
}

export async function findClerkSessionVerifiedAt(
  db: Db,
  clerkSessionId: string,
  userId: string,
): Promise<Date | undefined> {
  const [row] = await db
    .select({ lastVerifiedAt: schema.session.lastVerifiedAt })
    .from(schema.session)
    .where(
      and(
        eq(schema.session.token, clerkSessionToken(clerkSessionId)),
        ownedBy(schema.session, userId),
      ),
    )
    .limit(1);
  return row?.lastVerifiedAt;
}

export async function touchClerkSessionVerifiedAt(
  db: Db,
  clerkSessionId: string,
  userId: string,
  verifiedAt: Date,
  expiresAt: Date,
): Promise<void> {
  const token = clerkSessionToken(clerkSessionId);
  await db
    .insert(schema.session)
    .values({
      userId,
      token,
      expiresAt,
      lastVerifiedAt: verifiedAt,
      createdAt: verifiedAt,
      updatedAt: verifiedAt,
    })
    .onConflictDoUpdate({
      target: schema.session.token,
      set: {
        lastVerifiedAt: verifiedAt,
        expiresAt,
        updatedAt: verifiedAt,
      },
      where: ownedBy(schema.session, userId),
    });
}

export async function findUserByClerkId(
  db: Db,
  clerkUserId: string,
): Promise<{ readonly id: string } | undefined> {
  const [row] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.clerkUserId, clerkUserId))
    .limit(1);
  return row;
}

export interface UpsertClerkUserInput {
  readonly clerkUserId: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly name: string;
  readonly image?: string | null | undefined;
  readonly twoFactorEnabled?: boolean | undefined;
  readonly now: Date;
}

/**
 * Resolves a verified Clerk identity to an internal UUIDv7 `user.id` row (D10).
 * Only links to an existing unlinked account when the Clerk email is verified
 * (prevents pre-hijack takeover), and handles concurrent first sign-ins safely.
 */
interface ClerkProfileUpdate {
  readonly emailVerified: boolean;
  readonly name: string;
  readonly image: string | null;
  readonly twoFactorEnabled: boolean;
  readonly updatedAt: Date;
}

async function syncExistingClerkUser(
  tx: DbTransaction,
  byClerkId: string,
  normalizedEmail: string,
  profileFields: ClerkProfileUpdate,
): Promise<string> {
  const [collision] = await tx
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(
      and(
        eq(schema.user.email, normalizedEmail),
        ne(schema.user.id, byClerkId),
      ),
    )
    .limit(1);
  if (collision !== undefined) {
    throw new AppError("CONFLICT", "Account already exists for this email");
  }
  await tx
    .update(schema.user)
    .set({ ...profileFields, email: normalizedEmail })
    .where(eq(schema.user.id, byClerkId));
  return byClerkId;
}

async function linkOrCreateClerkUser(
  tx: DbTransaction,
  input: UpsertClerkUserInput,
  normalizedEmail: string,
  profileFields: ClerkProfileUpdate,
): Promise<string> {
  const [existingEmail] = await tx
    .select({ id: schema.user.id, clerkUserId: schema.user.clerkUserId })
    .from(schema.user)
    .where(eq(schema.user.email, normalizedEmail))
    .limit(1);
  if (existingEmail !== undefined) {
    if (
      existingEmail.clerkUserId !== null &&
      existingEmail.clerkUserId !== input.clerkUserId
    ) {
      throw new AppError(
        "CONFLICT",
        "Account already linked to another identity",
      );
    }
    if (!input.emailVerified) {
      throw new AppError(
        "CONFLICT",
        "Verify your email before linking this account",
      );
    }
    await tx
      .update(schema.user)
      .set({ ...profileFields, clerkUserId: input.clerkUserId })
      .where(eq(schema.user.id, existingEmail.id));
    return existingEmail.id;
  }
  const [inserted] = await tx
    .insert(schema.user)
    .values({
      clerkUserId: input.clerkUserId,
      email: normalizedEmail,
      ...profileFields,
      createdAt: input.now,
    })
    .onConflictDoNothing()
    .returning({ id: schema.user.id });
  if (inserted !== undefined) {
    return inserted.id;
  }
  const [raced] = await tx
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.clerkUserId, input.clerkUserId))
    .limit(1);
  if (raced === undefined) {
    throw new AppError("CONFLICT", "Account already exists for this email");
  }
  return raced.id;
}

export function upsertClerkUser(
  db: Db,
  input: UpsertClerkUserInput,
): Promise<string> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const profileFields: ClerkProfileUpdate = {
    emailVerified: input.emailVerified,
    name: input.name,
    image: input.image ?? null,
    twoFactorEnabled: input.twoFactorEnabled ?? false,
    updatedAt: input.now,
  };

  return db.transaction(async (tx) => {
    const [byClerk] = await tx
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.clerkUserId, input.clerkUserId))
      .limit(1);
    if (byClerk !== undefined) {
      return syncExistingClerkUser(
        tx,
        byClerk.id,
        normalizedEmail,
        profileFields,
      );
    }
    return linkOrCreateClerkUser(tx, input, normalizedEmail, profileFields);
  });
}
