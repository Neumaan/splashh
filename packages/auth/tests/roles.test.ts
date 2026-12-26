import { expectTypeOf } from "expect-type";
import { describe, expect, it } from "vitest";

import {
  ADMIN_DENIALS,
  BANNED_PUBLIC_RESULT,
  can,
  publicPageStatus,
  type Action,
  type Actor,
  type RequireOwner,
  type RequireRole,
  type Resource,
  type Role,
} from "../roles";

/**
 * Behaviour: the closed role union and the D118 matrix decide every
 * (role, resource, action) combination; the admin boundaries and the banned
 * creator 404 are explicit. Expected values are written from D118, not derived
 * from the capability table under test.
 */
const CREATOR_OWN = [
  "page",
  "link",
  "theme",
  "quiz",
  "event",
  "booking",
  "subscriber",
  "form",
  "media",
] as const satisfies readonly Resource[];

describe("role union", () => {
  it("is closed to creator and admin", () => {
    expectTypeOf<Role>().toEqualTypeOf<"creator" | "admin">();
    expect(ADMIN_DENIALS).toStrictEqual([
      "impersonate",
      "decryptGoogleTokens",
      "editCreatorContentOutsideModeration",
      "refundInPhaseOne",
    ]);
  });
});

describe("creator capabilities (D118)", () => {
  it.each(CREATOR_OWN)("may CRUD their own %s", (resource) => {
    for (const action of ["create", "read", "update", "delete"] as const) {
      expect(can("creator", resource, action)).toBe(true);
    }
  });

  it("may publish, read analytics, manage billing and delete the account", () => {
    expect(can("creator", "page", "publish")).toBe(true);
    expect(can("creator", "page", "unpublish")).toBe(true);
    expect(can("creator", "analytics", "read")).toBe(true);
    expect(can("creator", "billing", "read")).toBe(true);
    expect(can("creator", "billing", "update")).toBe(true);
    expect(can("creator", "account", "export")).toBe(true);
    expect(can("creator", "account", "delete")).toBe(true);
  });

  it.each([
    { role: "creator", resource: "creator", action: "search" },
    { role: "creator", resource: "auditLog", action: "read" },
    { role: "creator", resource: "ban", action: "ban" },
    { role: "creator", resource: "sending", action: "pause" },
    { role: "creator", resource: "override", action: "create" },
  ] as const satisfies readonly {
    role: Role;
    resource: Resource;
    action: Action;
  }[])("refuses $role → $resource:$action", ({ role, resource, action }) => {
    expect(can(role, resource, action)).toBe(false);
  });
});

describe("admin capabilities (D118)", () => {
  it.each([
    { resource: "creator", action: "search" },
    { resource: "creator", action: "read" },
    { resource: "page", action: "read" },
    { resource: "page", action: "suspend" },
    { resource: "page", action: "takedown" },
    { resource: "subscriber", action: "read" },
    { resource: "sending", action: "pause" },
    { resource: "abuseReport", action: "review" },
    { resource: "abuseReport", action: "erase" },
    { resource: "override", action: "create" },
    { resource: "ban", action: "ban" },
    { resource: "ban", action: "unban" },
    { resource: "session", action: "forceSignOut" },
    { resource: "verification", action: "resendVerification" },
    { resource: "cache", action: "purge" },
    { resource: "auditLog", action: "read" },
  ] as const satisfies readonly { resource: Resource; action: Action }[])(
    "may $resource:$action",
    ({ resource, action }) => {
      expect(can("admin", resource, action)).toBe(true);
    },
  );

  it.each([
    { resource: "page", action: "create" },
    { resource: "page", action: "publish" },
    { resource: "page", action: "update" },
    { resource: "analytics", action: "read" },
    { resource: "account", action: "delete" },
    { resource: "billing", action: "update" },
  ] as const satisfies readonly { resource: Resource; action: Action }[])(
    "refuses creator-content action $resource:$action",
    ({ resource, action }) => {
      expect(can("admin", resource, action)).toBe(false);
    },
  );
});

/**
 * Independent source of truth, written from D118 in the spec — NOT derived from
 * CAPABILITIES. If a capability is removed or added in production, this table
 * disagrees and the test fails for a real behaviour change.
 */
const ALLOWED: Readonly<Record<Role, readonly string[]>> = {
  creator: [
    ...CREATOR_OWN.flatMap((resource) =>
      ["create", "read", "update", "delete"].map(
        (action) => `${resource}:${action}`,
      ),
    ),
    "page:publish",
    "page:unpublish",
    "analytics:read",
    "billing:read",
    "billing:update",
    "account:read",
    "account:update",
    "account:delete",
    "account:export",
  ],
  admin: [
    "creator:search",
    "creator:read",
    "page:read",
    "page:suspend",
    "page:takedown",
    "page:delete",
    "subscriber:read",
    "sending:pause",
    "abuseReport:read",
    "abuseReport:review",
    "abuseReport:erase",
    "override:create",
    "override:read",
    "override:update",
    "override:delete",
    "ban:ban",
    "ban:unban",
    "session:forceSignOut",
    "verification:resendVerification",
    "cache:purge",
    "auditLog:read",
  ],
};

describe("the full matrix", () => {
  it("matches the D118 allowlist for every role × resource × action", () => {
    const roles: readonly Role[] = ["creator", "admin"];
    const resources: readonly Resource[] = [
      "page",
      "link",
      "theme",
      "quiz",
      "event",
      "booking",
      "subscriber",
      "form",
      "media",
      "analytics",
      "billing",
      "account",
      "creator",
      "sending",
      "abuseReport",
      "override",
      "ban",
      "session",
      "verification",
      "cache",
      "auditLog",
    ];
    const actions: readonly Action[] = [
      "create",
      "read",
      "update",
      "delete",
      "publish",
      "unpublish",
      "export",
      "search",
      "suspend",
      "pause",
      "review",
      "erase",
      "ban",
      "unban",
      "forceSignOut",
      "resendVerification",
      "purge",
      "takedown",
    ];
    for (const role of roles) {
      for (const resource of resources) {
        for (const action of actions) {
          expect(
            can(role, resource, action),
            `${role} ${resource}:${action}`,
          ).toBe(ALLOWED[role].includes(`${resource}:${action}`));
        }
      }
    }
  });
});

describe("guard contracts (implementations land in Spec 4)", () => {
  it("pins requireRole and requireOwner as void-returning contracts", () => {
    expectTypeOf<RequireRole>().toEqualTypeOf<
      (actor: Actor, resource: Resource, action: Action) => void
    >();
    expectTypeOf<RequireOwner>().toEqualTypeOf<
      (actor: Actor, owned: { readonly ownerId: string }) => void
    >();
  });

  it("keeps the override flag on the Actor contract", () => {
    expectTypeOf<Actor>().toMatchTypeOf<{
      readonly id: string;
      readonly role: Role;
      readonly override?: boolean | undefined;
    }>();
  });
});

describe("banned creator (D105)", () => {
  it("returns a data-free 404 and purges the cache", () => {
    expect(BANNED_PUBLIC_RESULT).toStrictEqual({
      status: 404,
      revealsExistence: false,
      purgeCache: true,
    });
    expect(publicPageStatus(true)).toBe(404);
    expect(publicPageStatus(false)).toBe(200);
  });
});

