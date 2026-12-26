import type { ShortLinkRedirectRecord } from "@saas/db";

/**
 * Pure eligibility policy for `GET /l/{code}` (T07.03 confirmed design).
 * Every request re-evaluates the current page/link row and safety evidence, so
 * a warmed lookup cache can never bypass a lifecycle or target change.
 */
export type ShortLinkEligibility =
  | { readonly kind: "eligible"; readonly targetUrl: string }
  | { readonly kind: "not_found" }
  | { readonly kind: "evidence_missing" };

const NOT_FOUND: ShortLinkEligibility = { kind: "not_found" };
const EVIDENCE_MISSING: ShortLinkEligibility = { kind: "evidence_missing" };

export function evaluateShortLinkEligibility(
  record: ShortLinkRedirectRecord,
  nowMs: number,
): ShortLinkEligibility {
  if (record.status !== "active") {
    return NOT_FOUND;
  }
  if (
    record.ownerBanned ||
    record.pageSuspended ||
    record.pageStatus !== "live" ||
    record.pagePublishedAt === null
  ) {
    return NOT_FOUND;
  }
  if (record.safetyStatus === "blocked") {
    return NOT_FOUND;
  }
  if (record.safetyStatus !== "allow") {
    return EVIDENCE_MISSING;
  }
  const matchingUrl = record.safetyCheckedUrl === record.targetUrl;
  const checkedAt = record.safetyCheckedAt !== null;
  const expiresAt = record.safetyExpiresAt;
  if (!matchingUrl || !checkedAt || expiresAt === null) {
    return EVIDENCE_MISSING;
  }
  if (expiresAt.getTime() <= nowMs) {
    return EVIDENCE_MISSING;
  }
  return { kind: "eligible", targetUrl: record.targetUrl };
}
