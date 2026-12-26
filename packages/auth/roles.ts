/**
 * The role contract (D84, D105, D118). Pure data and pure checks: `apps/web`
 * imports this entry without pulling `@clerk/backend`, the database or Node. The
 * real helpers land in `packages/auth` in Spec 4; this file fixes the contract.
 */
export type Role = "creator" | "admin";

export type Resource =
  | "page"
  | "link"
  | "theme"
  | "quiz"
  | "event"
  | "booking"
  | "subscriber"
  | "form"
  | "media"
  | "analytics"
  | "billing"
  | "account"
  | "creator"
  | "sending"
  | "abuseReport"
  | "override"
  | "ban"
  | "session"
  | "verification"
  | "cache"
  | "auditLog";

export type Action =
  | "create"
  | "read"
  | "update"
  | "delete"
  | "publish"
  | "unpublish"
  | "export"
  | "search"
  | "suspend"
  | "pause"
  | "review"
  | "erase"
  | "ban"
  | "unban"
  | "forceSignOut"
  | "resendVerification"
  | "purge"
  | "takedown";

export interface Capability {
  readonly resource: Resource;
  readonly actions: readonly Action[];
}

/** What each role may do. Anything absent is refused (D118). */
export const CAPABILITIES: Readonly<Record<Role, readonly Capability[]>> = {
  creator: [
    {
      resource: "page",
      actions: ["create", "read", "update", "delete", "publish", "unpublish"],
    },
    {
      resource: "link",
      actions: ["create", "read", "update", "delete"],
    },
    {
      resource: "theme",
      actions: ["create", "read", "update", "delete"],
    },
    {
      resource: "quiz",
      actions: ["create", "read", "update", "delete"],
    },
    {
      resource: "event",
      actions: ["create", "read", "update", "delete"],
    },
    {
      resource: "booking",
      actions: ["create", "read", "update", "delete"],
    },
    {
      resource: "subscriber",
      actions: ["create", "read", "update", "delete"],
    },
    { resource: "form", actions: ["create", "read", "update", "delete"] },
    { resource: "media", actions: ["create", "read", "update", "delete"] },
    { resource: "analytics", actions: ["read"] },
    { resource: "billing", actions: ["read", "update"] },
    { resource: "account", actions: ["read", "update", "delete", "export"] },
  ],
  admin: [
    { resource: "creator", actions: ["search", "read"] },
    { resource: "page", actions: ["read", "suspend", "takedown", "delete"] },
    { resource: "subscriber", actions: ["read"] },
    { resource: "sending", actions: ["pause"] },
    { resource: "abuseReport", actions: ["read", "review", "erase"] },
    { resource: "override", actions: ["create", "read", "update", "delete"] },
    { resource: "ban", actions: ["ban", "unban"] },
    { resource: "session", actions: ["forceSignOut"] },
    { resource: "verification", actions: ["resendVerification"] },
    { resource: "cache", actions: ["purge"] },
    { resource: "auditLog", actions: ["read"] },
  ],
};

/** Boundaries an admin must never cross (D118). None of these have an action. */
export type AdminDenial =
  | "impersonate"
  | "decryptGoogleTokens"
  | "editCreatorContentOutsideModeration"
  | "refundInPhaseOne";

export const ADMIN_DENIALS: readonly AdminDenial[] = [
  "impersonate",
  "decryptGoogleTokens",
  "editCreatorContentOutsideModeration",
  "refundInPhaseOne",
];

/** A banned creator's public page looks exactly like a missing one (D105). */
export const BANNED_PUBLIC_RESULT = {
  status: 404,
  revealsExistence: false,
  purgeCache: true,
} as const;

export function can(role: Role, resource: Resource, action: Action): boolean {
  const capabilities = CAPABILITIES[role];
  for (const capability of capabilities) {
    if (capability.resource === resource) {
      return capability.actions.includes(action);
    }
  }
  return false;
}

const PUBLIC_PAGE_OK = 200;

export function publicPageStatus(banned: boolean): number {
  return banned ? BANNED_PUBLIC_RESULT.status : PUBLIC_PAGE_OK;
}

/** Contract only — the real helpers are wired in Spec 4. */
export interface Actor {
  readonly id: string;
  readonly role: Role;
  /** Admins must have TOTP 2FA enrolled before exercising admin actions (D196). */
  readonly twoFactorEnabled?: boolean | undefined;
  /** An admin override must be audited by the caller before it is set. */
  readonly override?: boolean;
}

export interface Owned {
  readonly ownerId: string;
}

/**
 * Contracts only. Spec 2 pins the signatures and the matrix; the real helpers
 * (which will throw AppError with the FORBIDDEN code) land here in Spec 4.
 */
export type RequireRole = (
  actor: Actor,
  resource: Resource,
  action: Action,
) => void;

export type RequireOwner = (actor: Actor, owned: Owned) => void;

