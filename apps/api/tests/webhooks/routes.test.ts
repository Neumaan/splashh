/**
 * Behaviours at the HTTP seam (seam 1) — real routes, real signatures:
 *
 * - A valid Svix-signed Resend event is stored, enqueued and answered 200.
 * - A bad signature is 401 and neither store nor queue is touched.
 * - A stale timestamp is rejected; malformed JSON after a valid signature is
 *   400 and stored nowhere.
 * - The body limit rejects an oversized payload before the handler runs.
 */
import { createHmac } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loggerOptions } from "../../src/logger";
import { buildApp } from "../../src/server";
import type { WebhookQueue, WebhookStore } from "../../src/webhooks/pipeline";

const RESEND_KEY = Buffer.from("resend-test-webhook-key");
const SECRET = `whsec_${RESEND_KEY.toString("base64")}`;
const NOW_MS = 1_700_000_000_000;
const TIMESTAMP = String(NOW_MS / 1000);
const ID = "evt_http_1";

/**
 * Dodo uses Standard Webhooks: the key is base64 after `whsec_`, and the
 * signed content is `${webhook-id}.${webhook-timestamp}.${rawBody}` (D141).
 */
const DODO_KEY = Buffer.from("dodo-test-webhook-key");
const DODO_SECRET = `whsec_${DODO_KEY.toString("base64")}`;
const DODO_ID = "evt_dodo_1";
const DODO_BODY = JSON.stringify({
  business_id: "bus_test",
  type: "payment.succeeded",
  timestamp: "2026-01-15T10:00:00Z",
  data: { payment_id: "pay_1", status: "succeeded" },
});

function dodoHeaders(
  body: string,
  { id = DODO_ID, timestamp = TIMESTAMP, key = DODO_KEY } = {},
) {
  const signature = createHmac("sha256", key)
    .update(Buffer.from(`${id}.${timestamp}.${body}`, "utf8"))
    .digest("base64");
  return {
    "webhook-id": id,
    "webhook-timestamp": timestamp,
    "webhook-signature": `v1,${signature}`,
    "content-type": "application/json",
  };
}

function signedHeaders(
  body: string,
  secret = RESEND_KEY,
  timestamp = TIMESTAMP,
) {
  const digest = createHmac("sha256", secret)
    .update(Buffer.from(`${ID}.${timestamp}.${body}`, "utf8"))
    .digest("base64");
  return {
    "svix-id": ID,
    "svix-timestamp": timestamp,
    "svix-signature": `v1,${digest}`,
    "content-type": "application/json",
  };
}

function ports() {
  const insert = vi.fn<WebhookStore["insert"]>().mockResolvedValue({
    id: "row-1",
    status: "received",
  });
  const find = vi.fn<WebhookStore["find"]>().mockResolvedValue(undefined);
  const send = vi.fn<WebhookQueue["send"]>().mockResolvedValue();
  return { store: { insert, find }, queue: { send } };
}

function appWith(p: ReturnType<typeof ports>) {
  return buildApp({
    db: { ping: () => Promise.resolve() },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 0, nowMs: () => NOW_MS },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc",
    webhookStore: p.store,
    webhookQueue: p.queue,
    webhookSecrets: { dodo: DODO_SECRET, resend: SECRET },
  });
}

describe("webhook routes", () => {
  // Dodo's SDK reads the real clock internally; freeze Date so the signed
  // timestamp and the replay window agree on one deterministic now.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW_MS);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("accepts a valid Resend event exactly once", async () => {
    const p = ports();
    const body = JSON.stringify({ type: "email.sent", id: "em_1" });
    const res = await appWith(p).inject({
      method: "POST",
      url: "/api/webhooks/resend",
      headers: signedHeaders(body),
      payload: body,
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toStrictEqual({ received: true });
    expect(p.store.insert).toHaveBeenCalledTimes(1);
    expect(p.queue.send).toHaveBeenCalledWith("resend", ID);
  });

  it("rejects a bad signature without touching the store", async () => {
    const p = ports();
    const body = JSON.stringify({ type: "email.sent", id: "em_1" });
    const res = await appWith(p).inject({
      method: "POST",
      url: "/api/webhooks/resend",
      headers: signedHeaders(body, Buffer.from("wrong-secret")),
      payload: body,
    });
    expect(res.statusCode).toBe(401);
    expect(p.store.insert).not.toHaveBeenCalled();
    expect(p.queue.send).not.toHaveBeenCalled();
  });

  it("rejects a stale timestamp", async () => {
    const p = ports();
    const body = JSON.stringify({ type: "email.sent", id: "em_1" });
    const res = await appWith(p).inject({
      method: "POST",
      url: "/api/webhooks/resend",
      headers: signedHeaders(body, RESEND_KEY, String(NOW_MS / 1000 - 400)),
      payload: body,
    });
    expect(res.statusCode).toBe(401);
    expect(p.store.insert).not.toHaveBeenCalled();
  });

  it("refuses malformed JSON after a valid signature", async () => {
    const p = ports();
    const body = "{not json";
    const res = await appWith(p).inject({
      method: "POST",
      url: "/api/webhooks/resend",
      headers: signedHeaders(body),
      payload: body,
    });
    expect(res.statusCode).toBe(400);
    expect(p.store.insert).not.toHaveBeenCalled();
  });

  it("rejects a body over 256 KiB", async () => {
    const p = ports();
    const body = JSON.stringify({
      type: "email.sent",
      data: "x".repeat(262_144 + 1),
    });
    const res = await appWith(p).inject({
      method: "POST",
      url: "/api/webhooks/resend",
      headers: signedHeaders(body),
      payload: body,
    });
    expect(res.statusCode).toBe(413);
    expect(p.store.insert).not.toHaveBeenCalled();
  });

  it("accepts a valid Dodo event and uses webhook-id as the dedupe key", async () => {
    const p = ports();
    const res = await appWith(p).inject({
      method: "POST",
      url: "/api/webhooks/dodo",
      headers: dodoHeaders(DODO_BODY),
      payload: DODO_BODY,
    });

    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toStrictEqual({ received: true });
    expect(p.store.insert).toHaveBeenCalledTimes(1);
    expect(p.store.insert).toHaveBeenCalledWith({
      provider: "dodo",
      providerEventId: DODO_ID,
      eventType: "payment.succeeded",
      payload: JSON.parse(DODO_BODY),
    });
    expect(p.queue.send).toHaveBeenCalledWith("dodo", DODO_ID);
  });

  it("rejects a Dodo event signed with the wrong key", async () => {
    const p = ports();
    const res = await appWith(p).inject({
      method: "POST",
      url: "/api/webhooks/dodo",
      headers: dodoHeaders(DODO_BODY, { key: Buffer.from("wrong-key") }),
      payload: DODO_BODY,
    });

    expect(res.statusCode).toBe(401);
    expect(p.store.insert).not.toHaveBeenCalled();
    expect(p.queue.send).not.toHaveBeenCalled();
  });

  it("rejects a Dodo event whose body was tampered after signing", async () => {
    const p = ports();
    const tampered = DODO_BODY.replace("succeeded", "failed");
    const res = await appWith(p).inject({
      method: "POST",
      url: "/api/webhooks/dodo",
      headers: dodoHeaders(DODO_BODY),
      payload: tampered,
    });

    expect(res.statusCode).toBe(401);
    expect(p.store.insert).not.toHaveBeenCalled();
  });

  it("rejects a Dodo event outside the five-minute replay window", async () => {
    const p = ports();
    const stale = String(NOW_MS / 1000 - 400);
    const res = await appWith(p).inject({
      method: "POST",
      url: "/api/webhooks/dodo",
      headers: dodoHeaders(DODO_BODY, { timestamp: stale }),
      payload: DODO_BODY,
    });

    expect(res.statusCode).toBe(401);
    expect(p.store.insert).not.toHaveBeenCalled();
  });
});
