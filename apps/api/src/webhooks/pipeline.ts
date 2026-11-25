import { limits } from "@saas/config/limits";
import type { WebhookStatus } from "@saas/db";
import { z } from "zod";

import type { WebhookProvider } from "./registry";

export interface WebhookStore {
  insert(input: {
    provider: WebhookProvider;
    providerEventId: string;
    eventType: string;
    payload: unknown;
  }): Promise<{ id: string; status: WebhookStatus } | undefined>;
  find(
    provider: WebhookProvider,
    providerEventId: string,
  ): Promise<{ status: WebhookStatus } | undefined>;
}

export interface WebhookQueue {
  /** Ids only: the function re-reads the stored row (D119). */
  send(provider: WebhookProvider, providerEventId: string): Promise<void>;
}

export interface ReceiveInput {
  provider: WebhookProvider;
  rawBody: Buffer;
  providerEventId: string;
  eventType: string;
  payload: unknown;
  store: WebhookStore;
  queue: WebhookQueue;
}

export type ReceiveResult =
  | { status: number; body: { received: true } }
  | { status: number; body: { error: string } };

const eventShape = z.object({
  providerEventId: z
    .string()
    .min(1)
    .max(limits.webhooks.providerEventIdMaxLength),
  eventType: z.string().min(1).max(limits.webhooks.eventTypeMaxLength),
});

/**
 * Verify-first receive path (§6.5.1): store once by the unique key, enqueue
 * exactly once for a new or still-`received` row, and acknowledge a duplicate
 * in any other state without a second send (D149).
 */
export async function receiveWebhook(
  input: ReceiveInput,
): Promise<ReceiveResult> {
  const fields = eventShape.safeParse({
    providerEventId: input.providerEventId,
    eventType: input.eventType,
  });
  if (!fields.success) {
    return { status: 400, body: { error: "invalid fields" } };
  }

  const inserted = await input.store.insert({
    provider: input.provider,
    providerEventId: input.providerEventId,
    eventType: input.eventType,
    payload: input.payload,
  });

  if (inserted === undefined) {
    const existing = await input.store.find(
      input.provider,
      input.providerEventId,
    );
    if (existing?.status !== "received") {
      return { status: 200, body: { received: true } };
    }
  }

  try {
    await input.queue.send(input.provider, input.providerEventId);
  } catch {
    // The row stays `received`; the provider retries and repairs the enqueue.
    return { status: 500, body: { error: "enqueue failed" } };
  }
  return { status: 200, body: { received: true } };
}
