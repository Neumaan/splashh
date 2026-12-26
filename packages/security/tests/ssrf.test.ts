import { describe, expect, it, vi } from "vitest";

import {
  SSRF_MAX_BYTES,
  SSRF_MAX_REDIRECTS,
  SSRF_TIMEOUT_MS,
  SSRF_USER_AGENT,
  SsrfError,
  assertSafeUrl,
  fetchUserUrl,
  inspectUserUrlChain,
  isPublicAddress,
  type HopResponse,
  type ResolvedAddress,
  type SsrfBlockEvent,
  type SsrfGuardOptions,
  type SsrfReason,
  type UserUrlChainInspection,
} from "../index";

const PUBLIC: ResolvedAddress = { address: "93.184.216.34", family: 4 };
const PUBLIC_V6: ResolvedAddress = {
  address: "2606:4700:4700::1111",
  family: 6,
};

function ok(text = "ok", status = 200): HopResponse {
  return {
    status,
    location: null,
    contentType: "text/html",
    body: new TextEncoder().encode(text),
  };
}

function redirect(location: string, status = 302): HopResponse {
  return { status, location, contentType: null, body: new Uint8Array() };
}

function resolverFor(
  ...addresses: ResolvedAddress[]
): NonNullable<SsrfGuardOptions["resolve"]> {
  return () => Promise.resolve(addresses);
}

function caught(run: () => void): SsrfError {
  try {
    run();
  } catch (error) {
    if (error instanceof SsrfError) {
      expect(error.name).toBe("SsrfError");
      return error;
    }
    throw error;
  }
  throw new Error("Expected an SsrfError");
}

async function rejection(promise: Promise<unknown>): Promise<SsrfError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof SsrfError) {
      expect(error.name).toBe("SsrfError");
      return error;
    }
    throw error;
  }
  throw new Error("Expected an SsrfError");
}

describe("isPublicAddress", () => {
  it.each([
    "127.0.0.1",
    "127.1.2.3",
    "10.0.0.1",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "198.18.0.1",
    "::",
    "::1",
    "fe80::1",
    "fc00::1",
    "fd12:3456::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "::ffff:7f00:1",
    "::ffff:a00:1",
    "::ffff:c0a8:101",
    "::ffff:0:0",
    "::FFFF:7F00:1",
    "not-an-ip",
  ])("rejects %s", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each([
    "8.8.8.8",
    "1.1.1.1",
    "93.184.216.34",
    "172.32.0.1",
    "2606:4700:4700::1111",
    "::ffff:8.8.8.8",
    "::ffff:808:808",
    "::ffff:5db8:d822",
  ])("allows %s", (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });
});

describe("assertSafeUrl", () => {
  it.each<[string, SsrfReason, string]>([
    [
      "http://example.com/",
      "protocol-not-allowed",
      "Only https: is allowed, got http:",
    ],
    [
      "ftp://example.com/",
      "protocol-not-allowed",
      "Only https: is allowed, got ftp:",
    ],
    [
      "https://user:pass@example.com/",
      "credentials-not-allowed",
      "URLs with embedded credentials are not fetched",
    ],
    [
      "https://user@example.com/",
      "credentials-not-allowed",
      "URLs with embedded credentials are not fetched",
    ],
    [
      "https://:pass@example.com/",
      "credentials-not-allowed",
      "URLs with embedded credentials are not fetched",
    ],
    [
      "https://example.com:8443/",
      "port-not-allowed",
      "Only port 443 is allowed, got 8443",
    ],
    [
      "https://127.0.0.1/",
      "blocked-address",
      "Refusing to connect to 127.0.0.1",
    ],
    ["https://[::1]/", "blocked-address", "Refusing to connect to ::1"],
    [
      "https://169.254.169.254/",
      "blocked-address",
      "Refusing to connect to 169.254.169.254",
    ],
  ])("rejects %s with %s", (value, reason, message) => {
    const error = caught(() => assertSafeUrl(new URL(value)));
    expect(error.reason).toBe(reason);
    expect(error.message).toBe(message);
  });

  it("accepts a public https URL on the default port", () => {
    expect(() =>
      assertSafeUrl(new URL("https://example.com/path")),
    ).not.toThrow();
    expect(() =>
      assertSafeUrl(new URL("https://example.com:443/path")),
    ).not.toThrow();
  });
});

describe("fetchUserUrl", () => {
  it("rejects when DNS resolves to a blocked address, before any request", async () => {
    let calls = 0;
    const transport: NonNullable<SsrfGuardOptions["transport"]> = () => {
      calls += 1;
      return Promise.resolve(ok());
    };

    const error = await rejection(
      fetchUserUrl("https://example.com/", {
        resolve: resolverFor({ address: "127.0.0.1", family: 4 }),
        transport,
      }),
    );

    expect(error.reason).toBe("blocked-address");
    expect(calls).toBe(0);
  });

  it("rejects when any answer is blocked, even if the first is public", async () => {
    const error = await rejection(
      fetchUserUrl("https://example.com/", {
        resolve: resolverFor(PUBLIC, { address: "10.0.0.1", family: 4 }),
        transport: () => Promise.resolve(ok()),
      }),
    );

    expect(error.reason).toBe("blocked-address");
    expect(error.message).toBe("Refusing to connect to 10.0.0.1");
  });

  it("rejects a hostname that resolves to nothing", async () => {
    const error = await rejection(
      fetchUserUrl("https://example.com/", {
        resolve: resolverFor(),
        transport: () => Promise.resolve(ok()),
      }),
    );

    expect(error.reason).toBe("dns-failed");
    expect(error.message).toBe("No addresses for example.com");
  });

  it("rejects an IPv6 literal without asking the resolver", async () => {
    let calls = 0;
    const error = await rejection(
      fetchUserUrl("https://[::1]/", {
        resolve: resolverFor(PUBLIC_V6),
        transport: () => {
          calls += 1;
          return Promise.resolve(ok());
        },
      }),
    );

    expect(error.reason).toBe("blocked-address");
    expect(calls).toBe(0);
  });

  it("follows a redirect only after re-checking the new URL", async () => {
    const seen: string[] = [];
    const transport: NonNullable<SsrfGuardOptions["transport"]> = (url) => {
      seen.push(url.href);
      return Promise.resolve(
        url.pathname === "/start" ? redirect("/next") : ok("final"),
      );
    };

    const result = await fetchUserUrl("https://example.com/start", {
      resolve: resolverFor(PUBLIC),
      transport,
    });

    expect(seen).toEqual([
      "https://example.com/start",
      "https://example.com/next",
    ]);
    expect(result.url.href).toBe("https://example.com/next");
    expect(new TextDecoder().decode(result.body)).toBe("final");
  });

  it("refuses the classic redirect to cloud metadata over http", async () => {
    let calls = 0;
    const transport: NonNullable<SsrfGuardOptions["transport"]> = () => {
      calls += 1;
      return Promise.resolve(
        redirect("http://169.254.169.254/latest/meta-data/"),
      );
    };

    const error = await rejection(
      fetchUserUrl("https://evil.example/", {
        resolve: resolverFor(PUBLIC),
        transport,
      }),
    );

    expect(error.reason).toBe("protocol-not-allowed");
    expect(calls).toBe(1);
  });

  it("stops after three redirects", async () => {
    let calls = 0;
    const transport: NonNullable<SsrfGuardOptions["transport"]> = () => {
      calls += 1;
      return Promise.resolve(redirect("/again"));
    };

    const error = await rejection(
      fetchUserUrl("https://example.com/", {
        resolve: resolverFor(PUBLIC),
        transport,
      }),
    );

    expect(error.reason).toBe("too-many-redirects");
    expect(error.message).toBe("More than 3 redirects");
    expect(calls).toBe(4);
  });

  it("treats a 300 response as a redirect", async () => {
    const seen: string[] = [];
    const transport: NonNullable<SsrfGuardOptions["transport"]> = (url) => {
      seen.push(url.href);
      return Promise.resolve(
        url.pathname === "/start" ? redirect("/next", 300) : ok("final"),
      );
    };

    const result = await fetchUserUrl("https://example.com/start", {
      resolve: resolverFor(PUBLIC),
      transport,
    });

    expect(seen).toEqual([
      "https://example.com/start",
      "https://example.com/next",
    ]);
    expect(result.status).toBe(200);
  });

  it("rejects a redirect target that is not a URL", async () => {
    const error = await rejection(
      fetchUserUrl("https://example.com/", {
        resolve: resolverFor(PUBLIC),
        transport: () => Promise.resolve(redirect("http://[")),
      }),
    );

    expect(error.reason).toBe("invalid-url");
    expect(error.message).toBe("Redirect target is not a URL");
    expect(error.cause).toBeInstanceOf(TypeError);
  });

  it("does not treat a 400 response as a redirect", async () => {
    let calls = 0;
    const transport: NonNullable<SsrfGuardOptions["transport"]> = () => {
      calls += 1;
      return Promise.resolve({
        ...ok("bad request", 400),
        location: "/elsewhere",
      });
    };

    const result = await fetchUserUrl("https://example.com/", {
      resolve: resolverFor(PUBLIC),
      transport,
    });

    expect(result.status).toBe(400);
    expect(calls).toBe(1);
  });

  it("rejects a redirect without a Location header", async () => {
    const error = await rejection(
      fetchUserUrl("https://example.com/", {
        resolve: resolverFor(PUBLIC),
        transport: () =>
          Promise.resolve({ ...ok(), status: 301, location: null }),
      }),
    );

    expect(error.reason).toBe("redirect-without-location");
    expect(error.message).toBe("HTTP 301 without a Location header");
  });

  it("enforces the body cap even for an injected transport", async () => {
    const error = await rejection(
      fetchUserUrl("https://example.com/", {
        resolve: resolverFor(PUBLIC),
        transport: () => Promise.resolve(ok("12345")),
        maxBytes: 4,
      }),
    );

    expect(error.reason).toBe("response-too-large");
    expect(error.message).toBe("Response exceeded its cap");
  });

  it("accepts a body exactly at the cap", async () => {
    const result = await fetchUserUrl("https://example.com/", {
      resolve: resolverFor(PUBLIC),
      transport: () => Promise.resolve(ok("1234")),
      maxBytes: 4,
    });

    expect(result.body.byteLength).toBe(4);
  });

  it("rejects when the time budget is exactly exhausted", async () => {
    const now = vi.spyOn(Date, "now");
    now.mockReturnValueOnce(1_000).mockReturnValueOnce(1_100);

    let calls = 0;
    try {
      const error = await rejection(
        fetchUserUrl("https://example.com/", {
          resolve: resolverFor(PUBLIC),
          transport: () => {
            calls += 1;
            return Promise.resolve(ok());
          },
          timeoutMs: 100,
        }),
      );

      expect(error.reason).toBe("timeout");
      expect(error.message).toBe("Request exceeded its time budget");
      expect(calls).toBe(0);
    } finally {
      now.mockRestore();
    }
  });

  it("hands the checked address and a positive budget to the transport", async () => {
    let pinned: ResolvedAddress | undefined;
    let budget = 0;
    const transport: NonNullable<SsrfGuardOptions["transport"]> = (
      _url,
      address,
      timeoutMs,
    ) => {
      pinned = address;
      budget = timeoutMs;
      return Promise.resolve(ok());
    };

    await fetchUserUrl("https://example.com/", {
      resolve: resolverFor(PUBLIC),
      transport,
    });

    expect(pinned).toEqual(PUBLIC);
    expect(budget).toBeGreaterThan(0);
    expect(budget).toBeLessThanOrEqual(8_000);
  });

  it("returns a non-2xx final response instead of throwing", async () => {
    const result = await fetchUserUrl("https://example.com/", {
      resolve: resolverFor(PUBLIC),
      transport: () => Promise.resolve(ok("missing", 404)),
    });

    expect(result.status).toBe(404);
  });

  it("rejects a malformed URL before any network work", async () => {
    const error = await rejection(fetchUserUrl("not a url"));
    expect(error.reason).toBe("invalid-url");
    expect(error.message).toBe("Not a valid URL");
    expect(error.cause).toBeInstanceOf(TypeError);
  });

  it("caps a response at two megabytes by default", () => {
    expect(SSRF_MAX_BYTES).toBe(2 * 1024 * 1024);
  });

  it("pins the redirect cap, the deadline and a clear user agent (D45)", () => {
    expect(SSRF_MAX_REDIRECTS).toBe(3);
    expect(SSRF_TIMEOUT_MS).toBe(8000);
    // The product name comes from D108; the guard must identify its caller.
    expect(SSRF_USER_AGENT).toBe("Splashh/1.0");
  });
});

describe("every rejection is logged exactly once (D91)", () => {
  const PUBLIC_ONLY = resolverFor(PUBLIC);

  const cases: readonly {
    readonly name: string;
    readonly url: string;
    readonly options: SsrfGuardOptions;
    readonly reason: SsrfReason;
  }[] = [
    {
      name: "a malformed url",
      url: "not a url",
      options: {},
      reason: "invalid-url",
    },
    {
      name: "an http protocol",
      url: "http://example.com/",
      options: {},
      reason: "protocol-not-allowed",
    },
    {
      name: "embedded credentials",
      url: "https://user:pass@example.com/",
      options: {},
      reason: "credentials-not-allowed",
    },
    {
      name: "a non-default port",
      url: "https://example.com:8443/",
      options: {},
      reason: "port-not-allowed",
    },
    {
      name: "a literal private address",
      url: "https://127.0.0.1/",
      options: {},
      reason: "blocked-address",
    },
    {
      name: "a dns failure",
      url: "https://example.com/",
      options: { resolve: resolverFor() },
      reason: "dns-failed",
    },
    {
      name: "a redirect without a location",
      url: "https://example.com/",
      options: {
        resolve: PUBLIC_ONLY,
        transport: () =>
          Promise.resolve({ ...ok(), status: 301, location: null }),
      },
      reason: "redirect-without-location",
    },
    {
      name: "too many redirects",
      url: "https://example.com/",
      options: {
        resolve: PUBLIC_ONLY,
        transport: () => Promise.resolve(redirect("/again")),
      },
      reason: "too-many-redirects",
    },
    {
      name: "an oversized body",
      url: "https://example.com/",
      options: {
        resolve: PUBLIC_ONLY,
        transport: () => Promise.resolve(ok("12345")),
        maxBytes: 4,
      },
      reason: "response-too-large",
    },
  ];

  it.each(cases)("logs $name as $reason", async ({ url, options, reason }) => {
    const events: SsrfBlockEvent[] = [];
    const error = await rejection(
      fetchUserUrl(url, { ...options, onBlock: (event) => events.push(event) }),
    );
    expect(error.reason).toBe(reason);
    expect(events).toHaveLength(1);
    expect(events[0]?.reason).toBe(reason);
    expect(events[0]?.requestId).toMatch(/^[A-Za-z0-9_-]+$/u);
  });

  it("uses the host of an invalid URL as an empty string", async () => {
    const events: SsrfBlockEvent[] = [];
    await rejection(
      fetchUserUrl("not a url", { onBlock: (event) => events.push(event) }),
    );
    expect(events[0]?.host).toBe("");
    expect(events[0]?.resolvedIp).toBeNull();
  });

  it("does not log an error that is not an SSRF rejection", async () => {
    const events: SsrfBlockEvent[] = [];
    const failure = new Error("transport exploded");
    await expect(
      fetchUserUrl("https://example.com/", {
        resolve: resolverFor(PUBLIC),
        transport: () => Promise.reject(failure),
        onBlock: (event) => events.push(event),
      }),
    ).rejects.toBe(failure);
    expect(events).toStrictEqual([]);
  });

  it("preserves empty optional ids on the block event", async () => {
    const events: SsrfBlockEvent[] = [];
    await rejection(
      fetchUserUrl("https://127.0.0.1/", {
        requestId: "req_empty",
        actorId: "",
        linkId: "",
        onBlock: (event) => events.push(event),
      }),
    );
    expect(events[0]).toStrictEqual({
      reason: "blocked-address",
      host: "127.0.0.1",
      resolvedIp: "127.0.0.1",
      requestId: "req_empty",
      actorId: "",
      linkId: "",
    });
  });
});

describe("DNS rebinding", () => {
  it("rejects a host whose second answer is private on the next hop", async () => {
    const seen: string[] = [];
    const transport: NonNullable<SsrfGuardOptions["transport"]> = (url) => {
      seen.push(url.hostname);
      return Promise.resolve(redirect("https://next.example/"));
    };

    const error = await rejection(
      fetchUserUrl("https://public.example/", {
        resolve: (hostname) => {
          if (hostname === "public.example") {
            return Promise.resolve([PUBLIC]);
          }
          seen.push(hostname);
          return Promise.resolve([{ address: "10.0.0.1", family: 4 }]);
        },
        transport,
      }),
    );

    expect(error.reason).toBe("blocked-address");
    expect(error.resolvedIp).toBe("10.0.0.1");
    expect(seen).toStrictEqual(["public.example", "next.example"]);
  });
});

function redirectChainTransport(url: URL) {
  if (url.href === "https://start.example/go") {
    return Promise.resolve(redirect("https://hop.example/step1", 302));
  }
  if (url.href === "https://hop.example/step1") {
    return Promise.resolve(redirect("/step2", 301));
  }
  return Promise.resolve(ok("final page", 200));
}

function midFailureChainTransport(url: URL) {
  if (url.href === "https://start.example/go") {
    return Promise.resolve(redirect("https://mid.example/check", 302));
  }
  return Promise.resolve(redirect("http://169.254.169.254/latest", 302));
}

describe("inspectUserUrlChain", () => {
  it("captures submitted, intermediate redirect hops and final URL for a complete chain", async () => {
    const result: UserUrlChainInspection = await inspectUserUrlChain(
      "https://start.example/go",
      {
        resolve: resolverFor(PUBLIC),
        transport: redirectChainTransport,
      },
    );

    expect(result.complete).toBe(true);
    if (!result.complete) {
      throw new Error("Expected complete chain");
    }
    expect(result.submittedUrl.href).toBe("https://start.example/go");
    expect(result.finalUrl.href).toBe("https://hop.example/step2");
    expect(result.observedUrls.map((entry) => entry.href)).toStrictEqual([
      "https://start.example/go",
      "https://hop.example/step1",
      "https://hop.example/step2",
    ]);
    expect(result.response).toStrictEqual({
      url: new URL("https://hop.example/step2"),
      status: 200,
      contentType: "text/html",
      body: new TextEncoder().encode("final page"),
    });
  });

  it("returns partial observedUrls and emits one D91 block event when a chain fails midway", async () => {
    const events: SsrfBlockEvent[] = [];

    const result = await inspectUserUrlChain("https://start.example/go", {
      resolve: resolverFor(PUBLIC),
      transport: midFailureChainTransport,
      requestId: "req_chain_mid",
      actorId: "user-1",
      linkId: "link-1",
      onBlock: (event) => events.push(event),
    });

    expect(result.complete).toBe(false);
    if (result.complete) {
      throw new Error("Expected incomplete chain");
    }
    expect(result.error).toBeInstanceOf(SsrfError);
    expect(result.error.reason).toBe("protocol-not-allowed");
    expect(result.observedUrls.map((entry) => entry.href)).toStrictEqual([
      "https://start.example/go",
      "https://mid.example/check",
      "http://169.254.169.254/latest",
    ]);
    expect(events).toStrictEqual([
      {
        reason: "protocol-not-allowed",
        host: "start.example",
        resolvedIp: null,
        requestId: "req_chain_mid",
        actorId: "user-1",
        linkId: "link-1",
      },
    ]);
  });

  it("returns empty observedUrls when the submitted input is not a valid URL", async () => {
    const events: SsrfBlockEvent[] = [];
    const result = await inspectUserUrlChain("not a url", {
      onBlock: (event) => events.push(event),
    });

    expect(result.complete).toBe(false);
    if (result.complete) {
      throw new Error("Expected incomplete chain");
    }
    expect(result.error.reason).toBe("invalid-url");
    expect(result.observedUrls).toStrictEqual([]);
    expect(events).toHaveLength(1);
    expect(events[0]?.reason).toBe("invalid-url");
  });

  it("captures the submitted URL when protocol or port fails on hop zero", async () => {
    const events: SsrfBlockEvent[] = [];
    const result = await inspectUserUrlChain("https://example.com:8443/path", {
      onBlock: (event) => events.push(event),
    });

    expect(result.complete).toBe(false);
    if (result.complete) {
      throw new Error("Expected incomplete chain");
    }
    expect(result.error.reason).toBe("port-not-allowed");
    expect(result.observedUrls.map((entry) => entry.href)).toStrictEqual([
      "https://example.com:8443/path",
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]?.reason).toBe("port-not-allowed");
  });

  it("captures every hop including the rejected 4th redirect when maxRedirects is exceeded", async () => {
    let hop = 0;
    const result = await inspectUserUrlChain("https://example.com/0", {
      resolve: resolverFor(PUBLIC),
      transport: () => {
        hop += 1;
        return Promise.resolve(redirect(`/${String(hop)}`, 302));
      },
    });

    expect(result.complete).toBe(false);
    if (result.complete) {
      throw new Error("Expected incomplete chain");
    }
    expect(result.error.reason).toBe("too-many-redirects");
    expect(result.observedUrls.map((entry) => entry.href)).toStrictEqual([
      "https://example.com/0",
      "https://example.com/1",
      "https://example.com/2",
      "https://example.com/3",
      "https://example.com/4",
    ]);
  });

  it("rethrows non-SSRF errors without swallowing unexpected failures", async () => {
    const failure = new Error("unexpected transport error");
    await expect(
      inspectUserUrlChain("https://example.com/", {
        resolve: resolverFor(PUBLIC),
        transport: () => Promise.reject(failure),
      }),
    ).rejects.toBe(failure);
  });
});
