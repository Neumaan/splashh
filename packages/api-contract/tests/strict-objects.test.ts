import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";
import {
  changeEmailInputSchema,
  claimSlugInputSchema,
  completeConsentInputSchema,
  errorCodeSchema,
  onboardingStepSchema,
  roleSchema,
  sessionViewSchema,
  slugCheckInputSchema,
  systemInfoInputSchema,
  systemInfoOutputSchema,
} from "../index";

/**
 * Zod strips unknown keys by default, which turns a malicious extra field
 * (`role: "admin"`, `isVerified: true`) into a silent no-op instead of a 400.
 * Every object schema must be `z.strictObject`. The source scan reaches nested
 * modules too; the parse tests prove the declared schemas actually reject.
 */
const PACKAGE_ROOT = fileURLToPath(new URL("..", import.meta.url));
const LOOSE_OBJECT = /\bz\.object\s*\(/;

function typescriptFiles(directory: string): string[] {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return typescriptFiles(path);
    }
    return entry.name.endsWith(".ts") ? [path] : [];
  });
}

describe("contract schemas", () => {
  it("uses z.strictObject everywhere, never z.object", () => {
    const files = [
      ...typescriptFiles(join(PACKAGE_ROOT, "lib")),
      join(PACKAGE_ROOT, "index.ts"),
    ];
    const offenders = files.filter((file) =>
      LOOSE_OBJECT.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("rejects an unknown field in the system.info input", () => {
    expect(systemInfoInputSchema.safeParse({ unexpected: true }).success).toBe(
      false,
    );
  });

  it("rejects an unknown field in the system.info output", () => {
    expect(
      systemInfoOutputSchema.safeParse({
        version: "1",
        commit: "abc",
        role: "admin",
      }).success,
    ).toBe(false);
  });

  it("accepts the exact system.info output shape", () => {
    expect(
      systemInfoOutputSchema.safeParse({ version: "1", commit: "abc" }),
    ).toMatchObject({
      success: true,
      data: { version: "1", commit: "abc" },
    });
  });

  it("declares a closed error code union", () => {
    expect(errorCodeSchema.safeParse("VALIDATION_FAILED").success).toBe(true);
    expect(errorCodeSchema.safeParse("NOT_A_CODE").success).toBe(false);
  });

  it("rejects unknown fields on Spec 4 auth, consent, email and slug schemas", () => {
    expect(
      completeConsentInputSchema.safeParse({
        ageConfirmed: true,
        termsAccepted: true,
        termsVersion: "2026-12-01",
        timezone: "UTC",
        role: "admin",
      }).success,
    ).toBe(false);

    expect(
      changeEmailInputSchema.safeParse({
        newEmail: "asha@example.com",
        emailVerified: true,
      }).success,
    ).toBe(false);

    expect(
      slugCheckInputSchema.safeParse({ slug: "asha", extra: 1 }).success,
    ).toBe(false);

    expect(
      claimSlugInputSchema.safeParse({ slug: "asha", userId: "spoof" }).success,
    ).toBe(false);
  });

  it("enforces closed role and onboarding unions", () => {
    expect(roleSchema.safeParse("creator").success).toBe(true);
    expect(roleSchema.safeParse("admin").success).toBe(true);
    expect(roleSchema.safeParse("superadmin").success).toBe(false);

    expect(onboardingStepSchema.safeParse("slug").success).toBe(true);
    expect(onboardingStepSchema.safeParse("unknown").success).toBe(false);

    expect(
      sessionViewSchema.safeParse({
        id: "01950000-0000-7000-8000-000000000001",
        email: "asha@example.com",
        name: "Asha",
        role: "creator",
        timezone: "UTC",
        twoFactorEnabled: false,
        hasPassword: true,
        linkedProviders: ["credential"],
        onboardingStep: "slug",
        onboardingCompletedAt: null,
        consentRequired: false,
        deletionScheduledFor: null,
        banned: false,
        banReason: null,
        freshUntil: null,
        secret: "leaked",
      }).success,
    ).toBe(false);
  });
});
