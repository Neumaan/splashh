/// <reference types="node" />
import { describe, expect, it, vi } from "vitest";

import { safeFetch } from "../index";

/**
 * D28: there is one outbound client, with an 8-second timeout and retries only
 * for GET on transient statuses. ky exposes an injectable `fetch` seam, so the
 * policy is observed through real client behaviour without any network or
 * substitute for the module under test. Expected values come from D28.
 */
const URL = "https://trusted.example/resource";
const TIMEOUT_MS = 8000;
const LIMIT = 2;
const RETRYABLE = [408, 429, 500, 502, 503, 504];

function transport(status: number): {
  fetch: (input: Request, init?: RequestInit) => Promise<Response>;
  calls: () => number;
} {
  let count = 0;
  const fetch = vi.fn(() => {
    count += 1;
    return Promise.resolve(new Response("failure", { status }));
  });
  return { fetch, calls: () => count };
}

async function request(
  method: "get" | "post",
  fetch: (input: Request, init?: RequestInit) => Promise<Response>,
): Promise<void> {
  await expect(
    safeFetch(URL, {
      method,
      fetch,
      retry: { delay: () => 0 },
      throwHttpErrors: true,
    }),
  ).rejects.toThrow();
}

describe("safeFetch outbound policy (D28)", () => {
  it("retries a transient GET failure twice, then fails", async () => {
    const { fetch, calls } = transport(503);
    await request("get", fetch);
    // One initial attempt plus exactly two retries (SAFE_FETCH_RETRIES = 2).
    expect(calls()).toBe(1 + LIMIT);
  });

  it("never retries a POST, even on a transient status", async () => {
    const { fetch, calls } = transport(503);
    await request("post", fetch);
    expect(calls()).toBe(1);
  });

  it("does not retry a status outside the retryable set", async () => {
    const { fetch, calls } = transport(400);
    await request("get", fetch);
    expect(calls()).toBe(1);
  });

  it.each(RETRYABLE)("retries GET on status %i", async (status) => {
    const { fetch, calls } = transport(status);
    await request("get", fetch);
    expect(calls()).toBe(1 + LIMIT);
  });

  it("carries the decided retry configuration", async () => {
    let observed:
      { limit: number; methods: unknown; statuses: unknown } | undefined;
    const { fetch } = transport(400);
    await expect(
      safeFetch(URL, {
        fetch,
        retry: { delay: () => 0 },
        hooks: {
          beforeRequest: [
            ({ options }) => {
              observed = {
                limit: options.retry.limit,
                methods: options.retry.methods,
                statuses: options.retry.statusCodes,
              };
            },
          ],
        },
      }),
    ).rejects.toThrow();
    expect(observed).toStrictEqual({
      limit: LIMIT,
      methods: ["get"],
      statuses: RETRYABLE,
    });
  });

  it("aborts a stalled request at the 8-second deadline", async () => {
    vi.useFakeTimers();
    try {
      const pending = safeFetch(URL, {
        fetch: () => new Promise<Response>(() => {}),
        retry: { limit: 0 },
      });
      const assertion = expect(pending).rejects.toMatchObject({
        name: "TimeoutError",
      });
      await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });
});
