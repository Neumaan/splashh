import type { PageDocumentV1Publish } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { describe, expect, it } from "vitest";

import type { PublicPagesPort } from "../src/public/routes";
import { buildApp } from "../src/server";

const NOW = new Date("2026-12-23T10:00:00.000Z");

const VALID_DOCUMENT: PageDocumentV1Publish = {
  schemaVersion: 1,
  profile: { displayName: "Asha Brown", bio: "Sound designer." },
  blocks: [
    {
      id: "01980200-0000-7000-8000-000000000001",
      placement: {},
      visibility: { hidden: false, pinned: false },
      type: "header",
      data: { text: "Selected work" },
    },
  ],
};

function deps(overrides: Record<string, unknown> = {}) {
  return {
    db: { ping: () => Promise.resolve() },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 42, nowMs: () => NOW.getTime() },
    logger: { level: "silent" },
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    ...overrides,
  };
}

function pagesPort(
  row:
    | {
        readonly slug: string;
        readonly revisionId: string;
        readonly publishedAt: Date;
        readonly document: unknown;
      }
    | undefined,
  calls: string[] = [],
): PublicPagesPort {
  return {
    findPublishedPageBySlug: (slug) => {
      calls.push(slug);
      return Promise.resolve(row);
    },
  };
}

describe("public pages API (Spec 7, T07.01)", () => {
  it("returns only the strict public snapshot for a live page", async () => {
    const calls: string[] = [];
    const app = buildApp(
      deps({
        publicPages: pagesPort(
          {
            slug: "asha",
            revisionId: "01980000-0000-7000-8000-000000000001",
            publishedAt: NOW,
            document: VALID_DOCUMENT,
          },
          calls,
        ),
      }),
    );
    const res = await app.inject({
      method: "GET",
      url: `${routes.api.publicPage()}?slug=asha`,
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.json()).toStrictEqual({
      slug: "asha",
      revisionId: "01980000-0000-7000-8000-000000000001",
      publishedAt: NOW.toISOString(),
      document: VALID_DOCUMENT,
    });
    expect(calls).toEqual(["asha"]);
    expect(res.body).not.toContain("ownerId");
    expect(res.body).not.toContain("title");
    expect(res.body).not.toContain("draft");
  });

  it("returns the same strict 404 envelope for a missing or non-live page", async () => {
    const app = buildApp(deps({ publicPages: pagesPort(undefined) }));
    const res = await app.inject({
      method: "GET",
      url: `${routes.api.publicPage()}?slug=missing`,
    });

    expect(res.statusCode).toBe(404);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.json()).toMatchObject({
      error: {
        code: "NOT_FOUND",
        requestId: res.headers["x-request-id"],
      },
    });
  });

  it("fails closed as NOT_FOUND when the snapshot has extra or invalid fields", async () => {
    const leaked = {
      ...VALID_DOCUMENT,
      title: "Private dashboard title",
      ownerId: "01980200-0000-7000-8000-000000000099",
    };
    for (const document of [
      leaked,
      { ...VALID_DOCUMENT, blocks: [{ type: "unknown" }] },
      { ...VALID_DOCUMENT, schemaVersion: 2 },
    ]) {
      const app = buildApp(
        deps({
          publicPages: pagesPort({
            slug: "asha",
            revisionId: "01980000-0000-7000-8000-000000000001",
            publishedAt: NOW,
            document,
          }),
        }),
      );
      const res = await app.inject({
        method: "GET",
        url: `${routes.api.publicPage()}?slug=asha`,
      });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(res.body).not.toContain("Private dashboard title");
    }
  });

  it("rejects malformed queries and unknown parameters before touching the port", async () => {
    const calls: string[] = [];
    const app = buildApp(
      deps({
        publicPages: pagesPort(
          {
            slug: "asha",
            revisionId: "01980000-0000-7000-8000-000000000001",
            publishedAt: NOW,
            document: VALID_DOCUMENT,
          },
          calls,
        ),
      }),
    );
    for (const url of [
      routes.api.publicPage(),
      `${routes.api.publicPage()}?slug=`,
      `${routes.api.publicPage()}?slug=${"a".repeat(41)}`,
      `${routes.api.publicPage()}?slug=Not_Allowed`,
      `${routes.api.publicPage()}?slug=asha&draft=true`,
    ]) {
      const res = await app.inject({ method: "GET", url });
      expect(res.statusCode).toBe(400);
      expect(res.headers["cache-control"]).toBe("no-store");
      expect(res.json()).toMatchObject({
        error: { code: "VALIDATION_FAILED" },
      });
    }
    expect(calls).toEqual([]);
  });

  it("reports UPSTREAM_UNAVAILABLE when the public pages port is not wired", async () => {
    const app = buildApp(deps());
    const res = await app.inject({
      method: "GET",
      url: `${routes.api.publicPage()}?slug=asha`,
    });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({
      error: { code: "UPSTREAM_UNAVAILABLE" },
    });
  });

  it("accepts the strict beacon envelope and returns { accepted: true }", async () => {
    const app = buildApp(deps());
    for (const payload of [
      { slug: "asha", source: "qr" },
      { slug: "asha", source: "" },
    ]) {
      const res = await app.inject({
        method: "POST",
        url: routes.api.publicPageViews(),
        payload,
      });
      expect(res.statusCode).toBe(200);
      expect(res.headers["cache-control"]).toBe("no-store");
      expect(res.json()).toStrictEqual({ accepted: true });
    }
  });

  it("parses the beacon's text/plain body as the same strict envelope", async () => {
    const app = buildApp(deps());
    const res = await app.inject({
      method: "POST",
      url: routes.api.publicPageViews(),
      headers: { "content-type": "text/plain;charset=UTF-8" },
      payload: JSON.stringify({ slug: "asha", source: "instagram" }),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toStrictEqual({ accepted: true });
  });

  it("rejects beacon bodies with extra fields, unknown slugs or oversize sources", async () => {
    const app = buildApp(deps());
    for (const payload of [
      { slug: "asha" },
      { slug: "asha", source: "qr", visitorId: "forged" },
      { slug: "Not_Allowed", source: "qr" },
      { slug: "asha", source: "a".repeat(2049) },
      { slug: "asha", source: "qr", event: "page_viewed" },
    ]) {
      const res = await app.inject({
        method: "POST",
        url: routes.api.publicPageViews(),
        payload,
      });
      expect(res.statusCode).toBe(400);
      expect(res.headers["cache-control"]).toBe("no-store");
      expect(res.json()).toMatchObject({
        error: { code: "VALIDATION_FAILED" },
      });
    }
  });

  it("rejects malformed JSON on the beacon seam with the shared error envelope", async () => {
    const app = buildApp(deps());
    const res = await app.inject({
      method: "POST",
      url: routes.api.publicPageViews(),
      headers: { "content-type": "application/json" },
      payload: "{not json",
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: expect.any(String) } });
  });
});
