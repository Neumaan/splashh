import { sha256Hex } from "@saas/security";

function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Canonical JSON (sorted object keys, omitted undefined object members) for
 * deterministic immutable-snapshot comparison (T07.02).
 */
export function canonicalJson(value: unknown): string {
  if (value === undefined) {
    return "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalJson(entry)).join(",")}]`;
  }
  if (isJsonRecord(value)) {
    const entries: string[] = [];
    for (const key of Object.keys(value).toSorted()) {
      const entry = value[key];
      if (entry !== undefined) {
        entries.push(`${JSON.stringify(key)}:${canonicalJson(entry)}`);
      }
    }
    return `{${entries.join(",")}}`;
  }
  if (typeof value === "function" || typeof value === "symbol") {
    return "null";
  }
  return JSON.stringify(value);
}

export function pageContentHash(document: unknown): string {
  return sha256Hex(canonicalJson(document));
}
