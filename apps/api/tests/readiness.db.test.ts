/**
 * Seam 2 and 4: `checkReadiness` against the real Postgres 18 project and the
 * local Redis shim (§6.4.5, D154). There is no `/health/ready` route; this is
 * the function the provisioning script and the database suite call.
 *
 * The guard in `tests/setup/db-global.ts` fails the run when
 * `TEST_DATABASE_URL` is absent. Redis is read from the same Upstash variables
 * the API uses and fails loudly when the shim is not running, rather than
 * skipping and reporting a false green.
 */
import { Redis } from "@upstash/redis";
import { Pool } from "pg";
import { afterAll, describe, expect, it } from "vitest";

import { checkReadiness } from "../src/readiness";
import { testDatabaseUrl, testPool } from "../../../tests/setup/db-url";

function realRedis(): Redis {
  const url = process.env["UPSTASH_REDIS_REST_URL"];
  const token = process.env["UPSTASH_REDIS_REST_TOKEN"];
  if (url === undefined || token === undefined) {
    throw new Error(
      "UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required; run `pnpm db:up`",
    );
  }
  return new Redis({ url, token, retry: false });
}

function closedDatabase(): Pool {
  const url = new URL(testDatabaseUrl());
  // Port 1 is never a Postgres listener; the short timeout keeps the failure fast.
  url.port = "1";
  return new Pool({
    connectionString: url.toString(),
    connectionTimeoutMillis: 500,
  });
}

const pool = testPool();
const redis = realRedis();

afterAll(async () => {
  await pool.end();
});

describe("checkReadiness on real services", () => {
  it("reports the real database and the Redis shim as ready", async () => {
    const result = await checkReadiness({
      db: { execute: (query) => pool.query(query) },
      redis: { ping: () => redis.ping() },
    });
    expect(result).toStrictEqual({ db: true, redis: true });
  });

  it("reports a closed database port without throwing", async () => {
    const closed = closedDatabase();
    try {
      const result = await checkReadiness({
        db: { execute: (query) => closed.query(query) },
        redis: { ping: () => redis.ping() },
      });
      expect(result).toStrictEqual({ db: false, redis: true });
    } finally {
      await closed.end();
    }
  });

  it("reports a closed Redis port without throwing", async () => {
    const closed = new Redis({
      url: "http://127.0.0.1:1",
      token: "unused",
      retry: false,
    });
    const result = await checkReadiness({
      db: { execute: (query) => pool.query(query) },
      redis: { ping: () => closed.ping() },
    });
    expect(result).toStrictEqual({ db: true, redis: false });
  });
});
