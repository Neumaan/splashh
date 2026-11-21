import { assert, property, string } from "fast-check";
import { describe, expect, it, vi } from "vitest";

import {
  honeypotIsClean,
  verifyTurnstile,
  type TurnstileFetcher,
} from "../index";

/**
 * Behaviour: an empty honeypot passes; Turnstile is fail-closed on a missing or
 * invalid token and fail-open on a siteverify network error. The HTTP client is
 * a third-party double; the one sanctioned client is used in production.
 */
function fetcherReturning(success: boolean | Error | string): TurnstileFetcher {
  return {
    post: () =>
      Promise.resolve({
        json: () =>
          success instanceof Error
            ? Promise.reject(success)
            : Promise.resolve<{ success?: unknown }>({ success }),
      }),
  };
}

describe("honeypot", () => {
  it("is clean only when the hidden field is empty", () => {
    expect(honeypotIsClean(undefined)).toBe(true);
    expect(honeypotIsClean("")).toBe(true);
    expect(honeypotIsClean("bot-filled")).toBe(false);
  });
});

describe("Turnstile verifier (D102)", () => {
  it("fails closed on a missing token without calling siteverify", async () => {
    const fetcher = fetcherReturning(true);
    await expect(
      verifyTurnstile({ token: "", secret: "secret" }, fetcher),
    ).resolves.toBe("reject");
  });

  it("passes a valid token and rejects an explicitly invalid one", async () => {
    await expect(
      verifyTurnstile(
        { token: "valid", secret: "secret" },
        fetcherReturning(true),
      ),
    ).resolves.toBe("pass");
    await expect(
      verifyTurnstile(
        { token: "bad", secret: "secret" },
        fetcherReturning(false),
      ),
    ).resolves.toBe("reject");
  });

  it("fails open on a network error", async () => {
    await expect(
      verifyTurnstile(
        { token: "valid", secret: "secret" },
        fetcherReturning(new Error("siteverify timeout")),
      ),
    ).resolves.toBe("network-fail");
  });

  it("rejects any success value other than the boolean true", async () => {
    await expect(
      verifyTurnstile(
        { token: "valid", secret: "secret" },
        fetcherReturning("yes"),
      ),
    ).resolves.toBe("reject");
  });

  it("posts secret, response and optional remote ip to the configured endpoint", async () => {
    let posted:
      | { url: string; options: { timeout: number; body: URLSearchParams } }
      | undefined;
    const fetcher: TurnstileFetcher = {
      post: (url, options) => {
        posted = { url, options };
        return Promise.resolve({
          json: () => Promise.resolve({ success: true }),
        });
      },
    };
    const outcome = await verifyTurnstile(
      { token: "token_1", secret: "secret_1", remoteIp: "203.0.113.9" },
      fetcher,
    );
    expect(outcome).toBe("pass");
    // Cloudflare's documented siteverify endpoint and the D102 timeout band.
    expect(posted?.url).toBe(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    );
    expect(posted?.options.timeout).toBe(2500);
    expect(posted?.options.body.get("secret")).toBe("secret_1");
    expect(posted?.options.body.get("response")).toBe("token_1");
    expect(posted?.options.body.get("remoteip")).toBe("203.0.113.9");
  });

  it("omits remoteip when no client ip is supplied", async () => {
    let body: URLSearchParams | undefined;
    const fetcher: TurnstileFetcher = {
      post: (_url, options) => {
        body = options.body;
        return Promise.resolve({
          json: () => Promise.resolve({ success: true }),
        });
      },
    };
    await verifyTurnstile({ token: "token_1", secret: "secret_1" }, fetcher);
    expect(body?.has("remoteip")).toBe(false);
  });

  it("never calls siteverify when the token is an empty string", async () => {
    const post = vi.fn(() =>
      Promise.resolve({ json: () => Promise.resolve({ success: true }) }),
    );
    await expect(
      verifyTurnstile({ token: "", secret: "secret" }, { post }),
    ).resolves.toBe("reject");
    expect(post).not.toHaveBeenCalled();
  });

  it("fails open when the siteverify request itself rejects", async () => {
    const fetcher: TurnstileFetcher = {
      post: () => Promise.reject(new Error("connection refused")),
    };
    await expect(
      verifyTurnstile({ token: "token_1", secret: "secret" }, fetcher),
    ).resolves.toBe("network-fail");
  });

  it.each([false, 0, null, "true", undefined])(
    "rejects a success value of %s",
    async (success) => {
      const fetcher: TurnstileFetcher = {
        post: () =>
          Promise.resolve({
            json: () => Promise.resolve({ success }),
          }),
      };
      await expect(
        verifyTurnstile({ token: "token_1", secret: "secret" }, fetcher),
      ).resolves.toBe("reject");
    },
  );

  it("rejects an empty siteverify response body", async () => {
    const fetcher: TurnstileFetcher = {
      post: () =>
        Promise.resolve({
          json: () => Promise.resolve<{ success?: unknown }>({}),
        }),
    };
    await expect(
      verifyTurnstile({ token: "token_1", secret: "secret" }, fetcher),
    ).resolves.toBe("reject");
  });
});

describe("honeypot property", () => {
  it("accepts only the two empty forms for arbitrary input", () => {
    assert(
      property(string({ maxLength: 40 }), (value) => {
        expect(honeypotIsClean(value)).toBe(value === "");
        return true;
      }),
      { numRuns: 200 },
    );
    expect(honeypotIsClean(undefined)).toBe(true);
  });
});
