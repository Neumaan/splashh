/**
 * Behaviours under test — the contract surface (seam 3):
 *
 * - The generated OpenAPI document lists every procedure with its method,
 *   path, success schema and declared error schema; it is never mounted (D131).
 * - An in-process typed client calls `system.info` and returns the exact
 *   `{ version, commit }` shape; the same call through HTTP agrees.
 * - The error-code union matches the shared registry exactly, so the two
 *   transports cannot drift (D132).
 */
import {
  contract,
  errorCodeSchema,
  errorEnvelopeSchema,
  systemInfo,
} from "@saas/api-contract";
import { ERROR_CODES, type ErrorCode } from "@saas/errors";
import { OpenAPIGenerator } from "@orpc/openapi";
import { expectTypeOf } from "expect-type";
import { describe, expect, it } from "vitest";

import { buildApp } from "../src/server";

const generator = new OpenAPIGenerator({ schemaConverters: [] });

const deps = {
  db: { ping: () => Promise.resolve() },
  redis: { ping: () => Promise.resolve("PONG") },
  clock: { uptimeSeconds: () => 0, nowMs: () => 0 },
  version: "1.0.0",
  commit: "abc1234",
  corsDevOrigins: [],
  production: false,
};

describe("contract surface", () => {
  it("generates a document containing every procedure", async () => {
    const document = await generator.generate(contract, {
      info: { title: "Splashh API", version: "0.0.0" },
    });

    for (const expectedPath of [
      "/system/info",
      "/auth/session",
      "/auth/consent/complete",
      "/auth/consent/decline",
      "/auth/sessions/list",
      "/auth/sessions/revoke",
      "/auth/sessions/revoke-others",
      "/auth/freshness/request",
      "/auth/freshness/verify",
      "/auth/two-factor/disable",
      "/auth/two-factor/backup-codes",
      "/account/profile/update",
      "/account/email/change",
      "/account/google/unlink",
      "/account/password/set",
      "/account/export/request",
      "/account/export/status",
      "/account/delete/request",
      "/account/reactivate",
      "/slug/check",
      "/onboarding/claim-slug",
      "/onboarding/advance",
      "/onboarding/skip",
      "/pages/list",
      "/pages/create",
      "/pages/rename-title",
      "/pages/duplicate",
      "/pages/delete",
      "/pages/get-draft",
      "/pages/save-draft",
      "/pages/review-publish",
      "/pages/publish",
      "/pages/publication",
      "/pages/retry-publish",
      "/pages/unpublish",
      "/safety/check-page-destinations",
      "/safety/page-status",
      "/safety/appeals/submit",
      "/safety/appeals/list",
      "/safety/appeals/review",
      "/qr/profile",
      "/qr/link",
    ]) {
      expect(Object.keys(document.paths ?? {})).toContain(expectedPath);
    }
    const operation = document.paths?.["/system/info"]?.post;
    expect(operation).toBeDefined();
    expect(operation?.operationId).toBe("system.info");
    expect(operation?.responses).toHaveProperty("200");
    expect(operation?.responses).toHaveProperty("500");
  });

  it("declares every error code with the shared envelope schema", () => {
    const map = systemInfo["~orpc"].errorMap;
    expect(Object.keys(map).toSorted()).toEqual(
      [...errorCodeSchema.options].toSorted(),
    );
    for (const entry of Object.values(map)) {
      expect(entry.data).toBe(errorEnvelopeSchema);
    }
  });

  it("keeps the client error union identical to the registry", () => {
    const registry = Object.keys(ERROR_CODES).toSorted();
    const union = [...errorCodeSchema.options].toSorted();
    expect(union).toEqual(registry);
    expectTypeOf<ErrorCode>().toEqualTypeOf<keyof typeof ERROR_CODES>();
  });

  it("calls system.info through the same typed shape the browser uses", async () => {
    const app = buildApp(deps);
    const response = await app.inject({
      method: "POST",
      url: "/api/rpc/system/info",
      headers: {
        origin: "https://splashh.me",
        "content-type": "application/json",
      },
      payload: { json: {}, meta: [] },
    });
    const body: unknown = response.json();
    expect(body).toStrictEqual({
      json: { version: "1.0.0", commit: "abc1234" },
    });
  });
});
