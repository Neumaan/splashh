import { beforeEach, describe, expect, it, vi } from "vitest";

import { createUpstashCheck } from "../index";

/**
 * Behaviour: the adapter builds a sliding-window limiter from the config it is
 * given (endpoint, token, ceiling, window, prefix) and returns the limiter's
 * raw yes/no decision with the reset time. The 429 contract itself belongs to
 * `slidingWindow` and is tested separately.
 */
const mocks = vi.hoisted(() => ({
  redis: vi.fn(),
  slidingWindow: vi.fn(),
  ratelimit: vi.fn(),
  decision: vi.fn(),
}));

vi.mock("@upstash/redis", () => ({
  Redis: class {
    constructor(config: unknown) {
      mocks.redis(config);
    }
    ping(): string {
      return "PONG";
    }
  },
}));

vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    constructor(config: unknown) {
      mocks.ratelimit(config);
    }
    async limit(key: string) {
      return await mocks.decision(key);
    }
    static slidingWindow(limit: number, window: string) {
      mocks.slidingWindow(limit, window);
      return { limit, window };
    }
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Upstash adapter", () => {
  it("builds the limiter from the supplied config", () => {
    createUpstashCheck({
      url: "http://localhost:8079",
      token: "local-token",
      limit: 3,
      window: "1 h",
      prefix: "saas:quiz",
    });
    expect(mocks.redis).toHaveBeenCalledWith({
      url: "http://localhost:8079",
      token: "local-token",
    });
    expect(mocks.slidingWindow).toHaveBeenCalledWith(3, "1 h");
    expect(mocks.ratelimit).toHaveBeenCalledWith(
      expect.objectContaining({ prefix: "saas:quiz" }),
    );
  });

  it("returns the limiter's decision for a key", async () => {
    mocks.decision.mockResolvedValue({ success: false, reset: 1_800_000_001 });
    const check = createUpstashCheck({
      url: "http://localhost:8079",
      token: "local-token",
      limit: 3,
      window: "1 h",
      prefix: "saas:quiz",
    });
    await expect(check("key:abc")).resolves.toStrictEqual({
      success: false,
      reset: 1_800_000_001,
    });
    expect(mocks.decision).toHaveBeenCalledWith("key:abc");
  });

  it("passes through an allowed decision unchanged", async () => {
    mocks.decision.mockResolvedValue({ success: true, reset: 0 });
    const check = createUpstashCheck({
      url: "http://localhost:8079",
      token: "local-token",
      limit: 3,
      window: "1 h",
      prefix: "saas:quiz",
    });
    await expect(check("key:abc")).resolves.toStrictEqual({
      success: true,
      reset: 0,
    });
  });
});
