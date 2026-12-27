import { lookup } from "node:dns/promises";
import { isIP, type LookupFunction } from "node:net";

import ky, { ResponseSizeError, TimeoutError } from "ky";
import { Agent } from "undici";

import { site } from "@saas/config/site";

import { isPublicAddress } from "./ip";
import {
  reportSsrfBlock,
  type SsrfBlockEvent,
  type SsrfBlockSink,
  type SsrfReason,
} from "./telemetry";

export type { SsrfReason } from "./telemetry";
import { newToken } from "./tokens";

/** A clear caller on every guarded fetch; no target URL is logged. */
export const SSRF_USER_AGENT = `${site.name}/1.0`;

export const SSRF_MAX_REDIRECTS = 3;
const SSRF_MAX_MEBIBYTES = 2;
const KIBIBYTE = 1024;
const MEBIBYTE = KIBIBYTE * KIBIBYTE;
export const SSRF_MAX_BYTES = SSRF_MAX_MEBIBYTES * MEBIBYTE;
export const SSRF_TIMEOUT_MS = 8_000;

const REQUEST_ID_BYTES = 16;
const IPV4_FAMILY = 4;
const IPV6_FAMILY = 6;
type IpFamily = typeof IPV4_FAMILY | typeof IPV6_FAMILY;
const HTTP_REDIRECT_MIN = 300;
const HTTP_REDIRECT_MAX = 400;
const HTTP_NOT_MODIFIED = 304;

interface SsrfErrorOptions extends ErrorOptions {
  readonly resolvedIp?: string;
  readonly host?: string;
}

export class SsrfError extends Error {
  readonly reason: SsrfReason;
  readonly resolvedIp: string | null;
  readonly host: string | null;

  constructor(
    reason: SsrfReason,
    message: string,
    options: SsrfErrorOptions = {},
  ) {
    super(message, options);
    this.name = "SsrfError";
    this.reason = reason;
    this.resolvedIp = options.resolvedIp ?? null;
    this.host = options.host ?? null;
  }
}

export interface ResolvedAddress {
  readonly address: string;
  readonly family: IpFamily;
}

export interface HopResponse {
  readonly status: number;
  readonly location: string | null;
  readonly contentType: string | null;
  readonly body: Uint8Array;
}

export interface GuardedResponse {
  /** The URL that produced `body`, after every redirect. */
  readonly url: URL;
  readonly status: number;
  readonly contentType: string | null;
  readonly body: Uint8Array;
}

export type UserUrlChainInspection =
  | {
      readonly complete: true;
      readonly submittedUrl: URL;
      readonly finalUrl: URL;
      readonly observedUrls: readonly URL[];
      readonly response: GuardedResponse;
    }
  | {
      readonly complete: false;
      readonly observedUrls: readonly URL[];
      readonly error: SsrfError;
    };

type Resolver = (hostname: string) => Promise<readonly ResolvedAddress[]>;
type Transport = (
  url: URL,
  address: ResolvedAddress,
  timeoutMs: number,
) => Promise<HopResponse>;

export interface SsrfGuardOptions {
  /** Test seam: replace the DNS resolver. */
  readonly resolve?: Resolver;
  /** Test seam: replace the pinned ky/undici transport. */
  readonly transport?: Transport;
  readonly maxRedirects?: number;
  readonly maxBytes?: number;
  readonly timeoutMs?: number;
  /** Observability seam: the structured D91 block event, never a URL. */
  readonly onBlock?: SsrfBlockSink;
  readonly actorId?: string;
  readonly linkId?: string;
  readonly requestId?: string;
}

function bareHostname(url: URL): string {
  const { hostname } = url;
  return hostname.startsWith("[") && hostname.endsWith("]")
    ? hostname.slice(1, -1)
    : hostname;
}

function isRedirectStatus(status: number): boolean {
  // 304 carries no Location and is a cache validation result, not a redirect.
  return (
    status >= HTTP_REDIRECT_MIN &&
    status < HTTP_REDIRECT_MAX &&
    status !== HTTP_NOT_MODIFIED
  );
}

/**
 * Steps 1 of the SSRF contract: the URL itself, before any network work.
 * Hostname *content* is never trusted; only the resolved addresses are.
 */
export function assertSafeUrl(url: URL): void {
  if (url.protocol !== "https:") {
    throw new SsrfError(
      "protocol-not-allowed",
      `Only https: is allowed, got ${url.protocol}`,
    );
  }
  if (url.username !== "" || url.password !== "") {
    throw new SsrfError(
      "credentials-not-allowed",
      "URLs with embedded credentials are not fetched",
    );
  }
  // `URL` normalises the default 443 to "", so any non-empty port is a
  // non-default port; the explicit "443" comparison was unreachable.
  if (url.port !== "") {
    throw new SsrfError(
      "port-not-allowed",
      `Only port 443 is allowed, got ${url.port}`,
    );
  }

  const hostname = bareHostname(url);
  if (hostname === "") {
    throw new SsrfError("invalid-url", "URL has no hostname");
  }
  if (isIP(hostname) !== 0 && !isPublicAddress(hostname)) {
    throw new SsrfError(
      "blocked-address",
      `Refusing to connect to ${hostname}`,
      { resolvedIp: hostname, host: hostname },
    );
  }
}

const systemResolver: Resolver = async (hostname) => {
  const literal = isIP(hostname);
  if (literal !== 0) {
    return [
      {
        address: hostname,
        family: literal === IPV6_FAMILY ? IPV6_FAMILY : IPV4_FAMILY,
      },
    ];
  }

  try {
    const answers = await lookup(hostname, { all: true, verbatim: true });
    return answers.map(({ address, family }) => ({
      address,
      family: family === IPV6_FAMILY ? IPV6_FAMILY : IPV4_FAMILY,
    }));
  } catch (error) {
    throw new SsrfError("dns-failed", `Could not resolve ${hostname}`, {
      cause: error,
    });
  }
};

/**
 * Pin the socket to the address that was checked. Letting the connector
 * resolve again reopens the DNS-rebinding hole this guard exists to close.
 */
function pinnedLookup({ address, family }: ResolvedAddress): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all === true) {
      callback(null, [{ address, family }]);
      return;
    }
    callback(null, address, family);
  };
}

/**
 * Node's global fetch is undici and accepts a dispatcher, but `@types/node`
 * bundles its own copy of `undici-types`, so the two `Dispatcher` identities do
 * not unify. They are the same object at runtime; bridge the type once, here,
 * rather than weakening every call site.
 */
function pinnedFetch(
  agent: Agent,
): (input: Request, init?: RequestInit) => Promise<Response> {
  return (input, init) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- duplicate undici type identity, same runtime value
    fetch(input, { ...init, dispatcher: agent } as unknown as RequestInit);
}

interface PinnedResponse {
  readonly status: number;
  readonly location: string | null;
  readonly contentType: string | null;
  readonly headers: Record<string, string>;
  readonly body: Uint8Array;
}

async function pinnedGet(
  url: URL,
  target: ResolvedAddress,
  timeoutMs: number,
  options: {
    readonly headers: Readonly<Record<string, string>>;
    readonly maxResponseBytes: number;
  },
): Promise<PinnedResponse> {
  const agent = new Agent({ connect: { lookup: pinnedLookup(target) } });
  try {
    const response = await ky.get(url, {
      fetch: pinnedFetch(agent),
      // The guard drives the hops; ky must not follow or retry them.
      redirect: "manual",
      retry: 0,
      timeout: timeoutMs,
      throwHttpErrors: false,
      credentials: "omit",
      headers: options.headers,
      // Enforced while the body is read, not from Content-Length.
      maxResponseSize: options.maxResponseBytes,
    });
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    const { status } = response;
    if (isRedirectStatus(status)) {
      await response.body?.cancel();
      return {
        status,
        location: response.headers.get("location"),
        contentType: null,
        headers,
        body: new Uint8Array(),
      };
    }
    return {
      status,
      location: null,
      contentType: response.headers.get("content-type"),
      headers,
      body: new Uint8Array(await response.arrayBuffer()),
    };
  } finally {
    await agent.close();
  }
}

const systemTransport: Transport = async (url, target, timeoutMs) => {
  try {
    const response = await pinnedGet(url, target, timeoutMs, {
      headers: {
        accept: "text/html,application/xhtml+xml",
        "user-agent": SSRF_USER_AGENT,
      },
      maxResponseBytes: SSRF_MAX_BYTES,
    });
    return {
      status: response.status,
      location: response.location,
      contentType: response.contentType,
      body: response.body,
    };
  } catch (error) {
    throw transportError(url, error);
  }
};

/**
 * The only way to fetch a user-supplied URL.
 *
 * Steps 1-3 run on every hop: validate the URL, resolve it, reject if *any*
 * answer is non-public, then connect to the checked address. Redirects are
 * followed manually, at most three times, and the whole operation shares one
 * deadline.
 *
 * Content type is returned, not judged: the caller knows whether it expects
 * HTML (unfurl) or an image (avatar) and must reject anything else.
 */
function parseInput(input: string | URL): URL {
  try {
    return new URL(input instanceof URL ? input.href : input);
  } catch (error) {
    throw new SsrfError("invalid-url", "Not a valid URL", { cause: error });
  }
}

/**
 * The runtime may dial any answer, so every one of them must be public. The
 * first safe answer is the one the socket is pinned to.
 */
function selectAddress(
  addresses: readonly ResolvedAddress[],
  hostname: string,
): ResolvedAddress {
  if (addresses.length === 0) {
    throw new SsrfError("dns-failed", `No addresses for ${hostname}`);
  }

  for (const entry of addresses) {
    if (!isPublicAddress(entry.address)) {
      throw new SsrfError(
        "blocked-address",
        `Refusing to connect to ${entry.address}`,
        { resolvedIp: entry.address, host: hostname },
      );
    }
  }

  const target = addresses[0];
  if (target === undefined) {
    throw new SsrfError("dns-failed", `No usable address for ${hostname}`);
  }
  return target;
}

function remainingBudget(deadline: number): number {
  const remaining = deadline - Date.now();
  if (remaining <= 0) {
    throw new SsrfError("timeout", "Request exceeded its time budget");
  }
  return remaining;
}

function redirectTarget(current: URL, response: HopResponse): URL {
  if (response.location === null) {
    throw new SsrfError(
      "redirect-without-location",
      `HTTP ${String(response.status)} without a Location header`,
    );
  }

  try {
    return new URL(response.location, current);
  } catch (error) {
    throw new SsrfError("invalid-url", "Redirect target is not a URL", {
      cause: error,
    });
  }
}

function assertBodySize(body: Uint8Array, maxBytes: number): void {
  if (body.byteLength > maxBytes) {
    throw new SsrfError("response-too-large", "Response exceeded its cap");
  }
}

interface BlockReportContext {
  readonly onBlock?: SsrfBlockSink | undefined;
  readonly actorId?: string | undefined;
  readonly linkId?: string | undefined;
  readonly requestId?: string | undefined;
}

async function prepareGuardedHop(
  current: URL,
  resolve: Resolver,
  deadline: number,
): Promise<ResolvedAddress> {
  assertSafeUrl(current);
  remainingBudget(deadline);
  const hostname = bareHostname(current);
  const addresses = await resolve(hostname);
  return selectAddress(addresses, hostname);
}

interface RedirectLoopOptions<TResponse extends HopResponse> {
  readonly input: string | URL;
  readonly resolve: Resolver;
  readonly deadline: number;
  readonly maxBytes: (response?: TResponse) => number;
  readonly onVisitedUrl?: ((url: URL) => void) | undefined;
  readonly beforeHop?:
    ((current: URL, target: ResolvedAddress) => Promise<void>) | undefined;
  readonly fetchHop: (
    current: URL,
    target: ResolvedAddress,
    remainingMs: number,
  ) => Promise<TResponse>;
  readonly onResponse?: ((response: TResponse) => void) | undefined;
  readonly assertHopAvailable: () => void;
}

async function executeRedirectLoop<TResponse extends HopResponse>(
  options: RedirectLoopOptions<TResponse>,
): Promise<{ readonly url: URL; readonly response: TResponse }> {
  let current = parseInput(options.input);
  options.onVisitedUrl?.(current);

  for (;;) {
    options.assertHopAvailable();
    const target = await prepareGuardedHop(
      current,
      options.resolve,
      options.deadline,
    );
    if (options.beforeHop !== undefined) {
      await options.beforeHop(current, target);
    }
    const remainingMs = remainingBudget(options.deadline);
    options.assertHopAvailable();
    const response = await options.fetchHop(current, target, remainingMs);
    assertBodySize(response.body, options.maxBytes(response));
    options.onResponse?.(response);
    if (!isRedirectStatus(response.status)) {
      return { url: current, response };
    }
    current = redirectTarget(current, response);
    options.onVisitedUrl?.(current);
  }
}

async function runGuard(
  input: string | URL,
  options: SsrfGuardOptions,
  onVisitedUrl?: (url: URL) => void,
): Promise<GuardedResponse> {
  const {
    resolve = systemResolver,
    transport = systemTransport,
    maxRedirects = SSRF_MAX_REDIRECTS,
    maxBytes = SSRF_MAX_BYTES,
    timeoutMs = SSRF_TIMEOUT_MS,
  } = options;

  const maxHops = maxRedirects + 1;
  let hopsUsed = 0;
  const { url, response } = await executeRedirectLoop({
    input,
    resolve,
    deadline: Date.now() + timeoutMs,
    maxBytes: () => maxBytes,
    onVisitedUrl,
    assertHopAvailable: () => {
      if (hopsUsed >= maxHops) {
        throw sessionTooManyRedirects(maxRedirects);
      }
    },
    fetchHop: (current, target, remainingMs) => {
      hopsUsed += 1;
      return transport(current, target, remainingMs);
    },
  });

  return {
    url,
    status: response.status,
    contentType: response.contentType,
    body: response.body,
  };
}

function hostOf(input: string | URL): string {
  try {
    return bareHostname(parseInput(input));
  } catch {
    return "";
  }
}

function emitSsrfBlock(
  error: SsrfError,
  input: string | URL,
  context: BlockReportContext,
): void {
  const requestId = context.requestId ?? newToken(REQUEST_ID_BYTES);
  const event: SsrfBlockEvent = {
    reason: error.reason,
    host: error.host ?? hostOf(input),
    resolvedIp: error.resolvedIp,
    requestId,
    ...(context.actorId === undefined ? {} : { actorId: context.actorId }),
    ...(context.linkId === undefined ? {} : { linkId: context.linkId }),
  };
  reportSsrfBlock(event, context.onBlock);
}

/**
 * The only way to fetch a user-supplied URL. Every rejection is logged once,
 * here, with the closed D91 field set — the caller cannot forget to.
 */
export async function fetchUserUrl(
  input: string | URL,
  options: SsrfGuardOptions = {},
): Promise<GuardedResponse> {
  try {
    return await runGuard(input, options);
  } catch (error) {
    if (error instanceof SsrfError) {
      emitSsrfBlock(error, input, options);
    }
    throw error;
  }
}

/**
 * Inspects a user-supplied URL and its complete redirect chain through the
 * SSRF guard, returning every visited URL (submitted, intermediate hops and
 * final URL) even when the chain fails partway through.
 */
export async function inspectUserUrlChain(
  input: string | URL,
  options: SsrfGuardOptions = {},
): Promise<UserUrlChainInspection> {
  const observedUrls: URL[] = [];
  try {
    const response = await runGuard(input, options, (url) => {
      observedUrls.push(url);
    });
    return {
      complete: true,
      submittedUrl: observedUrls[0] ?? response.url,
      finalUrl: response.url,
      observedUrls,
      response,
    };
  } catch (error) {
    if (error instanceof SsrfError) {
      emitSsrfBlock(error, input, options);
      return {
        complete: false,
        observedUrls,
        error,
      };
    }
    throw error;
  }
}

// --- guarded per-hop sessions (T07.04) ---------------------------------------

export type GuardedHeaders = Readonly<Record<string, string>>;

export interface GuardedHopBody {
  readonly status: number;
  readonly location: string | null;
  readonly contentType: string | null;
  readonly headers: GuardedHeaders;
  readonly body: Uint8Array;
}

export interface GuardedTransportRequest {
  /** Already-merged request headers, including the named user agent. */
  readonly headers: GuardedHeaders;
  /** Remaining cumulative byte budget for this session. */
  readonly maxResponseBytes: number;
}

/**
 * A transport used by a guarded session. Unlike `Transport`, it receives the
 * named fetcher headers and returns response headers so callers can honour
 * HTTP freshness and revalidation.
 */
export type GuardedTransport = (
  url: URL,
  address: ResolvedAddress,
  timeoutMs: number,
  request: GuardedTransportRequest,
) => Promise<GuardedHopBody>;

export interface GuardedFetchOptions {
  readonly resolve?: Resolver;
  readonly transport?: GuardedTransport;
  readonly maxRedirects?: number;
  readonly maxBytes?: number;
  readonly timeoutMs?: number;
  readonly userAgent?: string;
  readonly accept?: string;
  readonly headers?: Readonly<Record<string, string>>;
  /**
   * Per-hop policy hook, run before every network request. Throw to refuse.
   * The scoped session passed to the hook may fetch the hook's own supporting
   * resources (for example robots.txt) through the same session budgets
   * without re-entering this hook.
   */
  readonly beforeHop?: (
    url: URL,
    hop: number,
    policySession: GuardedPolicySession,
  ) => Promise<void> | void;
  readonly onBlock?: SsrfBlockSink;
  readonly actorId?: string;
  readonly linkId?: string;
  readonly requestId?: string;
}

export type GuardedPolicyFetchOptions = Pick<
  GuardedFetchOptions,
  | "accept"
  | "headers"
  | "userAgent"
  | "onBlock"
  | "actorId"
  | "linkId"
  | "requestId"
>;

/**
 * Capability-scoped session handed only to a `beforeHop` policy hook. Its
 * fetches share the parent session's deadline, byte and hop budgets without
 * re-entering the policy hook; ordinary callers of a guarded session cannot
 * skip that policy.
 */
export interface GuardedPolicySession {
  fetch(
    input: string | URL,
    options?: GuardedPolicyFetchOptions,
  ): Promise<GuardedSessionResponse>;
}

export interface GuardedSessionResponse {
  readonly url: URL;
  readonly status: number;
  readonly contentType: string | null;
  readonly headers: GuardedHeaders;
  readonly body: Uint8Array;
}

export interface GuardedSession {
  /** Fetches one navigation chain; the session shares its deadline, bytes and hops. */
  fetch(
    input: string | URL,
    options?: GuardedFetchOptions,
  ): Promise<GuardedSessionResponse>;
}

function normalizeHeaders(
  headers: Readonly<Record<string, string>>,
): Record<string, string> {
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    normalized[key.toLowerCase()] = value;
  }
  return normalized;
}

function transportError(url: URL, error: unknown): SsrfError {
  if (error instanceof ResponseSizeError) {
    return new SsrfError(
      "response-too-large",
      `Response exceeded ${String(SSRF_MAX_MEBIBYTES)} MB`,
      { cause: error },
    );
  }
  if (error instanceof TimeoutError) {
    return new SsrfError("timeout", "Request exceeded its time budget", {
      cause: error,
    });
  }
  return new SsrfError("request-failed", "Fetch failed", {
    host: url.host,
    cause: error,
  });
}

const systemGuardedTransport: GuardedTransport = async (
  url,
  target,
  timeoutMs,
  request,
) => {
  try {
    return await pinnedGet(url, target, timeoutMs, {
      headers: request.headers,
      maxResponseBytes: request.maxResponseBytes,
    });
  } catch (error) {
    throw transportError(url, error);
  }
};

interface SessionState {
  readonly deadline: number;
  readonly maxRedirects: number;
  readonly maxHops: number;
  readonly remainingBytes: { value: number };
  readonly hopsUsed: { value: number };
}

function sessionTooManyRedirects(maxRedirects: number): SsrfError {
  return new SsrfError(
    "too-many-redirects",
    `More than ${String(maxRedirects)} redirects`,
  );
}

function sessionBodyTooLarge(): SsrfError {
  return new SsrfError("response-too-large", "Response exceeded its cap");
}

function sessionResolver(
  defaults: GuardedFetchOptions,
  options: GuardedFetchOptions,
): Resolver {
  return options.resolve ?? defaults.resolve ?? systemResolver;
}

function sessionTransport(
  defaults: GuardedFetchOptions,
  options: GuardedFetchOptions,
): GuardedTransport {
  return options.transport ?? defaults.transport ?? systemGuardedTransport;
}

function sessionRequestId(
  defaults: GuardedFetchOptions,
  options: GuardedFetchOptions,
): string {
  return options.requestId ?? defaults.requestId ?? newToken(REQUEST_ID_BYTES);
}

function sessionHeaders(
  defaults: GuardedFetchOptions,
  options: GuardedFetchOptions,
  accept: string,
  userAgent: string,
): GuardedHeaders {
  const headers: Record<string, string> = {};
  if (defaults.headers !== undefined) {
    Object.assign(headers, normalizeHeaders(defaults.headers));
  }
  if (options.headers !== undefined) {
    Object.assign(headers, normalizeHeaders(options.headers));
  }
  headers["accept"] = accept;
  headers["user-agent"] = userAgent;
  return headers;
}

interface ResolvedSessionConfig {
  readonly resolve: Resolver;
  readonly transport: GuardedTransport;
  readonly beforeHop: GuardedFetchOptions["beforeHop"];
  readonly onBlock: SsrfBlockSink | undefined;
  readonly actorId: string | undefined;
  readonly linkId: string | undefined;
  readonly requestId: string;
  readonly headers: GuardedHeaders;
}

function resolveSessionConfig(
  defaults: GuardedFetchOptions,
  options: GuardedFetchOptions,
): ResolvedSessionConfig {
  const userAgent = options.userAgent ?? defaults.userAgent ?? SSRF_USER_AGENT;
  const accept = options.accept ?? defaults.accept ?? "text/html";
  return {
    resolve: sessionResolver(defaults, options),
    transport: sessionTransport(defaults, options),
    beforeHop: options.beforeHop ?? defaults.beforeHop,
    onBlock: options.onBlock ?? defaults.onBlock,
    actorId: options.actorId ?? defaults.actorId,
    linkId: options.linkId ?? defaults.linkId,
    requestId: sessionRequestId(defaults, options),
    headers: sessionHeaders(defaults, options, accept, userAgent),
  };
}

function assertSessionHopAvailable(state: SessionState): void {
  if (state.hopsUsed.value >= state.maxHops) {
    throw sessionTooManyRedirects(state.maxRedirects);
  }
  if (state.remainingBytes.value <= 0) {
    throw sessionBodyTooLarge();
  }
}

async function runGuardedSessionFetch(
  state: SessionState,
  defaults: GuardedFetchOptions,
  policySession: GuardedPolicySession,
  input: string | URL,
  options: GuardedPolicyFetchOptions,
  bypassPolicy: boolean,
): Promise<GuardedSessionResponse> {
  const config = resolveSessionConfig(defaults, options);
  try {
    const { url, response } = await executeRedirectLoop<GuardedHopBody>({
      input,
      resolve: config.resolve,
      deadline: state.deadline,
      maxBytes: () => state.remainingBytes.value,
      assertHopAvailable: () => {
        assertSessionHopAvailable(state);
      },
      beforeHop:
        !bypassPolicy && config.beforeHop !== undefined
          ? async (current) => {
              await config.beforeHop?.(
                current,
                state.hopsUsed.value,
                policySession,
              );
            }
          : undefined,
      fetchHop: (current, target, remainingMs) => {
        state.hopsUsed.value += 1;
        return config.transport(current, target, remainingMs, {
          headers: config.headers,
          maxResponseBytes: state.remainingBytes.value,
        });
      },
      onResponse: (hop) => {
        state.remainingBytes.value -= hop.body.byteLength;
      },
    });
    return {
      url,
      status: response.status,
      contentType: response.contentType,
      headers: normalizeHeaders(response.headers),
      body: response.body,
    };
  } catch (error) {
    if (error instanceof SsrfError) {
      emitSsrfBlock(error, input, config);
    }
    throw error;
  }
}

/**
 * Creates a guarded session whose deadline, cumulative response-byte budget and
 * hop limit are shared by every request made through it, including a policy
 * hook's reentrant robots request. Named headers are applied per request.
 */
export function createGuardedSession(
  options: GuardedFetchOptions = {},
): GuardedSession {
  const timeoutMs = options.timeoutMs ?? SSRF_TIMEOUT_MS;
  const maxRedirects = options.maxRedirects ?? SSRF_MAX_REDIRECTS;
  const maxBytes = options.maxBytes ?? SSRF_MAX_BYTES;
  const state: SessionState = {
    deadline: Date.now() + timeoutMs,
    maxRedirects,
    maxHops: maxRedirects + 1,
    remainingBytes: { value: maxBytes },
    hopsUsed: { value: 0 },
  };
  const policySession: GuardedPolicySession = {
    fetch(input, callOptions = {}) {
      return runGuardedSessionFetch(
        state,
        options,
        policySession,
        input,
        callOptions,
        true,
      );
    },
  };
  return {
    fetch(input, callOptions = {}) {
      return runGuardedSessionFetch(
        state,
        options,
        policySession,
        input,
        callOptions,
        false,
      );
    },
  };
}
