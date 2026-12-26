import { limits } from "@saas/config/limits";
import { sha256Hex } from "@saas/security";

import type { RobotsGroup } from "./robots";

/**
 * Narrow persistence port for link previews (T07.04). Production uses the
 * shared Upstash Redis client; tests inject an in-memory implementation of
 * this same port. The port owns both one-hour metadata/robots caches and the
 * atomic rolling job allowances so constraints cannot be raced.
 */

export type LinkPreviewJobKind = "automatic" | "manual";

export interface CachedLinkPreviewMetadata {
  readonly title: string | null;
  readonly imageAssetId: string | null;
}

export interface CachedRobotsPermission {
  readonly absent: boolean;
  readonly groups: readonly RobotsGroup[];
  readonly etag: string | null;
  readonly lastModified: string | null;
  /** Epoch ms before which this record grants permission; stale otherwise. */
  readonly freshUntilMs: number;
  /** Freshness-relevant response headers kept for a 304 renewal. */
  readonly headers: Readonly<Record<string, string>>;
}

export interface LinkPreviewJobRequest {
  readonly ownerId: string;
  readonly destinationDigest: string;
  readonly kind: LinkPreviewJobKind;
  readonly nowMs: number;
  readonly jobId: string;
}

export type LinkPreviewJobDecision =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly retryAfterSeconds: number };

export interface LinkPreviewStore {
  getMetadata(
    ownerId: string,
    destinationDigest: string,
  ): Promise<CachedLinkPreviewMetadata | null>;
  setMetadata(
    ownerId: string,
    destinationDigest: string,
    value: CachedLinkPreviewMetadata,
    ttlSeconds: number,
  ): Promise<void>;
  getRobots(originDigest: string): Promise<CachedRobotsPermission | null>;
  setRobots(
    originDigest: string,
    value: CachedRobotsPermission,
    ttlSeconds: number,
  ): Promise<void>;
  consumeJob(input: LinkPreviewJobRequest): Promise<LinkPreviewJobDecision>;
}

const KEY_PREFIX = "link-preview:v1";
const METADATA_SEGMENT = "metadata";
const ROBOTS_SEGMENT = "robots";
const QUOTA_SEGMENT = "quota";
const MANUAL_MINUTE_SEGMENT = "minute";
const MANUAL_HOUR_SEGMENT = "manual-hour";
const AUTOMATIC_HOUR_SEGMENT = "automatic-hour";
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTE_MS = SECONDS_PER_MINUTE * MS_PER_SECOND;
const HOUR_MS = SECONDS_PER_MINUTE * MINUTE_MS;
const ALLOWED = 1;
const RETRY_INDEX = 1;
const MIN_TTL_SECONDS = 1;
const MIN_RETRY_SECONDS = 1;

export function linkPreviewDestinationDigest(url: URL): string {
  return sha256Hex(url.href);
}

export function linkPreviewOriginDigest(origin: string): string {
  return sha256Hex(origin);
}

function metadataKey(ownerId: string, destinationDigest: string): string {
  return `${KEY_PREFIX}:${METADATA_SEGMENT}:${ownerId}:${destinationDigest}`;
}

function robotsKey(originDigest: string): string {
  return `${KEY_PREFIX}:${ROBOTS_SEGMENT}:${originDigest}`;
}

function minuteQuotaKey(ownerId: string, destinationDigest: string): string {
  return `${KEY_PREFIX}:${QUOTA_SEGMENT}:${MANUAL_MINUTE_SEGMENT}:${ownerId}:${destinationDigest}`;
}

function hourQuotaKey(ownerId: string, kind: LinkPreviewJobKind): string {
  const segment =
    kind === "manual" ? MANUAL_HOUR_SEGMENT : AUTOMATIC_HOUR_SEGMENT;
  return `${KEY_PREFIX}:${QUOTA_SEGMENT}:${segment}:${ownerId}`;
}

/**
 * Atomic rolling-window quota check and reservation. Hour and destination
 * windows are pruned and inspected before anything is recorded; failures are
 * counted by the caller's earlier dispatch, so no refund occurs here.
 */
const CONSUME_JOB_SCRIPT = `
local hourKey = KEYS[1]
local destKey = KEYS[2]
local now = tonumber(ARGV[1])
local minuteWindow = tonumber(ARGV[2])
local hourWindow = tonumber(ARGV[3])
local destLimit = tonumber(ARGV[4])
local hourLimit = tonumber(ARGV[5])
local member = ARGV[6]
local kind = ARGV[7]

redis.call('ZREMRANGEBYSCORE', hourKey, '-inf', now - hourWindow)
local hourCount = redis.call('ZCARD', hourKey)
local waitHour = 0
if hourCount >= hourLimit then
  local oldest = redis.call('ZRANGE', hourKey, hourCount - hourLimit, hourCount - hourLimit, 'WITHSCORES')
  local score = oldest[2]
  if score ~= nil then
    waitHour = tonumber(score) + hourWindow - now
  else
    waitHour = hourWindow
  end
end

local waitDest = 0
if kind == 'manual' then
  redis.call('ZREMRANGEBYSCORE', destKey, '-inf', now - minuteWindow)
  local destCount = redis.call('ZCARD', destKey)
  if destCount >= destLimit then
    local oldest = redis.call('ZRANGE', destKey, destCount - destLimit, destCount - destLimit, 'WITHSCORES')
    local score = oldest[2]
    if score ~= nil then
      waitDest = tonumber(score) + minuteWindow - now
    else
      waitDest = minuteWindow
    end
  end
end

if waitHour > 0 or waitDest > 0 then
  local wait = waitHour
  if waitDest > wait then wait = waitDest end
  if wait < 1 then wait = 1 end
  return {0, wait}
end

redis.call('ZADD', hourKey, now, member)
redis.call('PEXPIRE', hourKey, hourWindow)
if kind == 'manual' then
  redis.call('ZADD', destKey, now, member)
  redis.call('PEXPIRE', destKey, minuteWindow)
end
return {1, 0}
`;

export interface LinkPreviewRedisPort {
  get(key: string): Promise<unknown>;
  set(
    key: string,
    value: string,
    options?: { readonly ex?: number },
  ): Promise<unknown>;
  eval(script: string, keys: string[], args: string[]): Promise<unknown>;
}

const DEFAULT_MINUTE_LIMIT = limits.linkPreview.manualPerMinutePerDestination;
const DEFAULT_MANUAL_HOUR_LIMIT = limits.linkPreview.manualPerHourPerCreator;
const DEFAULT_AUTOMATIC_HOUR_LIMIT =
  limits.linkPreview.automaticPerHourPerCreator;

export interface LinkPreviewRedisStoreOptions {
  readonly manualPerMinutePerDestination?: number;
  readonly manualPerHourPerCreator?: number;
  readonly automaticPerHourPerCreator?: number;
}

function readStoredString(value: unknown): string | null {
  if (typeof value === "string") {
    return value;
  }
  if (value !== null && typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return null;
    }
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJsonRecord(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function parseMetadata(raw: string): CachedLinkPreviewMetadata | null {
  const record = parseJsonRecord(raw);
  if (record === null) {
    return null;
  }
  const title = record["title"];
  const imageAssetId = record["imageAssetId"];
  if (
    (title !== null && typeof title !== "string") ||
    (imageAssetId !== null && typeof imageAssetId !== "string")
  ) {
    return null;
  }
  return { title, imageAssetId };
}

function parseRobotsRule(
  value: unknown,
): { allow: boolean; pattern: string } | null {
  if (!isRecord(value)) {
    return null;
  }
  const allow = value["allow"];
  const pattern = value["pattern"];
  if (typeof allow !== "boolean" || typeof pattern !== "string") {
    return null;
  }
  return { allow, pattern };
}

function parseRobotsRules(
  values: unknown[],
): { allow: boolean; pattern: string }[] | null {
  const parsed: { allow: boolean; pattern: string }[] = [];
  for (const value of values) {
    const rule = parseRobotsRule(value);
    if (rule === null) {
      return null;
    }
    parsed.push(rule);
  }
  return parsed;
}

function parseRobotsGroup(value: unknown): RobotsGroup | null {
  if (!isRecord(value)) {
    return null;
  }
  const userAgents = value["userAgents"];
  const rules = value["rules"];
  if (
    !Array.isArray(userAgents) ||
    !Array.isArray(rules) ||
    !userAgents.every((agent) => typeof agent === "string")
  ) {
    return null;
  }
  const parsedRules = parseRobotsRules(rules);
  if (parsedRules === null) {
    return null;
  }
  return { userAgents, rules: parsedRules };
}

function parseRobotsGroups(values: unknown[]): RobotsGroup[] | null {
  const parsed: RobotsGroup[] = [];
  for (const value of values) {
    const group = parseRobotsGroup(value);
    if (group === null) {
      return null;
    }
    parsed.push(group);
  }
  return parsed;
}

function parseRobotsHeaders(
  value: unknown,
): Readonly<Record<string, string>> | null {
  if (!isRecord(value)) {
    return null;
  }
  const headers: Record<string, string> = {};
  for (const [name, headerValue] of Object.entries(value)) {
    if (typeof headerValue === "string") {
      headers[name] = headerValue;
    }
  }
  return headers;
}

function parseRobots(raw: string): CachedRobotsPermission | null {
  const record = parseJsonRecord(raw);
  if (record === null) {
    return null;
  }
  const absent = record["absent"];
  const freshUntilMs = record["freshUntilMs"];
  const headers = parseRobotsHeaders(record["headers"]);
  const groups = record["groups"];
  if (
    typeof absent !== "boolean" ||
    typeof freshUntilMs !== "number" ||
    !Number.isFinite(freshUntilMs) ||
    headers === null ||
    !Array.isArray(groups)
  ) {
    return null;
  }
  const parsedGroups = parseRobotsGroups(groups);
  if (parsedGroups === null) {
    return null;
  }
  return {
    absent,
    groups: parsedGroups,
    etag: stringOrNull(record["etag"]),
    lastModified: stringOrNull(record["lastModified"]),
    freshUntilMs,
    headers,
  };
}

function parseDecision(value: unknown): LinkPreviewJobDecision {
  if (!Array.isArray(value)) {
    return { allowed: false, retryAfterSeconds: MIN_RETRY_SECONDS };
  }
  const allowedRaw = Number(value[0]);
  if (allowedRaw === ALLOWED) {
    return { allowed: true };
  }
  const retryMs = Number(value[RETRY_INDEX]);
  const safeMs =
    Number.isFinite(retryMs) && retryMs > 0 ? retryMs : MS_PER_SECOND;
  return {
    allowed: false,
    retryAfterSeconds: Math.max(
      MIN_RETRY_SECONDS,
      Math.ceil(safeMs / MS_PER_SECOND),
    ),
  };
}

interface RedisStoreLimits {
  readonly minute: number;
  readonly manualHour: number;
  readonly automaticHour: number;
}

async function readCachedMetadata(
  redis: LinkPreviewRedisPort,
  ownerId: string,
  destinationDigest: string,
): Promise<CachedLinkPreviewMetadata | null> {
  const raw = readStoredString(
    await redis.get(metadataKey(ownerId, destinationDigest)),
  );
  return raw === null ? null : parseMetadata(raw);
}

async function writeCachedValue(
  redis: LinkPreviewRedisPort,
  key: string,
  value: unknown,
  ttlSeconds: number,
): Promise<void> {
  if (ttlSeconds <= 0) {
    return;
  }
  await redis.set(key, JSON.stringify(value), {
    ex: Math.max(MIN_TTL_SECONDS, Math.floor(ttlSeconds)),
  });
}

async function readCachedRobots(
  redis: LinkPreviewRedisPort,
  originDigest: string,
): Promise<CachedRobotsPermission | null> {
  const raw = readStoredString(await redis.get(robotsKey(originDigest)));
  return raw === null ? null : parseRobots(raw);
}

async function consumeRedisJob(
  redis: LinkPreviewRedisPort,
  configured: RedisStoreLimits,
  input: LinkPreviewJobRequest,
): Promise<LinkPreviewJobDecision> {
  const hourLimit =
    input.kind === "manual" ? configured.manualHour : configured.automaticHour;
  const result = await redis.eval(
    CONSUME_JOB_SCRIPT,
    [
      hourQuotaKey(input.ownerId, input.kind),
      minuteQuotaKey(input.ownerId, input.destinationDigest),
    ],
    [
      String(input.nowMs),
      String(MINUTE_MS),
      String(HOUR_MS),
      String(configured.minute),
      String(hourLimit),
      input.jobId,
      input.kind,
    ],
  );
  return parseDecision(result);
}

/**
 * Production adapter over the shared Upstash Redis client. Values are stored
 * as JSON strings; reads tolerate either raw strings or client-parsed objects.
 */
export function createRedisLinkPreviewStore(
  redis: LinkPreviewRedisPort,
  options: LinkPreviewRedisStoreOptions = {},
): LinkPreviewStore {
  const configured: RedisStoreLimits = {
    minute: options.manualPerMinutePerDestination ?? DEFAULT_MINUTE_LIMIT,
    manualHour: options.manualPerHourPerCreator ?? DEFAULT_MANUAL_HOUR_LIMIT,
    automaticHour:
      options.automaticPerHourPerCreator ?? DEFAULT_AUTOMATIC_HOUR_LIMIT,
  };
  return {
    getMetadata: (ownerId, destinationDigest) =>
      readCachedMetadata(redis, ownerId, destinationDigest),
    setMetadata: (ownerId, destinationDigest, value, ttlSeconds) =>
      writeCachedValue(
        redis,
        metadataKey(ownerId, destinationDigest),
        value,
        ttlSeconds,
      ),
    getRobots: (originDigest) => readCachedRobots(redis, originDigest),
    setRobots: (originDigest, value, ttlSeconds) =>
      writeCachedValue(redis, robotsKey(originDigest), value, ttlSeconds),
    consumeJob: (input) => consumeRedisJob(redis, configured, input),
  };
}
