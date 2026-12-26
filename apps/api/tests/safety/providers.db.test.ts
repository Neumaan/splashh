/**
 * Real Postgres 18 contract for T07.05 link-safety threat-list providers:
 *
 * - `WebRiskUpdateProvider` syncs `threatLists:computeDiff` into local
 *   prefix/state tables, supports DIFF + RESET + removals + freshness expiry,
 *   never emits `hashes:search` for clean URLs without local prefix collisions,
 *   sends ONLY the 4-byte hash prefix on collision (never the full URL), and
 *   fails closed as `unknown` when unconfigured, unqualified, stale, or failing.
 * - `SupplementalBlocklistProvider` refreshes hourly, updates `last_verified_at`
 *   on both updates and verified unchanged (`304`) responses, degrades after 24h
 *   without verification and emits one ops alert via `sendOpsAlert`, continues
 *   enforcing previously known matches even when stale, and supplies no allow
 *   evidence once stale.
 */
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";

import { limits } from "@saas/config/limits";
import { schema } from "@saas/db";
import { sha256Hex } from "@saas/security";
import { drizzle } from "drizzle-orm/node-postgres";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { testPool, truncatePublicTables } from "../../../../tests/setup/db-url";
import {
  SupplementalBlocklistProvider,
  WebRiskUpdateProvider,
  buildUrlHashCandidates,
} from "../../src/safety/providers";

interface CapturedRequest {
  readonly method: string;
  readonly path: string;
  readonly query: URLSearchParams;
  readonly headers: IncomingMessage["headers"];
}

async function startFixtureServer(
  handler: (req: CapturedRequest, res: ServerResponse) => void | Promise<void>,
): Promise<{
  readonly baseUrl: string;
  readonly requests: CapturedRequest[];
  close(): Promise<void>;
}> {
  const requests: CapturedRequest[] = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const captured: CapturedRequest = {
      method: req.method ?? "GET",
      path: url.pathname,
      query: url.searchParams,
      headers: req.headers,
    };
    requests.push(captured);
    Promise.resolve(handler(captured, res)).catch((err: unknown) => {
      res.statusCode = 500;
      res.end(err instanceof Error ? err.message : "handler error");
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address();
  if (addr === null || typeof addr === "string") {
    throw new Error("Expected TCP server address");
  }
  return {
    baseUrl: `http://127.0.0.1:${String(addr.port)}`,
    requests,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      }),
  };
}

function hexToBase64(hex: string): string {
  return Buffer.from(hex, "hex").toString("base64");
}

describe("WebRiskUpdateProvider", () => {
  const pool = testPool();
  const db = drizzle(pool, { schema });
  let servers: Array<{ close(): Promise<void> }> = [];

  beforeEach(async () => {
    await truncatePublicTables(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  afterEach(async () => {
    vi.useRealTimers();
    await Promise.all(servers.map((s) => s.close()));
    servers = [];
  });

  it("fails closed as unknown when unconfigured or unqualified", async () => {
    const now = new Date("2026-12-25T12:00:00Z");
    const unconfigured = new WebRiskUpdateProvider({
      db,
      apiKey: undefined,
      qualified: false,
    });
    const unqualified = new WebRiskUpdateProvider({
      db,
      apiKey: "test-key",
      qualified: false,
    });

    await expect(
      unconfigured.checkUrl("https://clean.example/path", now),
    ).resolves.toStrictEqual({
      verdict: "unknown",
      reason: "primary_provider_unqualified",
    });
    await expect(
      unqualified.checkUrl("https://clean.example/path", now),
    ).resolves.toStrictEqual({
      verdict: "unknown",
      reason: "primary_provider_unqualified",
    });
  });

  it("syncs computeDiff locally, allows clean URLs with zero hashes:search calls, and searches only 4-byte prefix on collision", async () => {
    const evilUrl = "https://bad.example/phish?x=1";
    const decoyUrl = "https://decoy.example/safe";
    const evilCandidate = buildUrlHashCandidates(evilUrl)[0];
    const decoyCandidate = buildUrlHashCandidates(decoyUrl)[0];
    if (evilCandidate === undefined || decoyCandidate === undefined) {
      throw new Error("Expected hash candidates");
    }

    let step = 1;
    const server = await startFixtureServer((req, res) => {
      if (req.path === "/v1/threatLists:computeDiff") {
        const threatType = req.query.get("threatType");
        const nextDiff = "2026-12-25T12:30:00Z";
        res.setHeader("content-type", "application/json");
        if (threatType === "SOCIAL_ENGINEERING") {
          const combinedBytes = Buffer.concat([
            Buffer.from(evilCandidate.prefixHex, "hex"),
            Buffer.from(decoyCandidate.prefixHex, "hex"),
          ]);
          res.end(
            JSON.stringify({
              responseType: step === 1 ? "RESET" : "DIFF",
              newVersionToken: `v-${String(step)}`,
              recommendedNextDiff: nextDiff,
              additions:
                step === 1
                  ? {
                      rawHashes: [
                        {
                          prefixSize: 4,
                          rawHashes: combinedBytes.toString("base64"),
                        },
                      ],
                    }
                  : undefined,
              removals:
                step === 2 ? { rawIndices: { indices: [1] } } : undefined,
            }),
          );
          return;
        }
        res.end(
          JSON.stringify({
            responseType: "RESET",
            newVersionToken: `other-v-${String(step)}`,
            recommendedNextDiff: nextDiff,
          }),
        );
        return;
      }

      if (req.path === "/v1/hashes:search") {
        res.setHeader("content-type", "application/json");
        const requestedPrefixHex = Buffer.from(
          req.query.get("hashPrefix") ?? "",
          "base64",
        ).toString("hex");
        if (requestedPrefixHex === evilCandidate.prefixHex) {
          res.end(
            JSON.stringify({
              threats: [
                {
                  hash: hexToBase64(evilCandidate.fullHashHex),
                  threatTypes: ["SOCIAL_ENGINEERING"],
                },
              ],
            }),
          );
          return;
        }
        res.end(JSON.stringify({}));
        return;
      }

      res.statusCode = 404;
      res.end();
    });
    servers.push(server);

    const provider = new WebRiskUpdateProvider({
      db,
      apiKey: "wr-test-key",
      qualified: true,
      baseUrl: server.baseUrl,
    });

    const t0 = new Date("2026-12-25T12:00:00Z");
    await provider.syncThreatLists(t0);

    // 1. Clean URL does not hit hashes:search at all.
    const cleanResult = await provider.checkUrl(
      "https://unrelated-clean.example/welcome",
      new Date("2026-12-25T12:05:00Z"),
    );
    expect(cleanResult).toStrictEqual({ verdict: "allow" });
    expect(
      server.requests.filter((r) => r.path === "/v1/hashes:search"),
    ).toHaveLength(0);

    // 2. Prefix collision on decoy sends ONLY 4-byte prefix, receives empty threats -> allow.
    const decoyResult = await provider.checkUrl(
      decoyUrl,
      new Date("2026-12-25T12:05:00Z"),
    );
    expect(decoyResult).toStrictEqual({ verdict: "allow" });
    const searchReqsAfterDecoy = server.requests.filter(
      (r) => r.path === "/v1/hashes:search",
    );
    expect(searchReqsAfterDecoy.length).toBeGreaterThanOrEqual(1);
    for (const req of searchReqsAfterDecoy) {
      const serialized = req.query.toString();
      expect(serialized).not.toContain("decoy.example");
      expect(serialized).not.toContain(decoyUrl);
      expect(
        Buffer.from(req.query.get("hashPrefix") ?? "", "base64").byteLength,
      ).toBe(4);
    }

    // 3. Matching prefix + exact full hash -> blocked as phishing, without sending full URL.
    const evilResult = await provider.checkUrl(
      evilUrl,
      new Date("2026-12-25T12:06:00Z"),
    );
    expect(evilResult).toStrictEqual({
      verdict: "blocked",
      reasonCode: "phishing",
    });
    const searchReqsAfterEvil = server.requests.filter(
      (r) => r.path === "/v1/hashes:search",
    );
    for (const req of searchReqsAfterEvil) {
      expect(req.query.toString()).not.toContain("bad.example");
    }

    // 4. Fail closed once local list validUntil expires.
    const staleResult = await provider.checkUrl(
      "https://unrelated-clean.example/welcome",
      new Date("2026-12-25T12:31:00Z"),
    );
    expect(staleResult).toStrictEqual({
      verdict: "unknown",
      reason: "primary_list_stale",
    });

    // 5. Incremental diff applies removal + refreshes validity window.
    step = 2;
    await provider.syncThreatLists(new Date("2026-12-25T12:25:00Z"));
    const afterDiff = await provider.checkUrl(
      "https://unrelated-clean.example/welcome",
      new Date("2026-12-25T12:29:00Z"),
    );
    expect(afterDiff).toStrictEqual({ verdict: "allow" });
  });

  it("fails closed as unknown when hashes:search errors upstream", async () => {
    const target = "https://collision-error.example/page";
    const candidate = buildUrlHashCandidates(target)[0];
    if (candidate === undefined) {
      throw new Error("Expected hash candidate");
    }
    const server = await startFixtureServer((req, res) => {
      if (req.path === "/v1/threatLists:computeDiff") {
        res.setHeader("content-type", "application/json");
        res.end(
          JSON.stringify({
            responseType: "RESET",
            newVersionToken: "v1",
            recommendedNextDiff: "2026-12-25T12:30:00Z",
            additions: {
              rawHashes: [
                { prefixSize: 4, rawHashes: hexToBase64(candidate.prefixHex) },
              ],
            },
          }),
        );
        return;
      }
      res.statusCode = 503;
      res.end("upstream error");
    });
    servers.push(server);

    const provider = new WebRiskUpdateProvider({
      db,
      apiKey: "wr-test-key",
      qualified: true,
      baseUrl: server.baseUrl,
    });
    await provider.syncThreatLists(new Date("2026-12-25T12:00:00Z"));

    const result = await provider.checkUrl(
      target,
      new Date("2026-12-25T12:05:00Z"),
    );
    expect(result).toStrictEqual({
      verdict: "unknown",
      reason: "primary_lookup_failed",
    });
  });
});

describe("SupplementalBlocklistProvider", () => {
  const pool = testPool();
  const db = drizzle(pool, { schema });
  let servers: Array<{ close(): Promise<void> }> = [];

  beforeEach(async () => {
    await truncatePublicTables(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  afterEach(async () => {
    await Promise.all(servers.map((s) => s.close()));
    servers = [];
  });

  it("updates lastVerifiedAt on initial fetch and 304 unchanged, degrades after 24h with one ops alert, and still enforces stale known entries", async () => {
    let mode: "initial" | "304" | "fail" = "initial";
    const sendAlert = vi.fn().mockResolvedValue(true);

    const server = await startFixtureServer((req, res) => {
      expect(req.headers.authorization).toBe("Bearer supp-secret");
      if (mode === "304") {
        expect(req.headers["if-none-match"]).toBe('"etag-v1"');
        res.statusCode = 304;
        res.setHeader("etag", '"etag-v1"');
        res.end();
        return;
      }
      if (mode === "fail") {
        res.statusCode = 503;
        res.end("down");
        return;
      }
      res.setHeader("content-type", "application/json");
      res.setHeader("etag", '"etag-v1"');
      res.end(
        JSON.stringify({
          entries: [
            {
              key: `sha256:${sha256Hex("https://known-bad.example/scam")}`,
              threatType: "phishing",
            },
            {
              key: "host:blocked-domain.example",
              threatType: "spam",
            },
          ],
        }),
      );
    });
    servers.push(server);

    const provider = new SupplementalBlocklistProvider({
      db,
      feedUrl: `${server.baseUrl}/feed.json`,
      feedToken: "supp-secret",
      sendAlert,
    });

    const t0 = new Date("2026-12-25T10:00:00Z");
    const r1 = await provider.refresh(t0);
    expect(r1).toStrictEqual({
      ok: true,
      degraded: false,
      changed: true,
      alertSent: false,
    });

    // Clean check inside 24h window supplies allow evidence.
    await expect(
      provider.checkUrl(
        "https://good.example/home",
        new Date("2026-12-25T11:00:00Z"),
      ),
    ).resolves.toStrictEqual({ verdict: "allow" });

    // Verified 304 advances lastVerifiedAt without alerting.
    mode = "304";
    const t1 = new Date("2026-12-25T11:00:00Z");
    const r2 = await provider.refresh(t1);
    expect(r2).toStrictEqual({
      ok: true,
      degraded: false,
      changed: false,
      alertSent: false,
    });

    // Failure within 24h window is not yet degraded.
    mode = "fail";
    const r3 = await provider.refresh(new Date("2026-12-25T20:00:00Z"));
    expect(r3.degraded).toBe(false);
    expect(sendAlert).not.toHaveBeenCalled();

    // Past 24h since lastVerifiedAt (t1 + >24h) marks degraded and sends ONE ops alert.
    const tDegraded1 = new Date(
      t1.getTime() +
        (limits.safety.supplementalDegradedAfterHours + 1) * 3_600_000,
    );
    const r4 = await provider.refresh(tDegraded1);
    expect(r4).toStrictEqual({
      ok: false,
      degraded: true,
      changed: false,
      alertSent: true,
    });
    expect(sendAlert).toHaveBeenCalledTimes(1);

    // Subsequent failure while still degraded does not spam alerts.
    const r5 = await provider.refresh(
      new Date(tDegraded1.getTime() + 3_600_000),
    );
    expect(r5.alertSent).toBe(false);
    expect(sendAlert).toHaveBeenCalledTimes(1);

    // Even while degraded/stale: known matches STILL block, while unknown/clean gives no allow evidence.
    await expect(
      provider.checkUrl("https://known-bad.example/scam", tDegraded1),
    ).resolves.toStrictEqual({
      verdict: "blocked",
      reasonCode: "phishing",
    });
    await expect(
      provider.checkUrl("https://sub.blocked-domain.example/offer", tDegraded1),
    ).resolves.toStrictEqual({
      verdict: "blocked",
      reasonCode: "spam",
    });
    await expect(
      provider.checkUrl("https://good.example/home", tDegraded1),
    ).resolves.toStrictEqual({
      verdict: "unknown",
      reason: "supplemental_stale",
    });
  });
});
