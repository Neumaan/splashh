import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SSRF_MAX_BYTES,
  SsrfError,
  fetchUserUrl,
  type HopResponse,
  type ResolvedAddress,
  type SsrfGuardOptions,
} from "../index";

interface KyOptions {
  readonly fetch: (input: Request, init?: RequestInit) => Promise<Response>;
  readonly redirect: string;
  readonly retry: number;
  readonly timeout: number;
  readonly throwHttpErrors: boolean;
  readonly credentials: string;
  readonly headers: { readonly accept: string };
  readonly maxResponseSize: number;
}

interface MockKyResponse {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  readonly body?: { cancel(): Promise<void> | void } | undefined;
  arrayBuffer(): Promise<ArrayBuffer>;
}

interface AgentOptions {
  readonly connect: {
    readonly lookup: (
      hostname: string,
      options: { readonly all?: boolean },
      callback: (...args: unknown[]) => void,
    ) => void;
  };
}

interface DnsOptions {
  readonly all: boolean;
  readonly verbatim: boolean;
}

interface DnsAnswer {
  readonly address: string;
  readonly family: number;
}

const kyMock = vi.hoisted(() => ({
  get: vi.fn<(url: URL, options: KyOptions) => Promise<MockKyResponse>>(),
}));

const kyErrors = vi.hoisted(() => {
  class MockResponseSizeError extends Error {}
  class MockTimeoutError extends Error {}
  return {
    ResponseSizeError: MockResponseSizeError,
    TimeoutError: MockTimeoutError,
  };
});

const agentMock = vi.hoisted(() => {
  const ctor = vi.fn<(options: AgentOptions) => void>();
  const close = vi.fn<() => void>();
  let instance: { close: () => void } | undefined;

  function Agent(options: AgentOptions) {
    ctor(options);
    const created = { close };
    instance = created;
    return created;
  }

  return {
    ctor,
    close,
    Agent,
    get instance() {
      return instance;
    },
    reset() {
      ctor.mockReset();
      close.mockReset();
      instance = undefined;
    },
  };
});

const dnsMock = vi.hoisted(() => ({
  lookup:
    vi.fn<(hostname: string, options: DnsOptions) => Promise<DnsAnswer[]>>(),
}));

vi.mock("ky", () => ({
  // security now also imports @saas/errors (Turnstile uses safeFetch), so the
  // ky double must expose `create` as well as `get` for that module to load.
  default: { get: kyMock.get, create: vi.fn() },
  ResponseSizeError: kyErrors.ResponseSizeError,
  TimeoutError: kyErrors.TimeoutError,
}));

vi.mock("undici", () => ({ Agent: agentMock.Agent }));

vi.mock("node:dns/promises", () => ({ lookup: dnsMock.lookup }));

const PUBLIC: ResolvedAddress = { address: "93.184.216.34", family: 4 };
const PUBLIC_V6: ResolvedAddress = {
  address: "2606:4700:4700::1111",
  family: 6,
};

function publicAddresses(): Promise<readonly ResolvedAddress[]> {
  return Promise.resolve([PUBLIC]);
}

type Transport = NonNullable<SsrfGuardOptions["transport"]>;

function okHop(text = "ok", status = 200): HopResponse {
  return {
    status,
    location: null,
    contentType: "text/html",
    body: new TextEncoder().encode(text),
  };
}

function headerMap(values: Record<string, string>) {
  return { get: (name: string) => values[name] ?? null };
}

function kyResponse(overrides: Partial<MockKyResponse> = {}): MockKyResponse {
  return {
    status: 200,
    headers: headerMap({ "content-type": "text/html" }),
    body: { cancel: vi.fn() },
    arrayBuffer: () => Promise.resolve(new TextEncoder().encode("ok").buffer),
    ...overrides,
  };
}

async function rejection(promise: Promise<unknown>): Promise<SsrfError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof SsrfError) {
      return error;
    }
    throw error;
  }
  throw new Error("Expected an SsrfError");
}

function lastKyOptions(): KyOptions | undefined {
  return kyMock.get.mock.calls.at(-1)?.[1];
}

beforeEach(() => {
  kyMock.get.mockReset();
  agentMock.reset();
  dnsMock.lookup.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("system transport", () => {
  it("pins the agent, sends the safety options, and returns the body", async () => {
    kyMock.get.mockResolvedValue(kyResponse());
    const fetchMock = vi.fn<
      (input: Request, init?: RequestInit) => Promise<Response>
    >(() => Promise.resolve(new Response("ok")));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchUserUrl("https://example.com/", {
      resolve: () => Promise.resolve([PUBLIC]),
    });

    expect(result.status).toBe(200);
    expect(result.contentType).toBe("text/html");
    expect(new TextDecoder().decode(result.body)).toBe("ok");

    const options = lastKyOptions();
    expect(options).toMatchObject({
      redirect: "manual",
      retry: 0,
      throwHttpErrors: false,
      credentials: "omit",
      headers: { accept: "text/html,application/xhtml+xml" },
      maxResponseSize: SSRF_MAX_BYTES,
    });
    expect(options?.timeout).toBeGreaterThan(0);

    expect(agentMock.ctor).toHaveBeenCalledWith({
      connect: { lookup: expect.any(Function) },
    });
    expect(agentMock.close).toHaveBeenCalledOnce();

    const lookup = agentMock.ctor.mock.calls[0]?.[0].connect.lookup;
    const callback = vi.fn();
    lookup?.("example.com", { all: true }, callback);
    expect(callback).toHaveBeenCalledWith(null, [PUBLIC]);
    callback.mockClear();
    lookup?.("example.com", {}, callback);
    expect(callback).toHaveBeenCalledWith(null, PUBLIC.address, PUBLIC.family);

    await options?.fetch(new Request("https://example.com/"));
    expect(fetchMock).toHaveBeenCalledWith(expect.any(Request), {
      dispatcher: agentMock.instance,
    });
  });

  it.each([300, 302])("treats a %i response as a redirect", async (status) => {
    const cancel = vi.fn();
    kyMock.get
      .mockResolvedValueOnce(
        kyResponse({
          status,
          headers: headerMap({ location: "https://example.com/next" }),
          body: { cancel },
        }),
      )
      .mockResolvedValueOnce(kyResponse());

    const result = await fetchUserUrl("https://example.com/", {
      resolve: () => Promise.resolve([PUBLIC]),
    });

    expect(result.url.href).toBe("https://example.com/next");
    expect(cancel).toHaveBeenCalledOnce();
    expect(kyMock.get).toHaveBeenCalledTimes(2);
  });

  it("cancels a redirect body that may be absent", async () => {
    kyMock.get
      .mockResolvedValueOnce(
        kyResponse({
          status: 302,
          headers: headerMap({ location: "/next" }),
          body: undefined,
        }),
      )
      .mockResolvedValueOnce(kyResponse());

    const result = await fetchUserUrl("https://example.com/", {
      resolve: () => Promise.resolve([PUBLIC]),
    });

    expect(result.url.href).toBe("https://example.com/next");
  });

  it("does not treat a 400 response as a redirect", async () => {
    kyMock.get.mockResolvedValue(
      kyResponse({
        status: 400,
        headers: headerMap({
          "content-type": "text/html",
          location: "/elsewhere",
        }),
      }),
    );

    const result = await fetchUserUrl("https://example.com/", {
      resolve: () => Promise.resolve([PUBLIC]),
    });

    expect(result.status).toBe(400);
    expect(result.contentType).toBe("text/html");
    expect(new TextDecoder().decode(result.body)).toBe("ok");
    expect(kyMock.get).toHaveBeenCalledOnce();
  });

  it.each([
    [
      new kyErrors.ResponseSizeError("too big"),
      "response-too-large",
      "Response exceeded 2 MB",
    ],
    [
      new kyErrors.TimeoutError("too slow"),
      "timeout",
      "Request exceeded its time budget",
    ],
    [new Error("boom"), "request-failed", "Fetch failed: https://example.com/"],
  ] as const)(
    "maps a transport failure to %s",
    async (error, reason, message) => {
      kyMock.get.mockRejectedValue(error);

      const caught = await rejection(
        fetchUserUrl("https://example.com/", {
          resolve: publicAddresses,
        }),
      );

      expect(caught.reason).toBe(reason);
      expect(caught.message).toBe(message);
      expect(caught.cause).toBe(error);
      expect(agentMock.close).toHaveBeenCalledOnce();
    },
  );
});

describe("system resolver", () => {
  it("resolves an IPv4 literal without DNS", async () => {
    const transport = vi.fn<Transport>(() => Promise.resolve(okHop()));

    await fetchUserUrl("https://93.184.216.34/", { transport });

    expect(transport).toHaveBeenCalledWith(
      expect.any(URL),
      PUBLIC,
      expect.any(Number),
    );
  });

  it("resolves an IPv6 literal without DNS", async () => {
    const transport = vi.fn<Transport>(() => Promise.resolve(okHop()));

    await fetchUserUrl("https://[2606:4700:4700::1111]/", { transport });

    expect(transport).toHaveBeenCalledWith(
      expect.any(URL),
      PUBLIC_V6,
      expect.any(Number),
    );
  });

  it("maps DNS answers and asks for all families", async () => {
    dnsMock.lookup.mockResolvedValue([
      { address: PUBLIC.address, family: 4 },
      { address: PUBLIC_V6.address, family: 6 },
    ]);
    const transport = vi.fn<Transport>(() => Promise.resolve(okHop()));

    await fetchUserUrl("https://example.com/", { transport });

    expect(dnsMock.lookup).toHaveBeenCalledWith("example.com", {
      all: true,
      verbatim: true,
    });
    expect(transport).toHaveBeenCalledWith(
      expect.any(URL),
      PUBLIC,
      expect.any(Number),
    );
  });

  it("maps an IPv6-first answer to family 6", async () => {
    dnsMock.lookup.mockResolvedValue([
      { address: PUBLIC_V6.address, family: 6 },
      { address: PUBLIC.address, family: 4 },
    ]);
    const transport = vi.fn<Transport>(() => Promise.resolve(okHop()));

    await fetchUserUrl("https://example.com/", { transport });

    expect(transport).toHaveBeenCalledWith(
      expect.any(URL),
      PUBLIC_V6,
      expect.any(Number),
    );
  });

  it("wraps a DNS failure", async () => {
    const cause = new Error("ENOTFOUND");
    dnsMock.lookup.mockRejectedValue(cause);

    const error = await rejection(fetchUserUrl("https://example.com/"));

    expect(error.reason).toBe("dns-failed");
    expect(error.message).toBe("Could not resolve example.com");
    expect(error.cause).toBe(cause);
  });
});
