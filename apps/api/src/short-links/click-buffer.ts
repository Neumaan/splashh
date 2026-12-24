import { limits } from "@saas/config/limits";

import {
  clickBufferField,
  isShortLinkSourceCategory,
  type ClickAggregate,
} from "./click-aggregate";

/**
 * D112-D113 click buffer tier 1 (instance memory): eligible issued redirects
 * are aggregated synchronously, then flushed to Upstash on the configured
 * 60-second cadence. `record` never throws, so an analytics failure can never
 * block an otherwise eligible redirect. A failed flush retains its snapshot in
 * memory for the next attempt.
 */
export type { ClickAggregate } from "./click-aggregate";

export interface ClickBufferStore {
  incrementMany(entries: readonly ClickAggregate[]): Promise<void>;
  drain(): Promise<readonly ClickAggregate[]>;
}

export interface ClickBufferLogger {
  warn(value: unknown): void;
}

export interface ClickBuffer {
  record(linkId: string, source: string, atMs: number): void;
  flush(): Promise<number>;
  start(): void;
  stop(): void;
  pendingClicks(): number;
}

const MILLISECONDS_PER_SECOND = 1000;
const MILLISECONDS_PER_HOUR = 3_600_000;

export function clickPeriodStart(atMs: number): Date {
  return new Date(
    Math.floor(atMs / MILLISECONDS_PER_HOUR) * MILLISECONDS_PER_HOUR,
  );
}

function mergeInto(
  target: Map<string, ClickAggregate>,
  entries: readonly ClickAggregate[],
): void {
  for (const entry of entries) {
    const key = clickBufferField(entry);
    const existing = target.get(key);
    target.set(key, {
      ...entry,
      count: (existing?.count ?? 0) + entry.count,
    });
  }
}

export interface ClickBufferInput {
  readonly store: ClickBufferStore;
  readonly nowMs: () => number;
  readonly logger?: ClickBufferLogger | undefined;
  readonly flushIntervalMs?: number;
}

function createFlush(
  pending: Map<string, ClickAggregate>,
  store: ClickBufferStore,
): () => Promise<number> {
  let inFlight: Promise<number> | undefined;

  async function doFlush(): Promise<number> {
    const snapshot = [...pending.values()];
    pending.clear();
    if (snapshot.length === 0) {
      return 0;
    }
    try {
      await store.incrementMany(snapshot);
    } catch (error) {
      mergeInto(pending, snapshot);
      throw error;
    }
    return snapshot.reduce((sum, entry) => sum + entry.count, 0);
  }

  return async function flush(): Promise<number> {
    if (inFlight !== undefined) {
      return inFlight;
    }
    const run = doFlush();
    inFlight = run;
    try {
      return await run;
    } finally {
      inFlight = undefined;
    }
  };
}

function createSchedule(
  flush: () => Promise<number>,
  intervalMs: number,
  logger: ClickBufferLogger | undefined,
): { start(): void; stop(): void } {
  let timer: ReturnType<typeof setInterval> | undefined;
  return {
    start() {
      if (timer !== undefined) {
        return;
      }
      timer = setInterval(() => {
        void flush().catch((error: unknown) => {
          logger?.warn({
            event: "short_links.click_buffer_flush_failed",
            error: error instanceof Error ? error.message : "unknown",
          });
        });
      }, intervalMs);
      timer.unref();
    },
    stop() {
      if (timer !== undefined) {
        clearInterval(timer);
        timer = undefined;
      }
    },
  };
}

export function createClickBuffer(input: ClickBufferInput): ClickBuffer {
  const pending = new Map<string, ClickAggregate>();
  const flush = createFlush(pending, input.store);
  const schedule = createSchedule(
    flush,
    input.flushIntervalMs ??
      limits.analytics.clickBuffer.flushToUpstashSeconds *
        MILLISECONDS_PER_SECOND,
    input.logger,
  );

  return {
    record(linkId, source, atMs) {
      if (linkId.length === 0 || !isShortLinkSourceCategory(source)) {
        return;
      }
      mergeInto(pending, [
        {
          linkId,
          period: clickPeriodStart(atMs).toISOString(),
          source,
          count: 1,
        },
      ]);
    },
    flush,
    start() {
      schedule.start();
    },
    stop() {
      schedule.stop();
    },
    pendingClicks() {
      let total = 0;
      for (const entry of pending.values()) {
        total += entry.count;
      }
      return total;
    },
  };
}
