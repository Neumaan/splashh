import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import { AppError } from "@saas/errors";

export type PasswordRejectionReason =
  | "too-short"
  | "too-long"
  | "common-password";

export type PasswordPolicyResult =
  | { readonly valid: true }
  | { readonly valid: false; readonly reason: PasswordRejectionReason };

/**
 * Local blocklist of common and compromised >= 15-character passwords for phase
 * one (D188, NIST SP 800-63B-4), avoiding an external HIBP API dependency.
 */
const COMMON_PASSWORDS = new Set<string>([
  "123456789012345",
  "1234567890123456",
  "12345678901234567890",
  "password1234567",
  "password12345678",
  "qwertyuiopasdfg",
  "qwertyuiop12345",
  "correcthorsebatterystaple",
  "letmein12345678",
  "welcome12345678",
  "admin1234567890",
  "iloveyou1234567",
  `${site.name.toLowerCase()}12345678`,
  "000000000000000",
  "111111111111111",
  "aaaaaaaaaaaaaaa",
]);

/**
 * Validates length bounds (`15..128`) and checks the local blocklist after
 * whitespace trimming and lowercase normalization (D188).
 */
export function validatePasswordPolicy(password: string): PasswordPolicyResult {
  if (password.length < limits.auth.passwordMinLength) {
    return { valid: false, reason: "too-short" };
  }
  if (password.length > limits.auth.passwordMaxLength) {
    return { valid: false, reason: "too-long" };
  }
  const normalized = password.trim().toLowerCase();
  if (COMMON_PASSWORDS.has(normalized)) {
    return { valid: false, reason: "common-password" };
  }
  return { valid: true };
}

export function assertValidPassword(password: string): void {
  const result = validatePasswordPolicy(password);
  if (result.valid) {
    return;
  }
  if (result.reason === "too-short") {
    throw new AppError(
      "VALIDATION_FAILED",
      `Password must be at least ${String(limits.auth.passwordMinLength)} characters`,
    );
  }
  if (result.reason === "too-long") {
    throw new AppError(
      "VALIDATION_FAILED",
      `Password must be at most ${String(limits.auth.passwordMaxLength)} characters`,
    );
  }
  throw new AppError(
    "VALIDATION_FAILED",
    "Choose a less common password",
  );
}
