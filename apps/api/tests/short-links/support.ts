import type { ShortLinkRedirectRecord } from "@saas/db";
import { vi } from "vitest";

import { loggerOptions } from "../../src/logger";
import { buildApp } from "../../src/server";
import type { ShortLinkRouteDeps } from "../../src/short-links/route";
import type { ShortLinkResolverPorts } from "../../src/short-links/service";

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export const NOW_MS = Date.parse("2026-12-14T10:00:00.000Z");
export const CODE = "ab12cd34";

export function redirectRecord(
  overrides: Partial<ShortLinkRedirectRecord> = {},
): ShortLinkRedirectRecord {
  return {
    id: "01980000-0000-7000-8000-0000000000a1",
    userId: "01980000-0000-7000-8000-0000000000b1",
    pageId: "01980000-0000-7000-8000-0000000000c1",
    blockId: "01980000-0000-7000-8000-0000000000d1",
    code: CODE,
    targetUrl: "https://example.com/live",
    status: "active",
    safetyStatus: "allow",
    safetyCheckedUrl: "https://example.com/live",
    safetyCheckedAt: new Date(NOW_MS - MINUTE_MS),
    safetyExpiresAt: new Date(NOW_MS + HOUR_MS),
    pageStatus: "live",
    pagePublishedAt: new Date(NOW_MS - DAY_MS),
    ownerBanned: false,
    pageSuspended: false,
    ...overrides,
  };
}

export function resolver() {
  const findById = vi.fn<ShortLinkResolverPorts["findById"]>();
  const findByCode = vi.fn<ShortLinkResolverPorts["findByCode"]>();
  const recordClick = vi.fn();
  return {
    findById,
    findByCode,
    recordClick,
    clicks: { record: recordClick },
  };
}

export type ResolverSpies = ReturnType<typeof resolver>;

export function appWith(deps: ShortLinkRouteDeps) {
  return buildApp({
    db: { ping: () => Promise.resolve() },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 0, nowMs: () => NOW_MS },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc",
    shortLinkRoutes: deps,
  });
}
