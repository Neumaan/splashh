import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { schema } from "../schema";

export interface PoolLogger {
  error(value: unknown): void;
}

export interface PoolConfig {
  /** The pooled runtime URL. The direct URL is only for DDL (D128). */
  connectionString: string;
  logger?: PoolLogger;
}

/**
 * Builds a pool without opening a socket: node-postgres connects on first use.
 * The `error` listener is mandatory — an idle client killed by Neon otherwise
 * emits an unhandled `error` and takes the process down (D128).
 */
export function createPool(config: PoolConfig): Pool {
  const pool = new Pool({
    connectionString: config.connectionString,
    max: limits.db.poolMax,
    connectionTimeoutMillis: limits.db.connectTimeoutMs,
    idleTimeoutMillis: limits.db.idleTimeoutMs,
    query_timeout: limits.db.queryTimeoutMs,
    application_name: site.appName,
  });

  pool.on("error", (error: Error) => {
    config.logger?.error({ event: "pool.error", message: error.message });
  });

  return pool;
}

let activePool: Pool | undefined;

/** The process-wide pool, created on first use. Importing this module is free. */
export function getPool(config: PoolConfig): Pool {
  activePool ??= createPool(config);
  return activePool;
}

export function getDb(config: PoolConfig): NodePgDatabase<typeof schema> {
  return drizzle(getPool(config), { casing: "snake_case", schema });
}

/** Whether a pool currently exists — the seam for the lazy-import test. */
export function isPoolOpen(): boolean {
  return activePool !== undefined;
}

/** Ends the pool on shutdown and lets the next `getPool` build a fresh one. */
export async function closeDb(): Promise<void> {
  const pool = activePool;
  activePool = undefined;
  if (pool !== undefined) {
    await pool.end();
  }
}
