import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { fileURLToPath } from "node:url";

import { testDatabaseUrl, testPool } from "./db-url";

/**
 * Applied once per database project: the guard runs first, then every committed
 * migration against the real Postgres 18 database. A second run is a no-op
 * because drizzle tracks applied migrations in `drizzle.__drizzle_migrations`.
 */
export async function setup(): Promise<void> {
  testDatabaseUrl();
  const pool = testPool();
  try {
    await migrate(drizzle(pool), {
      migrationsFolder: fileURLToPath(
        new URL("../../packages/db/drizzle", import.meta.url),
      ),
    });
  } finally {
    await pool.end();
  }
}
