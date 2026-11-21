import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchUserUrl,
  reportSsrfBlock,
  setSsrfBreadcrumb,
  type SsrfBlockEvent,
} from "../index";

/**
 * D91: every SSRF block is reported once with exactly the closed field set.
 * `reportSsrfBlock` is the single choke point: it writes the structured warning,
 * calls the per-request sink, and reaches Sentry only through a registered
 * breadcrumb (never an exception). No URL, query string or body is included.
 */
const EVENT: SsrfBlockEvent = {
  reason: "blocked-address",
  host: "internal.example",
  resolvedIp: "10.0.0.1",
  requestId: "req_42",
  actorId: "actor_9",
  linkId: "link_7",
};

describe("structured SSRF block telemetry (D91)", () => {
  afterEach(() => {
    // The breadcrumb sink is module-global; reset it so tests stay independent.
    setSsrfBreadcrumb(() => {});
    vi.restoreAllMocks();
  });

  it("logs a tagged warning and forwards the exact event to both sinks", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const onBlock = vi.fn<(event: SsrfBlockEvent) => void>();
    const breadcrumb = vi.fn<(event: SsrfBlockEvent) => void>();
    setSsrfBreadcrumb(breadcrumb);

    reportSsrfBlock(EVENT, onBlock);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith("ssrf-block", EVENT);
    expect(onBlock).toHaveBeenCalledTimes(1);
    expect(onBlock).toHaveBeenCalledWith(EVENT);
    expect(breadcrumb).toHaveBeenCalledTimes(1);
    expect(breadcrumb).toHaveBeenCalledWith(EVENT);
  });

  it("still reports when no breadcrumb sink is registered", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const onBlock = vi.fn<(event: SsrfBlockEvent) => void>();

    expect(() => reportSsrfBlock(EVENT, onBlock)).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(onBlock).toHaveBeenCalledWith(EVENT);
  });

  it("still reports when no per-request sink is supplied", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const breadcrumb = vi.fn<(event: SsrfBlockEvent) => void>();
    setSsrfBreadcrumb(breadcrumb);

    reportSsrfBlock(EVENT);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(breadcrumb).toHaveBeenCalledWith(EVENT);
  });

  it("forwards the event unchanged when the optional ids are absent", () => {
    const onBlock = vi.fn<(event: SsrfBlockEvent) => void>();
    const event: SsrfBlockEvent = {
      reason: "protocol-not-allowed",
      host: "example.com",
      resolvedIp: null,
      requestId: "req_43",
    };

    reportSsrfBlock(event, onBlock);

    expect(onBlock).toHaveBeenCalledTimes(1);
    expect(onBlock.mock.calls[0]?.[0]).toStrictEqual({
      reason: "protocol-not-allowed",
      host: "example.com",
      resolvedIp: null,
      requestId: "req_43",
    });
  });

  it("carries no url, query, header or body field in the payload", () => {
    const onBlock = vi.fn<(event: SsrfBlockEvent) => void>();

    reportSsrfBlock(EVENT, onBlock);

    const keys = Object.keys(onBlock.mock.calls[0]?.[0] ?? {}).toSorted();
    expect(keys).toStrictEqual([
      "actorId",
      "host",
      "linkId",
      "reason",
      "requestId",
      "resolvedIp",
    ]);
    const serialised = JSON.stringify(onBlock.mock.calls[0]?.[0]);
    expect(serialised).not.toContain("http");
    expect(serialised).not.toContain("token");
  });

  it("reaches the breadcrumb sink for a real fetchUserUrl rejection", async () => {
    const breadcrumb = vi.fn<(event: SsrfBlockEvent) => void>();
    setSsrfBreadcrumb(breadcrumb);
    const onBlock = vi.fn<(event: SsrfBlockEvent) => void>();

    await expect(
      fetchUserUrl("https://127.0.0.1/admin?key=secret", {
        requestId: "req_44",
        onBlock,
      }),
    ).rejects.toThrow();

    expect(onBlock).toHaveBeenCalledTimes(1);
    expect(breadcrumb).toHaveBeenCalledTimes(1);
    expect(breadcrumb).toHaveBeenCalledWith(onBlock.mock.calls[0]?.[0]);
    expect(JSON.stringify(breadcrumb.mock.calls[0]?.[0])).not.toContain(
      "key=secret",
    );
  });
});
