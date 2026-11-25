import { beforeEach, describe, expect, it, vi } from "vitest";

const sentry = vi.hoisted(() => ({ init: vi.fn() }));
vi.mock("@sentry/react", () => ({ init: sentry.init }));

import { initSentry } from "../../src/observability/sentry";

describe("web Sentry", () => {
  beforeEach(() => {
    sentry.init.mockClear();
  });

  it("stays silent without a DSN outside production", () => {
    expect(() => initSentry(undefined, "release")).not.toThrow();
    expect(sentry.init).not.toHaveBeenCalled();
  });

  it("refuses to start production without a DSN", () => {
    expect(() => initSentry(undefined, "release", true)).toThrow(
      "VITE_SENTRY_DSN is required in production",
    );
  });

  it("initializes with no sampling and scrubs emails and tokens", () => {
    initSentry("https://key@sentry.test/1", "release", true);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the mocked call argument is `any`; the test reads the options it supplied
    const options = sentry.init.mock.calls[0]?.[0] as {
      tracesSampleRate: number;
      beforeSend: (event: { message?: string }) => { message?: string };
    };
    expect(options.tracesSampleRate).toBe(0);
    expect(
      options.beforeSend({ message: "asha@example.com Bearer abc.def" }),
    ).toStrictEqual({ message: "[EMAIL] Bearer [TOKEN]" });
  });
});
