/**
 * Behaviours under test — Fastify injection at the HTTP boundary (seam 1):
 *
 * - `GET /health` returns `{ status, uptime }`, `no-store`, and never touches
 *   the injected database port (a proxy that throws on any access).
 * - Every response carries a generated `x-request-id`; a client-supplied one
 *   is ignored.
 * - A plain error becomes `{ error: { code, message, requestId } }`; an
 *   unexpected error is `INTERNAL` with no stack or SQLSTATE. 404 uses the same
 *   envelope.
 * - CORS allows only the configured origins with credentials and a 600 s
 *   preflight; a foreign preflight gets no allow header.
 * - An unsafe `/api/rpc` request without a valid `Origin` is refused before the
 *   handler runs.
 * - Security headers are present; HSTS is production-only.
 * - `system.info` returns `{ version, commit }` with `no-store`, and the same
 *   code is exposed through the generated OpenAPI document.
 * - `checkReadiness` reports db/redis independently and never throws.
 */
import { describe, expect, it } from "vitest";

import { loggerOptions, REDACT_PATHS } from "../src/logger";
import { buildApp } from "../src/server";
import { checkReadiness, type ReadinessDbPort } from "../src/readiness";

const APP_ORIGIN = "https://app.splashh.me";
const MARKETING_ORIGIN = "https://splashh.me";

function throwingDb(): ReadinessDbPort {
  // A port whose only method throws: /health must never call it.
  return {
    ping: () => {
      throw new Error("health must not touch the database");
    },
  };
}

function deps(overrides: Record<string, unknown> = {}) {
  return {
    db: throwingDb(),
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 42, nowMs: () => 1_700_000_000_000 },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    ...overrides,
  };
}

describe("Fastify boundary", () => {
  it("answers /health from memory with no database access and no-store", async () => {
    const app = buildApp(deps());
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toStrictEqual({ status: "ok", uptime: 42 });
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-request-id"]).toBeTruthy();
  });

  it("generates a request id and ignores a client-supplied one", async () => {
    const app = buildApp(deps());
    const res = await app.inject({
      method: "GET",
      url: "/health",
      headers: { "x-request-id": "client-forged" },
    });
    expect(res.headers["x-request-id"]).not.toBe("client-forged");
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/u);
  });

  it("uses one error envelope with a request id for 404", async () => {
    const app = buildApp(deps());
    const res = await app.inject({ method: "GET", url: "/missing" });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({
      error: { code: "NOT_FOUND", requestId: expect.any(String) },
    });
    expect(res.json().error.requestId).toBe(res.headers["x-request-id"]);
  });

  it("maps an unexpected error to INTERNAL without leaking its message", async () => {
    const app = buildApp(deps());
    app.get("/boom", () => {
      throw new Error("password=hunter2 at 57P01");
    });
    const res = await app.inject({ method: "GET", url: "/boom" });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toMatchObject({
      error: { code: "INTERNAL", requestId: expect.any(String) },
    });
    expect(res.body).not.toContain("hunter2");
    expect(res.body).not.toContain("57P01");
  });

  it("allows a configured CORS origin with credentials and a bounded preflight", async () => {
    const app = buildApp(deps());
    const res = await app.inject({
      method: "OPTIONS",
      url: "/api/rpc/system/info",
      headers: {
        origin: APP_ORIGIN,
        "access-control-request-method": "POST",
      },
    });
    expect(res.headers["access-control-allow-origin"]).toBe(APP_ORIGIN);
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
    expect(res.headers["access-control-max-age"]).toBe("600");
  });

  it("does not allow a foreign origin", async () => {
    const app = buildApp(deps());
    const res = await app.inject({
      method: "OPTIONS",
      url: "/api/rpc/system/info",
      headers: {
        origin: "https://evil.example",
        "access-control-request-method": "POST",
      },
    });
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("refuses an unsafe rpc request without an allowed Origin", async () => {
    const app = buildApp(deps());
    const res = await app.inject({
      method: "POST",
      url: "/api/rpc/system/info",
      payload: {},
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: "FORBIDDEN" } });
  });

  it("accepts an unsafe rpc request from a configured origin", async () => {
    const app = buildApp(deps());
    const res = await app.inject({
      method: "POST",
      url: "/api/rpc/system/info",
      headers: { origin: MARKETING_ORIGIN, "content-type": "application/json" },
      // oRPC's RPC wire format wraps the input as { json, meta }.
      payload: { json: {}, meta: [] },
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toStrictEqual({
      json: { version: "1.0.0", commit: "abc1234" },
    });
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("sets security headers and HSTS only in production", async () => {
    const local = await buildApp(deps()).inject({
      method: "GET",
      url: "/health",
    });
    expect(local.headers["x-content-type-options"]).toBe("nosniff");
    expect(local.headers["strict-transport-security"]).toBeUndefined();

    const prod = await buildApp(deps({ production: true })).inject({
      method: "GET",
      url: "/health",
    });
    expect(prod.headers["strict-transport-security"]).toContain("max-age=");
  });

  it("rejects a dev origin in production", async () => {
    const app = buildApp(
      deps({ production: true, corsDevOrigins: ["http://localhost:5173"] }),
    );
    const res = await app.inject({
      method: "POST",
      url: "/api/rpc/system/info",
      headers: { origin: "http://localhost:5173" },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
  });
});

describe("logger redaction", () => {
  it("names every header and field the policy requires (D135)", () => {
    expect(REDACT_PATHS).toContain("req.headers.authorization");
    expect(REDACT_PATHS).toContain("req.headers.cookie");
    expect(REDACT_PATHS).toContain('req.headers["x-forwarded-for"]');
    expect(REDACT_PATHS).toContain('req.headers["cf-connecting-ip"]');
    expect(REDACT_PATHS).toContain('res.headers["set-cookie"]');
    expect(REDACT_PATHS).toContain("*.email");
    expect(REDACT_PATHS).toContain("*.password");
    expect(REDACT_PATHS).toContain("*.token");
    expect(REDACT_PATHS).toContain("*.secret");
  });
});

describe("checkReadiness", () => {
  it("is exposed on the app through its injected ports, not a route", async () => {
    const app = buildApp(deps());
    expect(await app.readiness()).toStrictEqual({ db: false, redis: true });
    expect(
      await app.inject({ method: "GET", url: "/health/ready" }),
    ).toMatchObject({
      statusCode: 404,
    });
  });

  it("reports both ports healthy", async () => {
    const result = await checkReadiness({
      db: { ping: () => Promise.resolve() },
      redis: { ping: () => Promise.resolve("PONG") },
    });
    expect(result).toStrictEqual({ db: true, redis: true });
  });

  it("reports a failing database without throwing", async () => {
    const result = await checkReadiness({
      db: { ping: () => Promise.reject(new Error("down")) },
      redis: { ping: () => Promise.resolve("PONG") },
    });
    expect(result).toStrictEqual({ db: false, redis: true });
  });

  it("reports a failing redis without throwing", async () => {
    const result = await checkReadiness({
      db: { ping: () => Promise.resolve() },
      redis: { ping: () => Promise.reject(new Error("down")) },
    });
    expect(result).toStrictEqual({ db: true, redis: false });
  });
});
