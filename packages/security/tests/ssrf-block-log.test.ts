import { describe, expect, it } from "vitest";

import {
  fetchUserUrl,
  type HopResponse,
  type ResolvedAddress,
  type SsrfBlockEvent,
  type SsrfGuardOptions,
} from "../index";

/**
 * Behaviour: every rejection emits exactly one structured D91 event — reason,
 * host, resolvedIp, requestId and optional actor/link ids — with no URL,
 * query string, redirect target or response body.
 */
const PUBLIC: ResolvedAddress = { address: "93.184.216.34", family: 4 };
const PRIVATE: ResolvedAddress = { address: "10.0.0.1", family: 4 };

function redirect(location: string): HopResponse {
  return { status: 302, location, contentType: null, body: new Uint8Array() };
}

function capture(options: Partial<SsrfGuardOptions> = {}): {
  events: SsrfBlockEvent[];
  guard: SsrfGuardOptions;
} {
  const events: SsrfBlockEvent[] = [];
  return {
    events,
    guard: {
      requestId: "req_fixed",
      actorId: "actor_42",
      linkId: "link_99",
      onBlock: (event) => events.push(event),
      ...options,
    },
  };
}

async function rejection(
  options: SsrfGuardOptions,
  url: string,
): Promise<void> {
  await expect(fetchUserUrl(url, options)).rejects.toThrow();
}

describe("structured SSRF block log (D91)", () => {
  it("logs a literal private address with its resolved ip and ids", async () => {
    const { events, guard } = capture();
    await rejection(guard, "https://127.0.0.1/secret?token=abc");
    expect(events).toHaveLength(1);
    expect(events[0]).toStrictEqual({
      reason: "blocked-address",
      host: "127.0.0.1",
      resolvedIp: "127.0.0.1",
      requestId: "req_fixed",
      actorId: "actor_42",
      linkId: "link_99",
    });
  });

  it("logs a hostname that resolves to a private address", async () => {
    const { events, guard } = capture({
      resolve: () => Promise.resolve([PRIVATE]),
    });
    await rejection(guard, "https://internal.example/page");
    expect(events[0]).toStrictEqual({
      reason: "blocked-address",
      host: "internal.example",
      resolvedIp: "10.0.0.1",
      requestId: "req_fixed",
      actorId: "actor_42",
      linkId: "link_99",
    });
  });

  it("logs a public-to-private redirect without leaking the target URL", async () => {
    const { events, guard } = capture({
      resolve: (hostname) =>
        Promise.resolve(hostname === "public.example" ? [PUBLIC] : [PRIVATE]),
      transport: () =>
        Promise.resolve(redirect("https://10.0.0.1/admin?key=abc")),
    });
    await rejection(guard, "https://public.example/start");
    expect(events).toHaveLength(1);
    expect(events[0]?.reason).toBe("blocked-address");
    expect(events[0]?.host).toBe("10.0.0.1");
    expect(JSON.stringify(events[0])).not.toContain("key=abc");
    expect(JSON.stringify(events[0])).not.toContain("https://");
  });

  it("logs a rejected protocol with an empty resolved ip", async () => {
    const { events, guard } = capture();
    await rejection(guard, "http://public.example/page");
    expect(events[0]).toStrictEqual({
      reason: "protocol-not-allowed",
      host: "public.example",
      resolvedIp: null,
      requestId: "req_fixed",
      actorId: "actor_42",
      linkId: "link_99",
    });
  });

  it("logs a fourth redirect without a body or location", async () => {
    const { events, guard } = capture({
      resolve: () => Promise.resolve([PUBLIC]),
      transport: () => Promise.resolve(redirect("https://public.example/next")),
    });
    await rejection(guard, "https://public.example/start");
    expect(events).toHaveLength(1);
    expect(events[0]?.reason).toBe("too-many-redirects");
    expect(JSON.stringify(events[0])).not.toContain("location");
    expect(JSON.stringify(events[0])).not.toContain("https://");
  });

  it("never includes a url, body or location key in any event", async () => {
    const { events, guard } = capture({
      resolve: () => Promise.resolve([PRIVATE]),
    });
    await rejection(guard, "https://bad.example/path?token=xyz");
    const keys = Object.keys(events[0] ?? {}).toSorted();
    expect(keys).toEqual([
      "actorId",
      "host",
      "linkId",
      "reason",
      "requestId",
      "resolvedIp",
    ]);
  });
});
