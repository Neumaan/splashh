import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  attachBrowserSentry,
  buildSentryEnvelopeUrl,
} from "../../src/observability/sentry-browser";

/**
 * Behaviours under test (D153, D223):
 *
 * 1. When a DSN is omitted outside production deployment, attaching stays
 *    silent and sends no network requests.
 * 2. When required on a production deployment without a DSN, attaching throws
 *    naming `PUBLIC_SENTRY_DSN`.
 * 3. `buildSentryEnvelopeUrl` derives the Sentry v7 envelope endpoint from a
 *    configured DSN.
 * 4. Uncaught `error` and `unhandledrejection` events post scrubbed Sentry v7
 *    envelopes to the configured endpoint through `safeFetch` and stop after
 *    detaching.
 */

interface RecordedRequest {
  readonly url: string;
  readonly contentType: string | undefined;
  readonly body: string;
}

function startEnvelopeSink(): Promise<{
  readonly dsn: string;
  readonly requests: RecordedRequest[];
  readonly close: () => Promise<void>;
}> {
  const requests: RecordedRequest[] = [];
  const server = createServer(
    (request: IncomingMessage, response: ServerResponse) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        requests.push({
          url: request.url ?? "",
          contentType: request.headers["content-type"],
          body: Buffer.concat(chunks).toString("utf8"),
        });
        response
          .writeHead(200, { "content-type": "application/json" })
          .end("{}");
      });
    },
  );
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        throw new Error("Expected TCP server address");
      }
      resolve({
        dsn: `http://abc123@127.0.0.1:${String(address.port)}/42`,
        requests,
        close: () =>
          new Promise((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}

describe("marketing browser Sentry envelope client", () => {
  const cleanups: Array<() => Promise<void>> = [];

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
  });

  afterEach(async () => {
    vi.useRealTimers();
    for (const close of cleanups.splice(0)) {
      await close();
    }
  });

  it("stays silent without a DSN when not required", () => {
    const target = new EventTarget();
    const detach = attachBrowserSentry(
      { dsn: undefined, environment: "production", required: false },
      target,
    );
    expect(() => detach()).not.toThrow();
  });

  it("throws when required on a production host without a DSN", () => {
    expect(() =>
      attachBrowserSentry(
        { dsn: undefined, environment: "production", required: true },
        new EventTarget(),
      ),
    ).toThrow("PUBLIC_SENTRY_DSN is required in production");
  });

  it("builds the Sentry v7 envelope endpoint from a DSN", () => {
    expect(
      buildSentryEnvelopeUrl("https://abc123@o1.ingest.sentry.io/42"),
    ).toBe(
      "https://o1.ingest.sentry.io/api/42/envelope/?sentry_key=abc123&sentry_version=7",
    );
  });

  it("captures and scrubs error and unhandledrejection events over HTTP", async () => {
    const sink = await startEnvelopeSink();
    cleanups.push(sink.close);
    const target = new EventTarget();

    const detach = attachBrowserSentry(
      {
        dsn: sink.dsn,
        release: "sha-123",
        environment: "production",
        required: true,
      },
      target,
    );

    const errorEvent = new ErrorEvent("error", {
      error: new Error("failed for asha@example.com with Bearer secret.tok"),
      message: "failed for asha@example.com with Bearer secret.tok",
    });
    target.dispatchEvent(errorEvent);

    const rejectionEvent = new Event("unhandledrejection");
    Object.defineProperty(rejectionEvent, "reason", {
      value: "sp1.secret.value",
    });
    target.dispatchEvent(rejectionEvent);

    await vi.waitFor(() => {
      expect(sink.requests).toHaveLength(2);
    });

    const first = sink.requests[0];
    const second = sink.requests[1];
    expect(first?.url).toBe(
      "/api/42/envelope/?sentry_key=abc123&sentry_version=7",
    );
    expect(first?.contentType).toBe("application/x-sentry-envelope");

    const firstLines = (first?.body ?? "").split("\n");
    expect(firstLines).toHaveLength(3);
    expect(JSON.parse(firstLines[0] ?? "{}")).toStrictEqual({
      event_id: expect.stringMatching(/^[0-9a-f]{32}$/u),
      sent_at: "2026-12-15T10:00:00.000Z",
      dsn: sink.dsn,
    });
    expect(JSON.parse(firstLines[1] ?? "{}")).toStrictEqual({
      type: "event",
      content_type: "application/json",
    });
    expect(JSON.parse(firstLines[2] ?? "{}")).toStrictEqual({
      event_id: expect.stringMatching(/^[0-9a-f]{32}$/u),
      level: "error",
      platform: "javascript",
      release: "sha-123",
      environment: "production",
      exception: {
        values: [
          {
            type: "Error",
            value: "failed for [EMAIL] with Bearer [TOKEN]",
          },
        ],
      },
    });

    const secondLines = (second?.body ?? "").split("\n");
    expect(JSON.parse(secondLines[2] ?? "{}")).toMatchObject({
      exception: {
        values: [{ type: "UnhandledRejection", value: "sp1.[TOKEN]" }],
      },
    });

    detach();
    target.dispatchEvent(errorEvent);
    expect(sink.requests).toHaveLength(2);
  });
});
