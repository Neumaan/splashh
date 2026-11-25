import { schema } from "@saas/db";

export const WEBHOOK_PROVIDERS = schema.webhookProvider.enumValues;

export type WebhookProvider = (typeof WEBHOOK_PROVIDERS)[number];

interface WebhookHandlerInput {
  readonly id: string;
  readonly provider: WebhookProvider;
  readonly providerEventId: string;
  readonly eventType: string;
  readonly payload: unknown;
  /** ISO string, never a Date: step output is serialized (D146). */
  readonly receivedAt: string;
}

export type WebhookHandler = (
  input: WebhookHandlerInput,
) => Promise<void> | void;

const handlers = new Map<string, WebhookHandler>();

function key(provider: WebhookProvider, eventType: string): string {
  return `${provider}:${eventType}`;
}

/**
 * One typed handler per `(provider, eventType)`. A duplicate registration is
 * a boot error, not a silent override (D149). M0 registers no billing handlers.
 */
export function registerWebhookHandler(
  provider: WebhookProvider,
  eventType: string,
  handler: WebhookHandler,
): void {
  const name = key(provider, eventType);
  if (handlers.has(name)) {
    throw new Error(`duplicate webhook handler for ${name}`);
  }
  handlers.set(name, handler);
}

export function findWebhookHandler(
  provider: WebhookProvider,
  eventType: string,
): WebhookHandler | undefined {
  return handlers.get(key(provider, eventType));
}

/** Used only by isolated tests to start from an empty registry. */
export function clearWebhookHandlers(): void {
  handlers.clear();
}
