import type {
  PageDocumentV1Publish,
  PublicPageSnapshot,
} from "@saas/api-contract";
import type { APIContext } from "astro";
import { publicProfileCacheKey } from "@saas/config/public-cache";
import { site } from "@saas/config/site";
import { describe, expect, it } from "vitest";

import {
  handleProfileCacheRequest,
  type EdgeCache,
} from "../src/lib/profile-cache";
import {
  PROFILE_VERIFIED_AT_HEADER,
  type ProfileFetcher,
} from "../src/lib/profile";
import { resolveProfileRoute } from "../src/lib/profile-route";
import { onRequest } from "../src/middleware";

const T0 = Date.parse("2026-12-23T10:00:00.000Z");
const MINUTE_MS = 60_000;
const DEPLOY_ID = "abc1234";
const API = site.urls.api;

const DOCUMENT: PageDocumentV1Publish = {
  schemaVersion: 1,
  profile: { displayName: "Asha Brown", bio: "Sound designer." },
  blocks: [],
};

const SCHEDULED_DOCUMENT: PageDocumentV1Publish = {
  ...DOCUMENT,
  blocks: [
    {
      id: "01980200-0000-7000-8000-000000000001",
      placement: {},
      visibility: {
        hidden: false,
        pinned: false,
        startsAt: new Date(T0 + MINUTE_MS).toISOString(),
      },
      type: "header",
      data: { text: "Now visible" },
    },
  ],
};

function snapshotFor(document: PageDocumentV1Publish): PublicPageSnapshot {
  return {
    slug: "asha",
    revisionId: "01980000-0000-7000-8000-000000000001",
    publishedAt: new Date(T0 - MINUTE_MS).toISOString(),
    document,
  };
}

interface ApiReply {
  readonly status: number;
  readonly payload?: unknown;
}

function fetcherFor(reply: ApiReply, calls: string[] = []): ProfileFetcher {
  return {
    get: (url) => {
      calls.push(url);
      return Promise.resolve({
        ok: reply.status >= 200 && reply.status < 300,
        status: reply.status,
        json: () => Promise.resolve(reply.payload),
      });
    },
  };
}

class MemoryEdgeCache implements EdgeCache {
  readonly entries = new Map<
    string,
    {
      readonly body: Uint8Array;
      readonly status: number;
      readonly headers: [string, string][];
    }
  >();

  match(request: Request): Promise<Response | undefined> {
    const entry = this.entries.get(request.url);
    if (entry === undefined) {
      return Promise.resolve(undefined);
    }
    return Promise.resolve(
      new Response(entry.body.slice(), {
        status: entry.status,
        headers: entry.headers,
      }),
    );
  }

  async put(request: Request, response: Response): Promise<void> {
    const body = new Uint8Array(await response.arrayBuffer());
    this.entries.set(request.url, {
      body,
      status: response.status,
      headers: [...response.headers.entries()],
    });
  }

  delete(request: Request): Promise<boolean> {
    return Promise.resolve(this.entries.delete(request.url));
  }
}

function renderFromApi(
  reply: () => ApiReply,
  calls: string[],
  now: () => number,
): () => Promise<Response> {
  return async () => {
    const resolution = await resolveProfileRoute({
      apiOrigin: API,
      slug: "asha",
      nowMs: now(),
      fetcher: fetcherFor(reply(), calls),
    });
    const body =
      resolution.result.status === "ok"
        ? `<html><body>${resolution.result.snapshot.slug}:${resolution.result.snapshot.document.profile.displayName}</body></html>`
        : `<html><body>${resolution.result.status}</body></html>`;
    return new Response(body, {
      status: resolution.httpStatus,
      headers: resolution.headers,
    });
  };
}

describe("public profile explicit edge cache (D134, ADR 0006)", () => {
  it("stores the canonical deploy-versioned key shared with purge and normalizes src/UTM", async () => {
    const cache = new MemoryEdgeCache();
    const calls: string[] = [];
    let now = T0;
    const response = await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "?src=qr&utm_source=instagram&fbclid=campaign",
      now: () => now,
      cache,
      render: renderFromApi(
        () => ({ status: 200, payload: snapshotFor(DOCUMENT) }),
        calls,
        () => now,
      ),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get(PROFILE_VERIFIED_AT_HEADER)).toBeNull();
    expect(response.headers.get("cache-control")).toBe(
      "max-age=0, must-revalidate",
    );
    expect(response.headers.get("cdn-cache-control")).toBe("max-age=300");
    const purgeUrl = publicProfileCacheKey(
      site.urls.marketing,
      "asha",
      DEPLOY_ID,
    );
    expect([...cache.entries.keys()]).toEqual([purgeUrl]);
    expect(purgeUrl).toBe("https://splashh.me/@asha?v=abc1234");
    expect(calls).toHaveLength(1);

    now = T0 + 1_000;
    const tagged = await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "?src=qr",
      now: () => now,
      cache,
      render: renderFromApi(
        () => ({ status: 200, payload: snapshotFor(DOCUMENT) }),
        calls,
        () => now,
      ),
    });
    expect(tagged.status).toBe(200);
    // Tagged and untagged arrivals share one entry: no second API call.
    expect(calls).toHaveLength(1);
  });

  it("serves one cached HTML body for QR-tagged and untagged arrivals on actual cache hits", async () => {
    const cache = new MemoryEdgeCache();
    const calls: string[] = [];
    let now = T0;
    const render = renderFromApi(
      () => ({ status: 200, payload: snapshotFor(DOCUMENT) }),
      calls,
      () => now,
    );
    const request = (search: string) =>
      handleProfileCacheRequest({
        apiOrigin: API,
        deployId: DEPLOY_ID,
        slug: "asha",
        search,
        now: () => now,
        cache,
        render,
      });

    const taggedMiss = await request("?src=qr");
    now = T0 + 1_000;
    const untaggedHit = await request("");
    now = T0 + 2_000;
    const taggedHit = await request("?src=qr");

    expect(taggedMiss.status).toBe(200);
    expect(untaggedHit.status).toBe(200);
    expect(taggedHit.status).toBe(200);
    // One render, one canonical entry: the cached HTML is source-neutral and
    // the ProfileBeacon reads src from each visitor's own URL on the hit.
    expect(calls).toHaveLength(1);
    expect([...cache.entries.keys()]).toEqual([
      publicProfileCacheKey(site.urls.marketing, "asha", DEPLOY_ID),
    ]);
    const firstBody = await taggedMiss.text();
    await expect(untaggedHit.text()).resolves.toBe(firstBody);
    await expect(taggedHit.text()).resolves.toBe(firstBody);
  });

  it("serves a HIT at t0, renews headers at t0+4m and refuses old HTML at t0+5m", async () => {
    const cache = new MemoryEdgeCache();
    const calls: string[] = [];
    let now = T0;
    let apiReply: ApiReply = { status: 200, payload: snapshotFor(DOCUMENT) };
    const render = () =>
      renderFromApi(
        () => apiReply,
        calls,
        () => now,
      )();

    const miss = await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "",
      now: () => now,
      cache,
      render,
    });
    expect(miss.status).toBe(200);
    expect(calls).toHaveLength(1);

    now = T0 + 4 * MINUTE_MS;
    const hit = await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "",
      now: () => now,
      cache,
      render,
    });
    expect(hit.status).toBe(200);
    await expect(hit.text()).resolves.toContain("asha:Asha Brown");
    expect(hit.headers.get("cache-control")).toBe("max-age=0, must-revalidate");
    expect(hit.headers.get("cdn-cache-control")).toBe("max-age=60");
    expect(hit.headers.get(PROFILE_VERIFIED_AT_HEADER)).toBeNull();
    expect(calls).toHaveLength(1);

    now = T0 + 5 * MINUTE_MS;
    apiReply = { status: 404 };
    const expired = await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "",
      now: () => now,
      cache,
      render,
    });
    expect(expired.status).toBe(404);
    expect(expired.headers.get("cache-control")).toBe("no-store");
    expect(expired.headers.get("cdn-cache-control")).toBe("max-age=0");
    await expect(expired.text()).resolves.not.toContain("Asha Brown");
    expect(calls).toHaveLength(2);
    expect(cache.entries.size).toBe(0);
  });

  it("renews permission only after a fresh successful verification", async () => {
    const cache = new MemoryEdgeCache();
    const calls: string[] = [];
    let now = T0 + 4 * MINUTE_MS;
    const response = await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "",
      now: () => now,
      cache,
      render: renderFromApi(
        () => ({ status: 200, payload: snapshotFor(DOCUMENT) }),
        calls,
        () => now,
      ),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cdn-cache-control")).toBe("max-age=300");
    expect(calls).toHaveLength(1);

    // The fresh success at t0+4m renewed the permission through t0+9m, so
    // failed verification after that ceiling must return the no-store result.
    now = T0 + 9 * MINUTE_MS;
    const failed = await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "",
      now: () => now,
      cache,
      render: renderFromApi(
        () => ({ status: 503 }),
        calls,
        () => now,
      ),
    });
    expect(failed.status).toBe(503);
    expect(failed.headers.get("cache-control")).toBe("no-store");
    expect(cache.entries.size).toBe(0);
  });

  it("treats a passed visibility transition as a miss and re-renders", async () => {
    const cache = new MemoryEdgeCache();
    const calls: string[] = [];
    let now = T0;
    let document: PageDocumentV1Publish = SCHEDULED_DOCUMENT;
    const render = renderFromApi(
      () => ({ status: 200, payload: snapshotFor(document) }),
      calls,
      () => now,
    );

    await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "",
      now: () => now,
      cache,
      render,
    });
    expect(calls).toHaveLength(1);

    now = T0 + MINUTE_MS;
    document = DOCUMENT;
    const transitioned = await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "",
      now: () => now,
      cache,
      render,
    });
    expect(transitioned.status).toBe(200);
    expect(calls).toHaveLength(2);
  });

  it("rejects malformed metadata and inherited Age beyond the ceiling", async () => {
    const cache = new MemoryEdgeCache();
    const calls: string[] = [];
    const key = publicProfileCacheKey(site.urls.marketing, "asha", DEPLOY_ID);
    let now = T0;
    const render = renderFromApi(
      () => ({ status: 200, payload: snapshotFor(DOCUMENT) }),
      calls,
      () => now,
    );

    await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "",
      now: () => now,
      cache,
      render,
    });
    expect(calls).toHaveLength(1);

    // Corrupt metadata: a cached copy without a verification instant is not
    // trusted and is replaced by a fresh render.
    const original = cache.entries.get(key);
    if (original === undefined) {
      throw new Error("entry should exist");
    }
    cache.entries.set(key, {
      ...original,
      headers: original.headers.filter(
        ([name]) => name !== PROFILE_VERIFIED_AT_HEADER,
      ),
    });
    now = T0 + 1_000;
    await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "",
      now: () => now,
      cache,
      render,
    });
    expect(calls).toHaveLength(2);

    // Inherited Age counts against the same 300-second permission.
    const fresh = cache.entries.get(key);
    if (fresh === undefined) {
      throw new Error("entry should exist");
    }
    cache.entries.set(key, {
      ...fresh,
      headers: [...fresh.headers, ["age", "300"]],
    });
    now = T0 + 1_000;
    await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "",
      now: () => now,
      cache,
      render,
    });
    expect(calls).toHaveLength(3);
  });

  it("never serves old HTML when cache match or put fails", async () => {
    const calls: string[] = [];
    const now = T0;
    const failingCache: EdgeCache = {
      match: () => Promise.reject(new Error("cache down")),
      put: () => Promise.reject(new Error("cache down")),
      delete: () => Promise.reject(new Error("cache down")),
    };
    const response = await handleProfileCacheRequest({
      apiOrigin: API,
      deployId: DEPLOY_ID,
      slug: "asha",
      search: "",
      now: () => now,
      cache: failingCache,
      render: renderFromApi(
        () => ({ status: 200, payload: snapshotFor(DOCUMENT) }),
        calls,
        () => now,
      ),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(
      "max-age=0, must-revalidate",
    );
    expect(calls).toHaveLength(1);
  });
});

function contextFor(method: string, url: string): Pick<APIContext, "request"> {
  return {
    request: new Request(url, { method }),
  };
}

describe("public profile middleware wiring", () => {
  it("passes non-profile requests straight through", async () => {
    const other = await onRequest(
      contextFor("GET", "https://splashh.me/about"),
      () =>
        Promise.resolve(
          new Response("about", {
            status: 200,
            headers: { "x-route": "marketing" },
          }),
        ),
    );
    expect(other.status).toBe(200);
    expect(other.headers.get("x-route")).toBe("marketing");
  });

  it("strips internal cache metadata and cookie/Vary headers from HEAD profile responses", async () => {
    const response = await onRequest(
      contextFor("HEAD", "https://splashh.me/@asha?src=qr"),
      () =>
        Promise.resolve(
          new Response(null, {
            status: 200,
            headers: {
              [PROFILE_VERIFIED_AT_HEADER]: String(T0),
              "set-cookie": "a=b",
              vary: "Accept-Encoding",
              "content-type": "text/html; charset=utf-8",
            },
          }),
        ),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get(PROFILE_VERIFIED_AT_HEADER)).toBeNull();
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("vary")).toBeNull();
    expect(response.headers.get("content-type")).toBe(
      "text/html; charset=utf-8",
    );
  });

  it("rejects padded slug aliases before cache keys or rendering", async () => {
    let called = false;
    const response = await onRequest(
      contextFor("GET", "https://splashh.me/@asha%20?src=qr"),
      () => {
        called = true;
        return Promise.resolve(
          new Response("not found", {
            status: 404,
            headers: { "x-route": "next" },
          }),
        );
      },
    );
    expect(called).toBe(true);
    expect(response.status).toBe(404);
    await expect(response.text()).resolves.toBe("not found");
  });

  it("handles GET profile requests through the cache layer and strips metadata", async () => {
    const response = await onRequest(
      contextFor("GET", "https://splashh.me/@asha?src=qr"),
      () =>
        Promise.resolve(
          new Response("<html>profile</html>", {
            status: 200,
            headers: {
              "content-type": "text/html; charset=utf-8",
              [PROFILE_VERIFIED_AT_HEADER]: String(Date.now()),
            },
          }),
        ),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get(PROFILE_VERIFIED_AT_HEADER)).toBeNull();
    await expect(response.text()).resolves.toContain("profile");
  });
});
