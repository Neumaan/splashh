/**
 * Behaviours under test — webhook receive path (D125, D149, §6.5.1):
 *
 * - A new event is stored once and enqueued once with ids only.
 * - A duplicate in `received` is enqueued again, repairing a failed enqueue.
 * - A duplicate in `processing`, `processed` or `failed` is acknowledged
 *   without a second send.
 * - An enqueue failure returns 500 and leaves the row `received`.
 * - Missing or over-length fields return 400 with no store or queue call.
 * - A duplicate handler registration throws; one handler per pair is kept.
 */
import { describe, expect, it, vi } from "vitest";

import {
  receiveWebhook,
  type WebhookQueue,
  type WebhookStore,
} from "../../src/webhooks/pipeline";
import {
  clearWebhookHandlers,
  findWebhookHandler,
  registerWebhookHandler,
} from "../../src/webhooks/registry";

const MAX_EVENT_ID = "e".repeat(255);

function store(status?: "received" | "processing" | "processed" | "failed") {
  const inserted = vi
    .fn<WebhookStore["insert"]>()
    .mockResolvedValue(
      status === undefined ? { id: "row-1", status: "received" } : undefined,
    );
  const find = vi
    .fn<WebhookStore["find"]>()
    .mockResolvedValue(status === undefined ? undefined : { status });
  return { insert: inserted, find };
}

function queue(fail = false) {
  const send = vi.fn<WebhookQueue["send"]>();
  if (fail) {
    send.mockRejectedValue(new Error("inngest down"));
  } else {
    send.mockResolvedValue();
  }
  return { send };
}

const base = {
  provider: "resend" as const,
  rawBody: Buffer.from("{}"),
  providerEventId: "evt_1",
  eventType: "email.sent",
  payload: { id: "em_1" },
};

describe("webhook receive pipeline", () => {
  it("stores and enqueues a new event once", async () => {
    const s = store();
    const q = queue();
    const result = await receiveWebhook({ ...base, store: s, queue: q });

    expect(result).toStrictEqual({ status: 200, body: { received: true } });
    expect(s.insert).toHaveBeenCalledTimes(1);
    expect(q.send).toHaveBeenCalledWith("resend", "evt_1");
  });

  it.each(["processing", "processed", "failed"] as const)(
    "acknowledges a duplicate in %s without re-enqueueing",
    async (status) => {
      const s = store(status);
      const q = queue();
      const result = await receiveWebhook({ ...base, store: s, queue: q });

      expect(result).toStrictEqual({ status: 200, body: { received: true } });
      expect(q.send).not.toHaveBeenCalled();
    },
  );

  it("re-enqueues a duplicate still received", async () => {
    const s = store("received");
    const q = queue();
    await receiveWebhook({ ...base, store: s, queue: q });
    expect(q.send).toHaveBeenCalledTimes(1);
  });

  it("returns 500 on enqueue failure", async () => {
    const result = await receiveWebhook({
      ...base,
      store: store(),
      queue: queue(true),
    });
    expect(result.status).toBe(500);
  });

  it.each([
    { providerEventId: "", eventType: "email.sent" },
    { providerEventId: "x".repeat(256), eventType: "email.sent" },
    { providerEventId: "evt_1", eventType: "" },
    { providerEventId: "evt_1", eventType: "x".repeat(121) },
  ])("refuses invalid fields before any side effect", async (fields) => {
    const s = store();
    const q = queue();
    const result = await receiveWebhook({
      ...base,
      ...fields,
      store: s,
      queue: q,
    });
    expect(result.status).toBe(400);
    expect(s.insert).not.toHaveBeenCalled();
    expect(q.send).not.toHaveBeenCalled();
  });

  it("accepts the maximum-length fields", async () => {
    const s = store();
    const q = queue();
    const result = await receiveWebhook({
      ...base,
      providerEventId: MAX_EVENT_ID,
      eventType: "e".repeat(120),
      store: s,
      queue: q,
    });
    expect(result.status).toBe(200);
  });
});

describe("webhook handler registry", () => {
  it("registers and finds one handler per pair", () => {
    clearWebhookHandlers();
    const handler = vi.fn();
    registerWebhookHandler("dodo", "payment.succeeded", handler);
    expect(findWebhookHandler("dodo", "payment.succeeded")).toBe(handler);
    expect(findWebhookHandler("resend", "payment.succeeded")).toBeUndefined();
  });

  it("refuses a duplicate registration", () => {
    clearWebhookHandlers();
    registerWebhookHandler("dodo", "payment.succeeded", () => undefined);
    expect(() =>
      registerWebhookHandler("dodo", "payment.succeeded", () => undefined),
    ).toThrow("duplicate webhook handler");
  });
});
