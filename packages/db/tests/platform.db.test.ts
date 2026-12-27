/**
 * Real Postgres 18 contract (D138, §6.3). These tests never fake the database:
 * the global setup applies the committed migrations once, and each test
 * truncates public tables while preserving `drizzle.__drizzle_migrations`.
 *
 * - ids default to a UUIDv7 within the test window; timestamps round-trip UTC;
 * - the unique key, enum/check constraints and append-only trigger refuse bad
 *   writes while allowing the processing columns and deletes;
 * - settings JSON round-trips and job run ids are unique.
 */
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { pgTable, text } from "drizzle-orm/pg-core";
import type { Pool, PoolClient } from "pg";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import {
  DbRetryTransactionError,
  ownedBy,
  schema,
  withDbRetry,
} from "../index";
import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});

/** A UUIDv7 starts with a 48-bit millisecond timestamp. */
function uuidv7Millis(id: string): number {
  const hex = id.replace(/-/gu, "").slice(0, 12);
  return Number.parseInt(hex, 16);
}

describe("platform tables on real Postgres 18", () => {
  it("defaults an id to UUIDv7 inside the test window", async () => {
    const before = Date.now();
    const [row] = await db
      .insert(schema.webhookEvents)
      .values({
        provider: "resend",
        providerEventId: "evt_uuid",
        eventType: "email.sent",
        payload: { id: "em_1" },
      })
      .returning({ id: schema.webhookEvents.id });
    const after = Date.now();
    expect(row?.id).toMatch(/^[0-9a-f-]{36}$/u);
    expect(uuidv7Millis(row?.id ?? "")).toBeGreaterThanOrEqual(before);
    expect(uuidv7Millis(row?.id ?? "")).toBeLessThanOrEqual(after);
  });

  it("round-trips a timestamptz as the same instant", async () => {
    const instant = new Date("2026-01-15T10:00:00.000Z");
    await db.execute(sql`set timezone = 'Asia/Kolkata'`);
    const [row] = await db
      .insert(schema.webhookEvents)
      .values({
        provider: "dodo",
        providerEventId: "evt_tz",
        eventType: "payment.succeeded",
        payload: {},
        receivedAt: instant,
      })
      .returning({ receivedAt: schema.webhookEvents.receivedAt });
    expect(row?.receivedAt.toISOString()).toBe(instant.toISOString());
    await db.execute(sql`set timezone = 'UTC'`);
  });

  it("rejects a duplicate provider event id but allows another provider", async () => {
    const values = {
      providerEventId: "evt_dup",
      eventType: "email.sent",
      payload: {},
    } as const;
    await db
      .insert(schema.webhookEvents)
      .values({ ...values, provider: "resend" });
    await expect(
      db.insert(schema.webhookEvents).values({ ...values, provider: "resend" }),
    ).rejects.toMatchObject({ cause: { code: "23505" } });
    await expect(
      db.insert(schema.webhookEvents).values({ ...values, provider: "dodo" }),
    ).resolves.toBeDefined();
  });

  it("rejects an unknown status and an over-length event id", async () => {
    await expect(
      db.execute(
        sql`insert into webhook_events (provider, provider_event_id, event_type, payload, status)
            values ('resend', 'evt_status', 'email.sent', '{}'::jsonb, 'unknown')`,
      ),
    ).rejects.toMatchObject({ cause: { code: "22P02" } });
    await expect(
      db.execute(
        sql`insert into webhook_events (provider, provider_event_id, event_type, payload)
            values ('resend', repeat('x', 256), 'email.sent', '{}'::jsonb)`,
      ),
    ).rejects.toMatchObject({ cause: { code: "23514" } });
  });

  it("allows processing columns but not a payload update, and allows delete", async () => {
    const [row] = await db
      .insert(schema.webhookEvents)
      .values({
        provider: "resend",
        providerEventId: "evt_trigger",
        eventType: "email.sent",
        payload: { original: true },
      })
      .returning({ id: schema.webhookEvents.id });
    const id = row?.id ?? "";
    await expect(
      db
        .update(schema.webhookEvents)
        .set({ status: "processed", processedAt: new Date() })
        .where(eq(schema.webhookEvents.id, id)),
    ).resolves.toBeDefined();
    await expect(
      db
        .update(schema.webhookEvents)
        .set({ payload: { changed: true } })
        .where(eq(schema.webhookEvents.id, id)),
    ).rejects.toMatchObject({
      cause: { message: expect.stringMatching(/append-only/u) },
    });
    await expect(
      db.delete(schema.webhookEvents).where(eq(schema.webhookEvents.id, id)),
    ).resolves.toBeDefined();
  });

  it("round-trips a settings JSON value and refreshes updated_at", async () => {
    await db.insert(schema.settings).values({
      key: "ops.alerts.neon",
      value: { billingCycle: "2026-01", fired: [] },
    });
    const [before] = await db
      .select()
      .from(schema.settings)
      .where(eq(schema.settings.key, "ops.alerts.neon"));
    await db
      .update(schema.settings)
      .set({
        value: { billingCycle: "2026-01", fired: ["warn"] },
        updatedAt: new Date(Date.now() + 1000),
      })
      .where(eq(schema.settings.key, "ops.alerts.neon"));
    const [after] = await db
      .select()
      .from(schema.settings)
      .where(eq(schema.settings.key, "ops.alerts.neon"));
    expect(after?.value).toStrictEqual({
      billingCycle: "2026-01",
      fired: ["warn"],
    });
    expect(after?.updatedAt.getTime()).toBeGreaterThan(
      before?.updatedAt.getTime() ?? 0,
    );
  });

  it("rejects a duplicate job run id and a terminal run without finished_at", async () => {
    await db
      .insert(schema.jobRuns)
      .values({ jobName: "maintenance", runId: "run_1" });
    await expect(
      db
        .insert(schema.jobRuns)
        .values({ jobName: "maintenance", runId: "run_1" }),
    ).rejects.toMatchObject({ cause: { code: "23505" } });
    await expect(
      db.execute(
        sql`insert into job_runs (job_name, run_id, status) values ('maintenance', 'run_2', 'succeeded')`,
      ),
    ).rejects.toMatchObject({ cause: { code: "23514" } });
  });
});

/** The SQLSTATE a terminated backend produces, or a reset socket. */
const CONNECTION_LOSS = /^(?:57P01|ECONNRESET)$/u;

/** Fetches `client`'s backend PID before an in-flight query occupies it. */
async function backendPid(client: PoolClient): Promise<number> {
  const result = await client.query<{ pid: number }>(
    "select pg_backend_pid() as pid",
  );
  const pid = result.rows[0]?.pid;
  if (pid === undefined) {
    throw new Error("Expected pg_backend_pid()");
  }
  return pid;
}

/** Runs a query and terminates its backend cleanly with no unhandled rejection. */
async function queryAndTerminate(
  admin: Pool,
  client: PoolClient,
  pid: number,
): Promise<{ readonly rows: readonly { readonly ok: number }[] }> {
  // Attach rejection handling before awaiting pg_terminate_backend so Node
  // never flags the in-flight 57P01 rejection during the intervening tick.
  const settled = client.query<{ ok: number }>("select pg_sleep(5)").then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  await admin.query("select pg_terminate_backend($1)", [pid]);
  const outcome = await settled;
  if (!outcome.ok) {
    throw outcome.error;
  }
  return outcome.value;
}

describe("withDbRetry on real Postgres 18", () => {
  it("retries a real pg_terminate_backend once and succeeds on a fresh client", async () => {
    const retryPool = testPool();
    const admin = testPool();
    const victim = await retryPool.connect();
    // Checked-out pg clients lose the pool's idle error listener, so absorb
    // any late socket-close event after pg_terminate_backend.
    victim.on("error", () => undefined);
    try {
      const pid = await backendPid(victim);
      let attempts = 0;
      const result = await withDbRetry(async () => {
        attempts += 1;
        return attempts === 1
          ? await queryAndTerminate(admin, victim, pid)
          : await retryPool.query<{ ok: number }>("select 1 as ok");
      });

      expect(attempts).toBe(2);
      expect(result.rows[0]?.ok).toBe(1);
      // The pool replaced the dead client, so a later query still works.
      const after = await retryPool.query<{ ok: number }>("select 1 as ok");
      expect(after.rows[0]?.ok).toBe(1);
    } finally {
      victim.release(true);
      await retryPool.end();
      await admin.end();
    }
  });

  it("surfaces a second termination instead of retrying again", async () => {
    const retryPool = testPool();
    const admin = testPool();
    const victims = [await retryPool.connect(), await retryPool.connect()];
    for (const victim of victims) {
      victim.on("error", () => undefined);
    }
    try {
      const pids = await Promise.all(
        victims.map((victim) => backendPid(victim)),
      );
      let attempts = 0;
      await expect(
        withDbRetry(async () => {
          const index = attempts;
          const victim = victims[index];
          const pid = pids[index];
          attempts += 1;
          if (victim === undefined || pid === undefined) {
            throw new Error("withDbRetry made more than two attempts");
          }
          return await queryAndTerminate(admin, victim, pid);
        }),
      ).rejects.toMatchObject({ code: expect.stringMatching(CONNECTION_LOSS) });
      expect(attempts).toBe(2);
    } finally {
      for (const victim of victims) {
        victim.release(true);
      }
      await retryPool.end();
      await admin.end();
    }
  });

  it("refuses to retry inside a real open transaction", async () => {
    let ran = false;
    await db.transaction(async (tx) => {
      await expect(
        withDbRetry(
          async () => {
            ran = true;
            return await tx.execute(sql`select 1`);
          },
          { inTransaction: true },
        ),
      ).rejects.toBeInstanceOf(DbRetryTransactionError);

      // The guard threw before a statement ran, so the transaction is usable.
      const result = await tx.execute<{ ok: number }>(sql`select 1 as ok`);
      expect(result.rows[0]?.ok).toBe(1);
    });
    expect(ran).toBe(false);
  });
});

const scopeFixture = pgTable("scope_fixture", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  label: text("label").notNull(),
});

describe("ownedBy on real Postgres 18", () => {
  beforeAll(async () => {
    await pool.query(
      `create table if not exists scope_fixture (
         id text primary key,
         user_id text not null,
         label text not null
       )`,
    );
  });

  afterAll(async () => {
    await pool.query("drop table if exists scope_fixture");
  });

  it("shows each user only their own row and nobody else's", async () => {
    await db.insert(scopeFixture).values([
      { id: "row-asha", userId: "user-asha", label: "asha" },
      { id: "row-ben", userId: "user-ben", label: "ben" },
    ]);
    // The fixture really holds both rows; the predicate is what hides one.
    expect(await db.select().from(scopeFixture)).toHaveLength(2);

    const asha = await db
      .select()
      .from(scopeFixture)
      .where(ownedBy(scopeFixture, "user-asha"));
    const ben = await db
      .select()
      .from(scopeFixture)
      .where(ownedBy(scopeFixture, "user-ben"));
    const stranger = await db
      .select()
      .from(scopeFixture)
      .where(ownedBy(scopeFixture, "user-nobody"));

    expect(asha.map((row) => row.id)).toStrictEqual(["row-asha"]);
    expect(ben.map((row) => row.id)).toStrictEqual(["row-ben"]);
    expect(stranger).toStrictEqual([]);
  });
});
