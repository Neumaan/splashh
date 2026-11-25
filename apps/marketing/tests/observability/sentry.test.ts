/** T03.06: the Worker starts Sentry only with a DSN and refuses in production without one. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  dsn: undefined as string | undefined,
  init: vi.fn(),
}));
vi.mock("@sentry/astro", () => ({ init: state.init }));
vi.mock("../../src/env", () => ({
  loadMarketingEnv: () => ({
    PUBLIC_SENTRY_DSN: state.dsn,
    PUBLIC_SENTRY_RELEASE: "release",
  }),
}));

import { initSentry } from "../../src/observability/sentry";

describe("marketing Sentry", () => {
  beforeEach(() => {
    state.dsn = undefined;
    state.init.mockClear();
  });

  it("stays silent without a DSN outside production", () => {
    expect(() => initSentry()).not.toThrow();
    expect(state.init).not.toHaveBeenCalled();
  });

  it("refuses to start production without a DSN", () => {
    expect(() => initSentry(true)).toThrow(
      "PUBLIC_SENTRY_DSN is required in production",
    );
  });

  it("initializes with no sampling and scrubs the event", () => {
    state.dsn = "https://key@sentry.test/1";
    initSentry(true);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the recorded call argument is `any`; the test reads the options this call supplied
    const options = state.init.mock.calls[0]?.[0] as {
      tracesSampleRate: number;
      beforeSend: (event: { message?: string }) => { message?: string };
    };
    expect(options.tracesSampleRate).toBe(0);
    expect(
      options.beforeSend({ message: "asha@example.com Bearer abc.def" }),
    ).toStrictEqual({ message: "[EMAIL] Bearer [TOKEN]" });
  });
});
