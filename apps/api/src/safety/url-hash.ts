import { limits } from "@saas/config/limits";
import { sha256Hex } from "@saas/security";

export interface UrlHashCandidate {
  readonly expression: string;
  readonly fullHashHex: string;
  readonly prefixHex: string;
}

const PREFIX_HEX_CHARS = 8; // 4 bytes = 8 lowercase hex characters
const MIN_SPLIT_LABELS = 2;
const ROOT_LABEL_OFFSET = 2;
const IPV4_PATTERN = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function parseUrlSafely(rawUrl: string): URL | null {
  if (!URL.canParse(rawUrl)) {
    return null;
  }
  return new URL(rawUrl);
}

function isIpLiteral(hostname: string): boolean {
  return (
    IPV4_PATTERN.test(hostname) ||
    (hostname.startsWith("[") && hostname.endsWith("]"))
  );
}

function normalizeHost(rawHostname: string): string {
  return rawHostname.replace(/\.+$/, "").toLowerCase();
}

function hostSuffixes(hostname: string): string[] {
  const host = normalizeHost(hostname);
  if (host.length === 0) {
    return [];
  }
  if (isIpLiteral(host)) {
    return [host];
  }
  const labels = host.split(".").filter((part) => part.length > 0);
  if (labels.length <= MIN_SPLIT_LABELS) {
    return [labels.join(".")];
  }
  const suffixes = [labels.join(".")];
  const start = Math.max(1, labels.length - limits.safety.hashMaxHostSuffixes);
  for (let i = start; i <= labels.length - ROOT_LABEL_OFFSET; i += 1) {
    suffixes.push(labels.slice(i).join("."));
  }
  return [...new Set(suffixes)];
}

function pathVariants(url: URL): string[] {
  const rawPath = url.pathname.length === 0 ? "/" : url.pathname;
  const fullWithQuery = `${rawPath}${url.search}`;
  const variants = new Set<string>([fullWithQuery, rawPath]);

  const segments = rawPath.split("/").filter((seg) => seg.length > 0);
  const maxSegments = Math.min(
    segments.length,
    limits.safety.hashMaxPathComponents - 1,
  );
  let prefix = "/";
  variants.add(prefix);
  for (let i = 0; i < maxSegments; i += 1) {
    prefix += `${segments[i] ?? ""}/`;
    variants.add(prefix);
  }
  return [...variants];
}

/**
 * Generates canonical Safe Browsing / Web Risk host-suffix + path-prefix
 * hash candidates without exposing raw URLs across network calls.
 */
export function buildUrlHashCandidates(rawUrl: string): UrlHashCandidate[] {
  const parsed = parseUrlSafely(rawUrl);
  if (
    parsed === null ||
    (parsed.protocol !== "https:" && parsed.protocol !== "http:")
  ) {
    return [];
  }

  const hosts = hostSuffixes(parsed.hostname);
  const paths = pathVariants(parsed);
  const seen = new Set<string>();
  const candidates: UrlHashCandidate[] = [];

  for (const host of hosts) {
    for (const path of paths) {
      const expression = `${host}${path}`;
      if (seen.has(expression)) {
        continue;
      }
      seen.add(expression);
      const fullHashHex = sha256Hex(expression);
      candidates.push({
        expression,
        fullHashHex,
        prefixHex: fullHashHex.slice(0, PREFIX_HEX_CHARS),
      });
    }
  }
  return candidates;
}

/**
 * Builds canonical lookup keys matched against supplemental curated blocklists
 * (`url:<href>`, `sha256:<hex>`, and `host:<hostname>` suffixes).
 */
export function buildSupplementalKeys(rawUrl: string): string[] {
  const keys = new Set<string>([
    `url:${rawUrl}`,
    `sha256:${sha256Hex(rawUrl)}`,
  ]);
  const parsed = parseUrlSafely(rawUrl);
  if (parsed === null) {
    return [...keys];
  }
  const canonical = parsed.toString();
  keys.add(`url:${canonical}`);
  keys.add(`sha256:${sha256Hex(canonical)}`);
  const host = normalizeHost(parsed.hostname);
  if (host.length > 0) {
    keys.add(`host:${host}`);
    for (const suffix of hostSuffixes(host)) {
      keys.add(`host:${suffix}`);
      keys.add(`domain:${suffix}`);
    }
  }
  return [...keys];
}
