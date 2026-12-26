import type { GuardedHeaders } from "@saas/security";

/**
 * Pure robots.txt parsing, user-agent group selection and path matching used
 * by the link-preview named fetcher (T07.04). No regular expression is built
 * from robots patterns; wildcard matching uses a bounded dynamic program.
 */

export interface RobotsRule {
  readonly allow: boolean;
  readonly pattern: string;
}

export interface RobotsGroup {
  readonly userAgents: readonly string[];
  readonly rules: readonly RobotsRule[];
}

export type RobotsDecision =
  | { readonly allowed: true; readonly rule: RobotsRule | null }
  | { readonly allowed: false; readonly rule: RobotsRule };

const COMMENT_MARKER = "#";
const FIELD_SEPARATOR = ":";
const WILDCARD = "*";
const END_ANCHOR = "$";
const MAX_CACHE_CONTROL_SECONDS = Number.MAX_SAFE_INTEGER;
const SECONDS_PER_MS = 1000;

function normalizeLine(line: string): string {
  const commentIndex = line.indexOf(COMMENT_MARKER);
  const withoutComment =
    commentIndex === -1 ? line : line.slice(0, commentIndex);
  return withoutComment.trim();
}

interface MutableRobotsGroup {
  readonly userAgents: string[];
  readonly rules: RobotsRule[];
  acceptingRules: boolean;
}

interface RobotsLine {
  readonly field: string;
  readonly value: string;
}

function parseRobotsLine(rawLine: string): RobotsLine | null {
  const line = normalizeLine(rawLine);
  if (line.length === 0) {
    return null;
  }
  const separator = line.indexOf(FIELD_SEPARATOR);
  if (separator === -1) {
    return null;
  }
  return {
    field: line.slice(0, separator).trim().toLowerCase(),
    value: line.slice(separator + 1).trim(),
  };
}

function applyRobotsLine(
  groups: MutableRobotsGroup[],
  current: MutableRobotsGroup | undefined,
  line: RobotsLine,
): MutableRobotsGroup | undefined {
  if (line.field === "user-agent") {
    if (line.value.length === 0) {
      return current;
    }
    if (current === undefined || current.acceptingRules) {
      const group: MutableRobotsGroup = {
        userAgents: [line.value],
        rules: [],
        acceptingRules: false,
      };
      groups.push(group);
      return group;
    }
    current.userAgents.push(line.value);
    return current;
  }
  if (line.field !== "allow" && line.field !== "disallow") {
    return current;
  }
  if (current === undefined) {
    return current;
  }
  current.acceptingRules = true;
  if (line.value.length > 0) {
    current.rules.push({ allow: line.field === "allow", pattern: line.value });
  }
  return current;
}

/**
 * Parses robots.txt into groups. Consecutive `user-agent` lines share one
 * group's rules; unknown fields and fields before the first user-agent are
 * ignored. An empty `disallow` adds no restriction.
 */
export function parseRobots(body: string): readonly RobotsGroup[] {
  const text = body.startsWith("\uFEFF") ? body.slice(1) : body;
  const groups: MutableRobotsGroup[] = [];
  let current: MutableRobotsGroup | undefined;

  for (const rawLine of text.split(/\r\n|\r|\n/u)) {
    if (rawLine.trim().length === 0) {
      current = undefined;
      continue;
    }
    const line = parseRobotsLine(rawLine);
    if (line === null) {
      // Comment-only lines never split a group.
      continue;
    }
    current = applyRobotsLine(groups, current, line);
  }

  return groups.map((group) => ({
    userAgents: group.userAgents,
    rules: group.rules,
  }));
}

function productTokenOf(userAgent: string): string {
  const slash = userAgent.indexOf("/");
  return (slash === -1 ? userAgent : userAgent.slice(0, slash)).trim();
}

function agentMatches(agent: string, productToken: string): boolean {
  const normalized = agent.trim().toLowerCase();
  if (normalized === WILDCARD) {
    return false;
  }
  const agentToken = productTokenOf(normalized).toLowerCase();
  if (agentToken.length === 0) {
    return false;
  }
  return productToken.toLowerCase().startsWith(agentToken);
}

/**
 * Selects the rules for the named fetcher's product token. A matching
 * specific group overrides the `*` groups even when the specific group has no
 * rules; otherwise the `*` groups apply.
 */
export function selectRobotsRules(
  groups: readonly RobotsGroup[],
  userAgent: string,
): readonly RobotsRule[] {
  const productToken = productTokenOf(userAgent);
  const specific = groups.filter((group) =>
    group.userAgents.some((agent) => agentMatches(agent, productToken)),
  );
  if (specific.length > 0) {
    return specific.flatMap((group) => group.rules);
  }
  return groups
    .filter((group) =>
      group.userAgents.some((agent) => agent.trim() === WILDCARD),
    )
    .flatMap((group) => group.rules);
}

function advancePatternRow(
  previous: readonly boolean[],
  path: string,
  char: string,
): boolean[] {
  const next = Array.from({ length: path.length + 1 }, () => false);
  if (char === WILDCARD) {
    let reachable = false;
    for (let index = 0; index <= path.length; index += 1) {
      reachable = reachable || (previous[index] ?? false);
      next[index] = reachable;
    }
    return next;
  }
  for (let index = 1; index <= path.length; index += 1) {
    next[index] = (previous[index - 1] ?? false) && path[index - 1] === char;
  }
  return next;
}

/**
 * Matches a robots pattern without constructing a regular expression. `*`
 * matches any run of characters; a trailing `$` anchors the end of the path;
 * otherwise the pattern matches a prefix of the path.
 */
export function robotsPatternMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith(END_ANCHOR);
  const core = anchored ? pattern.slice(0, -1) : pattern;
  let previous = Array.from({ length: path.length + 1 }, () => false);
  previous[0] = true;
  for (const char of core) {
    previous = advancePatternRow(previous, path, char);
  }
  if (anchored) {
    return previous[path.length] === true;
  }
  return previous.some((matched) => matched);
}

/**
 * Evaluates a URL path (pathname plus query) against the selected rules. The
 * longest matching pattern wins; an Allow wins a length tie.
 */
export function evaluateRobotsRules(
  rules: readonly RobotsRule[],
  path: string,
): RobotsDecision {
  let winner: RobotsRule | null = null;
  for (const rule of rules) {
    if (!robotsPatternMatches(rule.pattern, path)) {
      continue;
    }
    if (winner === null) {
      winner = rule;
      continue;
    }
    if (rule.pattern.length > winner.pattern.length) {
      winner = rule;
    } else if (
      rule.pattern.length === winner.pattern.length &&
      rule.allow &&
      !winner.allow
    ) {
      winner = rule;
    }
  }
  if (winner === null) {
    return { allowed: true, rule: null };
  }
  return winner.allow
    ? { allowed: true, rule: winner }
    : { allowed: false, rule: winner };
}

export function robotsPathOf(url: URL): string {
  return `${url.pathname}${url.search}`;
}

export function evaluateRobotsForUrl(
  groups: readonly RobotsGroup[],
  userAgent: string,
  url: URL,
): RobotsDecision {
  return evaluateRobotsRules(
    selectRobotsRules(groups, userAgent),
    robotsPathOf(url),
  );
}

function parseDirectiveSeconds(
  directives: readonly string[],
  name: string,
): number | null {
  for (const directive of directives) {
    const separator = directive.indexOf("=");
    if (separator === -1) {
      continue;
    }
    if (directive.slice(0, separator).trim() !== name) {
      continue;
    }
    const raw = directive
      .slice(separator + 1)
      .trim()
      .replace(/^"|"$/gu, "");
    if (!/^\d+$/u.test(raw)) {
      return null;
    }
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < 0) {
      return null;
    }
    return Math.min(value, MAX_CACHE_CONTROL_SECONDS);
  }
  return null;
}

function parseNonNegativeSeconds(value: string | undefined): number {
  if (value === undefined) {
    return 0;
  }
  const trimmed = value.trim();
  if (!/^\d+$/u.test(trimmed)) {
    return 0;
  }
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function cacheControlDirectives(headers: GuardedHeaders): readonly string[] {
  const cacheControl = headers["cache-control"] ?? "";
  return cacheControl
    .split(",")
    .map((directive) => directive.trim().toLowerCase())
    .filter((directive) => directive.length > 0);
}

/**
 * `no-store` responses must never enter the robots cache. `no-cache` may keep
 * validators only as a stale record that must be revalidated before use.
 */
export function robotsResponseStorable(headers: GuardedHeaders): boolean {
  return !cacheControlDirectives(headers).includes("no-store");
}

/**
 * Computes how many seconds a robots permission stays fresh: at most the
 * configured one-hour cap, shorter `Cache-Control` (`s-maxage` then
 * `max-age`) or `Expires` freshness, minus any existing `Age`. `no-store` and
 * `no-cache` yield zero.
 */
export function robotsFreshnessSeconds(
  headers: GuardedHeaders,
  maxSeconds: number,
  nowMs: number,
): number {
  const cap = Math.max(0, Math.floor(maxSeconds));
  if (cap === 0) {
    return 0;
  }
  const directives = cacheControlDirectives(headers);
  if (
    directives.some(
      (directive) => directive === "no-store" || directive === "no-cache",
    )
  ) {
    return 0;
  }
  let lifetime: number | null = null;
  const sharedMaxAge = parseDirectiveSeconds(directives, "s-maxage");
  if (sharedMaxAge !== null) {
    lifetime = sharedMaxAge;
  } else {
    const maxAge = parseDirectiveSeconds(directives, "max-age");
    if (maxAge !== null) {
      lifetime = maxAge;
    }
  }
  if (lifetime === null) {
    const expires = headers["expires"];
    if (expires !== undefined) {
      const expiresMs = Date.parse(expires);
      if (Number.isNaN(expiresMs)) {
        // An unparsable Expires is already stale, per RFC 9111.
        lifetime = 0;
      } else {
        const date = headers["date"];
        const dateMs = date === undefined ? Number.NaN : Date.parse(date);
        const baseMs = Number.isNaN(dateMs) ? nowMs : dateMs;
        lifetime = Math.max(0, (expiresMs - baseMs) / SECONDS_PER_MS);
      }
    }
  }
  if (lifetime === null) {
    lifetime = cap;
  }
  const clamped = Math.min(Math.max(0, lifetime), cap);
  const age = parseNonNegativeSeconds(headers["age"]);
  return Math.max(0, Math.floor(clamped) - age);
}
